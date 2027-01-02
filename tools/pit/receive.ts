// Browser benchmark of production pullStream.receive on warm duplicate traffic.
// Bundle each SDK's src/rooms/pull.ts with esbuild --bundle --format=esm
// --platform=browser into receiver/before.mjs and receiver/after.mjs.
// HEAP=1 node --experimental-strip-types receive.ts [directory]
// Add EXACT=1 to test all-exact offers and requests.
import { chromium } from 'playwright'
import { resolve } from 'node:path'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage()
  const origin = 'http://127.0.0.1:4791/'
  await p.route('**/*', (r) => {
    const url = r.request().url()
    if (url === origin)
      return r.fulfill({ contentType: 'text/html', body: '<body></body>' })
    const name = new URL(url).pathname.slice(1)
    if (!['before.mjs', 'after.mjs'].includes(name)) return r.abort()
    return r.fulfill({
      path: resolve(process.argv[2] ?? 'receiver', name),
      contentType: 'text/javascript',
    })
  })
  await p.goto(origin)
  const result = await p.evaluate(async (exact) => {
    const load = (path: string) => import(path)
    const before = await load('/before.mjs')
    const after = await load('/after.mjs')
    const scope = crypto.getRandomValues(new Uint8Array(32))
    const ids = Array.from({ length: 80 }, (_, i) =>
      Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join(''),
    )
    const frames: Uint8Array[] = []
    for (let k = 0; k < 32; ++k) {
      const selected = ids.slice(k, 32).concat(ids.slice(0, k))
      const route = (id: string) =>
        exact ? id : BigInt('0x' + id.slice(0, 16))
      const replies = ids.slice(64).map((id) => ({
        id,
        key: (k % 2 ? '02' : '03') + 'aa'.repeat(32),
        line: crypto.getRandomValues(new Uint8Array(560)),
      }))
      const fields = [
        scope,
        selected.map(route),
        ids.slice(32, 64).map(route),
        replies,
      ]
      const raw = before.pack(...fields)
      const other = after.pack(...fields)
      if (
        raw.length !== other.length ||
        !raw.every((b: number, i: number) => b === other[i])
      )
        throw Error('wire mismatch')
      const packet = new Uint8Array(raw.length + 8).subarray(
        k % 8,
        (k % 8) + raw.length,
      )
      packet.set(raw)
      frames.push(packet)
    }
    function receiver(sdk: typeof before) {
      const events = new Map(),
        seen = new Map()
      const s = {
        scope,
        events,
        seen,
        p: { perSecond: 100 },
        pending: 0,
        ingress: new Map(),
        drops: { queue: 0, backpressure: 0 },
      }
      const stream = sdk.pullStream(s, {
        now: () => 1000,
        allowed: () => true,
        send: () => 1,
        admit: () => {
          throw Error('unexpected body')
        },
      })
      for (const id of ids.slice(0, 32)) {
        const event = {
          id,
          at: 1,
          expires: 20000,
          line: new Uint8Array(6),
          key: '02' + '00'.repeat(32),
        }
        events.set(id, event)
        seen.set(id, 20000)
        stream.learned(event)
      }
      stream.sync('peer')
      return (frame: Uint8Array) => {
        if (!stream.receive('peer', frame)) throw Error('unexpected rejection')
        return frame.length
      }
    }
    const ops = [
      receiver(before),
      receiver(after),
      (frame: Uint8Array) => frame.length,
    ]
    function run(opIndex: number, count: number) {
      const op = ops[opIndex]
      let sum = 0
      for (let i = 0; i < count; i++) sum += op(frames[i & 31])
      return sum
    }
    Object.assign(globalThis, { walk: run })
    const rows: number[][] = ops.map(() => [])
    const iterations = 2048
    const want = ops.map((_, i) => run(i, iterations))
    for (let i = 0; i < 11; i++)
      for (let j = 0; j < ops.length; j++) {
        const k = (i + j) % ops.length,
          start = performance.now()
        const sum = run(k, iterations)
        const us = (1000 * (performance.now() - start)) / iterations
        if (sum !== want[k]) throw Error('unstable result')
        if (i >= 2) rows[k].push(us)
      }
    return {
      bytes: frames[0].length,
      frames: frames.length,
      iterations,
      rawUs: rows,
      medianUs: rows.map((row) => [...row].sort((a, b) => a - b)[4]),
    }
  }, process.env.EXACT === '1')
  // Run allocation sampling only after collecting all time measurements.
  const allocations = []
  if (process.env.HEAP) {
    const cdp = await p.context().newCDPSession(p)
    const repetitions = 8192
    for (const mode of ['walk']) {
      for (const index of [0, 1, 2]) {
        const run = () =>
          p.evaluate(
            ({ mode, index, repetitions }) => {
              const api = globalThis as unknown as Record<
                string,
                (i: number, n: number) => number
              >
              return api[mode](index, repetitions)
            },
            { mode, index, repetitions },
          )
        await run()
        await cdp.send('HeapProfiler.collectGarbage')
        await cdp.send('HeapProfiler.startSampling', {
          samplingInterval: 1024,
          includeObjectsCollectedByMajorGC: true,
          includeObjectsCollectedByMinorGC: true,
        })
        await run()
        const { profile } = await cdp.send('HeapProfiler.stopSampling')
        const frames: Record<string, number> = {}
        function visit(n: typeof profile.head) {
          const key = n.callFrame.functionName + '@' + n.callFrame.lineNumber
          frames[key] = (frames[key] || 0) + n.selfSize / repetitions
          for (const sub of n.children ?? []) visit(sub)
        }
        visit(profile.head)
        const top = Object.entries(frames)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 14)
          .map(([k, v]) => [k, Math.round(v)])
        const total = profile.samples.reduce((acc, r) => acc + r.size, 0)
        allocations.push({
          mode,
          index,
          repetitions,
          top,
          samples: profile.samples.length,
          estimatedBytesPerOperation: total / repetitions,
        })
      }
    }
    await cdp.detach()
  }
  console.log(
    JSON.stringify(
      {
        chrome: browser.version(),
        profile: process.env.EXACT === '1' ? 'exact' : 'compact',
        methods: ['before', 'after', 'control'],
        result,
        allocations,
      },
      null,
      2,
    ),
  )
} finally {
  await browser.close()
}
