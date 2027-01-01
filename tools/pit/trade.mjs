import { brotliDecompressSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import http from 'node:http'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const WebSocket = require('ws')
// Use only with disposable Unix-socket fixtures. A non-producing follower
// doesn't forward submitted transactions on this Psibase pin.
const defaults = process.argv[2] === '--defaults'
const useTakerSite = process.argv[2] === '--submit-at-taker'
const [out, ...paths] = process.argv.slice(useTakerSite || defaults ? 3 : 2)
assert.equal(paths.length, 3)
assert.equal(
  realpathSync(paths[0]),
  realpathSync('out/chain/psinet-first/socket'),
  'expected the local Playground',
)
const hosts = ['pitnet', 'pithub', 'pitwest'].map((h) => h + '.localhost')
assert.equal(
  new Set(
    paths.map((p) => {
      const s = statSync(p)
      assert(s.isSocket())
      return s.ino
    }),
  ).size,
  3,
)
const { resolvedIntroCodec } = require(resolve(out, 'codec.cjs'))
const fs = mkdtempSync(join(tmpdir(), 'pit-roundtrip-'))
const sockets = [],
  pages = [],
  faults = []
let browser,
  closing = false
async function until(fn, why, ms = 20000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (faults.length) throw Error(faults[0])
    if (await fn()) return
    await wait(100)
  }
  console.log(
    await Promise.all(pages.map((p) => p.evaluate(() => window.market?.stats))),
  )
  throw Error('Timeout waiting for ' + why)
}
function cli(i, args, input, negative) {
  const r = spawnSync(
    'psibase',
    [...args, '-a', 'http://' + hosts[i] + '/', '--proxy', 'unix:' + paths[i]],
    { encoding: 'utf8', input, timeout: 40000, maxBuffer: 16 * 1024 * 1024 },
  )
  if (r.error) throw Error(args[0] + ' at ' + hosts[i] + ': ' + r.error.code)
  const text = (r.stdout || '') + (r.stderr || '')
  if (negative) {
    assert(r.status !== 0 && negative.test(text), 'expected ' + negative)
    return
  }
  if (r.status !== 0)
    throw Error(
      args[0] +
        ' failed at ' +
        hosts[i] +
        ': ' +
        (args[0] === 'login' ? 'login refused' : text.slice(-400)),
    )
  return r.stdout.trim()
}
function local(i, service, path, authorization, query) {
  return new Promise((ok, fail) => {
    const headers = { Host: service + '.' + hosts[i] }
    if (path === '/common/common-lib.js') headers['Accept-Encoding'] = 'br'
    if (authorization) headers.Authorization = authorization
    if (query) headers['Content-Type'] = 'application/graphql'
    const req = http.request(
      {
        socketPath: paths[i],
        headers,
        path,
        method: authorization || query ? 'POST' : 'GET',
      },
      (r) => {
        const parts = []
        r.on('data', (d) => parts.push(d))
        r.on('end', () =>
          r.statusCode === 200
            ? ok(r.headers['content-encoding'] === 'br'
              ? brotliDecompressSync(Buffer.concat(parts))
              : Buffer.concat(parts))
            : fail(Error(service + ' returned ' + r.statusCode)),
        )
      },
    )
    req.on('error', fail)
    req.end(query)
  })
}
function push(user, actions, negative, site = 0) {
  const input = JSON.stringify(
    actions.map(([service, method, data]) => ({
      sender: user.name,
      service,
      method,
      data,
    })),
    (_, n) => (typeof n === 'bigint' ? String(n) : n),
  )
  const out = cli(
    site,
    ['push', '--trace', 'json', ...(user.file ? ['-s', user.file] : []), '-'],
    input,
    negative,
  )
  if (negative) return
  const calls = []
  function collect(n) {
    if (
      !n ||
      typeof n !== 'object' ||
      (Array.isArray(n) && typeof n[0] === 'number')
    )
      return
    if (n.action && 'retval' in n) calls.push({ ...n.action, result: n.retval })
    for (const x of Object.values(n)) collect(x)
  }
  collect(JSON.parse(out.replace(/\s*Ok$/, '')))
  return calls
}
const addr = (name) => ({ trustee: name, beneficiary: name, kind: 0, tag: '0' })
async function desk(i, who, family = 0, end = 0) {
  const d = await local(
    i,
    'pit',
    '/desk/' + who.child + '/' + family + '/' + end,
  )
  assert.equal(d.length, 55)
  return {
    chain: d.subarray(1, 33).toString('hex'),
    now: d.readUInt32LE(33),
    id: d.readBigUInt64LE(37),
    auth: d.readBigUInt64LE(45),
    mode: d[53],
    used: d[54],
  }
}
const actors = hosts.map((_, i) => {
  const name = 'pit' + i + randomBytes(5).toString('hex')
  const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  return { name, child: name + '+2', file: join(fs, name + '.pem'), ...keys }
})
function provision(actor) {
  execFileSync('psibase', ['key', 'generate', '-o', actor.file])
  // Ordinary long names let the development producer sponsor account
  // creation without the root action that needs a producer quorum.
  cli(0, ['create', actor.name, '-S', 'prod', '-k', actor.file])
  if (defaults) return
  if (process.env.PIT_TEST_FUEL) {
    push({ name: 'prod' }, [
      [
        'tokens',
        'transfer',
        {
          token_id: Number(process.env.PIT_TEST_FUEL),
          amount: { value: '10000000' },
          from: addr('prod'),
          to: { trustee: 'fuel', beneficiary: actor.name, kind: 31, tag: '0' },
          flags: 0,
          terms: 0,
          data: '',
          memo: 'development test fuel',
        },
      ],
    ])
  }
  const made = push(actor, [
    [
      'accounts',
      'newAccount',
      { name: actor.child, authService: 'pit', mode: 'requireNew' },
    ],
    ['tokens', 'create', { precision: 4, max_issued: { value: '10000000' } }],
  ])
  actor.asset = made.find(
    (c) => c.service === 'tokens' && c.method === 'create',
  ).result
  assert(actor.asset > 0)
}
function finance(a) {
  const token_id = a.asset
  push(a, [
    [
      'pit',
      'configure',
      {
        child: a.child,
        key: a.publicKey
          .export({ type: 'spki', format: 'der' })
          .toString('hex'),
        assets: actors.map((x) => x.asset),
      },
    ],
    ['tokens', 'mint', { token_id, amount: { value: '3000000' }, memo: '' }],
    [
      'tokens',
      'transfer',
      {
        token_id,
        from: addr(a.name),
        to: addr(a.child),
        amount: { value: '1000000' },
        flags: 0,
        terms: 0,
        data: '',
        memo: '',
      },
    ],
  ])
}
async function socket(i, actor, page, market) {
  const introCodec = resolvedIntroCodec(async (query) => {
    const response = await local(i, 'accounts', '/graphql', undefined, query)
    return JSON.parse(response).data?.accountNames
  })
  const login = cli(i, ['login', actor.name, '-s', actor.file])
  assert(/^bearer /i.test(login))
  const { ticket } = JSON.parse(
    await local(i, 'x-intro', '/ticket', login.replace(/^bearer /i, 'Bearer ')),
  )
  const ws = new WebSocket(
    'ws+unix:' + paths[i] + ':/socket?ticket=' + encodeURIComponent(ticket),
    { headers: { Host: 'x-intro.' + hosts[i] } },
  )
  sockets.push(ws)
  let seq = 0,
    queue = Promise.resolve()
  const fail = (e) => {
    if (!closing) faults.push('site ' + i + ' ' + e)
  }
  ws.on('error', () => fail('WebSocket error'))
  ws.on('close', (code) => fail('unexpected close ' + code))
  ws.on('message', (raw) => {
    queue = queue
      .then(async () => {
        const m = await introCodec.unpack(new Uint8Array(raw))
        if (m.type === 'hello') {
          assert.equal(m.account, actor.name)
          await page.evaluate((s) => window.market.open(s), market)
        } else if (m.type === 'result') {
          assert.equal(m.status, 'accepted')
        } else {
          assert(m.kind === 243 && ['pit', 'chat'].includes(m.app) && m.from === 'x-rooms')
          await page.page().evaluate(
            (msg) => window.deliver(msg),
            {instance: m.instance, from: m.from, app: m.app, kind: m.kind, data: Array.from(m.data)},
          )
        }
      })
      .catch((e) => fail(e.message))
  })
  return (app, kind, data, instance) =>
    ws.send(
      introCodec.pack({
        send: {
          id: ++seq,
          to: 'x-rooms',
          app,
          instance,
          kind,
          data: Uint8Array.from(Buffer.from(data, 'hex')),
        },
      }),
    )
}
const le = (n) => {
  const d = Buffer.alloc(4)
  d.writeUInt32LE(n)
  return d
}
const pair = (a, b) => Buffer.concat([le(8), le(8), le(8 + a.length), a, b])
function make(actor, m, give, want) {
  const d = Buffer.alloc(109)
  d[0] = 108
  Buffer.from(m.chain, 'hex').copy(d, 1)
  const family = randomBytes(8).readBigUInt64LE() || 1n
  let pos = 33
  for (const x of [m.id, m.auth, 0n, family]) pos = d.writeBigUInt64LE(x, pos)
  for (const x of [
    m.now + 90,
    m.now - 1,
    m.now + 24,
    actors[0].asset,
    actors[1].asset,
  ])
    pos = d.writeUInt32LE(x, pos)
  for (const x of [give, want, give]) pos = d.writeBigUInt64LE(x, pos)
  let proof
  do {
    proof = sign(
      'sha256',
      Buffer.concat([Buffer.from('psibase/pit/offer/v1\0'), d]),
      { key: actor.privateKey, dsaEncoding: 'ieee-p1363' },
    )
  } while (proof[32] >= 127)
  return Buffer.concat([
    le(4),
    pair(Buffer.from(actor.name), pair(d, proof)),
  ]).toString('hex')
}
function decode(packet, actor, taker, m) {
  const b = Buffer.from(packet, 'hex')
  assert.equal(b.readUInt32LE(0), 4)
  const pos = 8 + b.readUInt32LE(12)
  assert.equal(b.subarray(16, pos).toString(), actor.name)
  const p = pos + 12
  assert.equal(b[p], 108)
  assert.equal(b.length, p + 109 + 64)
  assert.equal(b.readBigUInt64LE(p + 33), m.id)
  assert.equal(b.readBigUInt64LE(p + 49), 0n)
  const offer = {
    chain: b.subarray(p + 1, p + 33).toString('hex'),
    maker: actor.child,
    auth: b.readBigUInt64LE(p + 41),
    taker: '',
    family: b.readBigUInt64LE(p + 57),
    end: b.readUInt32LE(p + 65),
    issued: b.readUInt32LE(p + 69),
    until: b.readUInt32LE(p + 73),
    sell: b.readUInt32LE(p + 77),
    buy: b.readUInt32LE(p + 81),
    give: b.readBigUInt64LE(p + 85),
    want: b.readBigUInt64LE(p + 93),
    minimum: b.readBigUInt64LE(p + 101),
  }
  return {
    offer,
    signature: b.subarray(p + 109).toString('hex'),
    child: taker.child,
    amount: offer.give,
    payment: offer.want,
  }
}
async function trade(i, j, amount, payment) {
  const maker = actors[i],
    taker = actors[j],
    m = await desk(i, maker)
  const payload = make(maker, m, amount, payment)
  const started = Date.now()
  assert(await pages[i].evaluate((h) => window.market.publish(h), payload))
  const read = async (page) => page.evaluate(() => window.market.seen)
  await until(
    async () =>
      (
        await Promise.all(
          pages.map(
            async (p, k) => k === i || (await read(p)).includes(payload),
          ),
        )
      ).every(Boolean),
    'order delivery',
    12000,
  )
  const ms = Date.now() - started
  const trade = decode((await read(pages[j])).at(-1), maker, taker, m)
  assert.equal(trade.amount, amount)
  assert.equal(trade.payment, payment)
  const actions = [['pit', 'fill', trade]]
  const site = useTakerSite ? j : 0
  const calls = push(taker, actions, undefined, site)
  const transfers = calls.filter(
    (x) => x.service === 'tokens' && x.method === 'transfer',
  )
  assert.equal(transfers.length, 2)
  const balances = calls
    .filter((x) => x.service === 'tokens' && x.method === 'getBalance')
    .map((x) => BigInt(x.result.value))
  assert.equal(balances.length, 8)
  const deltas = balances.slice(4).map((v, k) => v - balances[k])
  assert.deepEqual(deltas, [-payment, -amount, payment, amount])
  const { family, end } = trade.offer
  await until(
    async () =>
      (
        await Promise.all(hosts.map((_, k) => desk(k, maker, family, end)))
      ).every((v) => v.chain === m.chain && v.used === 1),
    'state replication',
  )
  push(taker, actions, /already filled/, site)
  console.log(
    JSON.stringify({
      maker: hosts[i],
      taker: hosts[j],
      submittedAt: hosts[site],
      deliveryMs: ms,
      transfers: transfers.length,
      deltas: deltas.map(Number),
      replicas: 3,
      replay: 'rejected',
    }),
  )
}
async function prepareMarket() {
  for (const actor of actors) provision(actor)
  if (defaults) {
    // Transport-only fixture. No trading contract or market exists here.
    await until(async () => {
      try {
        return actors.every((a, i) => /^bearer /i.test(cli(i, ['login', a.name, '-s', a.file])))
      } catch { return false }
    }, 'replication of the test accounts')
    return { chain: '01'.repeat(32), base: 1, quote: 2 }
  }
  for (const actor of actors) finance(actor)
  const [a, b, c] = actors
  push(b, [
    [
      'tokens',
      'transfer',
      {
        token_id: b.asset,
        amount: { value: '10000' },
        from: addr(b.name),
        to: addr(c.child),
        flags: 0,
        terms: 0,
        data: '',
        memo: 'test quote liquidity',
      },
    ],
  ])
  const { chain } = await desk(0, a)
  await until(
    async () =>
      (
        await Promise.all(
          actors.map((actor, i) => desk(i, actor).catch(() => null)),
        )
      ).every((x) => x && x.chain === chain && x.mode === 4),
    'three configured accounts',
  )
  console.log('Sites synced, market', a.asset, b.asset)
  return { chain, base: a.asset, quote: b.asset }
}
async function checkInventory(name, rooms) {
  const logs = await Promise.all(rooms.map(p => p.evaluate(() => window.inventoryTraffic)))
  assert(logs.every(t => t.sent > 0 && t.invalid === 0))
  const total = {}
  for (const field of ['sent', 'bytes', 'offers', 'wants', 'replies']) {
    total[field] = logs.reduce((sum, t) => sum + t[field], 0)
    assert(total[field] > 0, name + ' missing ' + field)
  }
  console.log('PASS ' + name + ' PSSZ inventory', JSON.stringify(total))
}

try {
  const market = await prepareMarket()
  browser = await chromium.launch({ channel: 'chrome' })
  const chats = []
  for (const [i, actor] of actors.entries()) {
    const p = await browser.newPage()
    p.on('pageerror', (e) => faults.push(e.message))
    const home = 'http://home.' + hosts[i] + ':16980/'
    const app = 'http://pit.' + hosts[i] + ':16980/'
    const chat = 'http://chat.' + hosts[i] + ':16980/'
    await p.route(home, r => r.fulfill({ contentType: 'text/html',
      body: '<!doctype html><iframe id="pit" src="' + app + '"></iframe>' +
        '<iframe id="chat" src="' + chat + '"></iframe>' }))
    for (const [name, url] of [['pit', app], ['chat', chat]]) {
      await p.route(url, r => r.fulfill({ contentType: 'text/html',
        body: '<!doctype html><title>' + name + ' test</title>' }))
      const sdk = await local(i, defaults ? 'accounts' : name, '/common/common-lib.js')
      assert(sdk.includes('openRoom'), 'SDK export missing from ' + name + '.' + hosts[i])
      await p.route(url + 'common/common-lib.js', r => r.fulfill({
        contentType: 'text/javascript', body: sdk,
      }))
    }
    await p.goto(home)
    const frame = p.frame({ url: app })
    assert(frame)
    pages.push(frame)
    const room = p.frame({ url: chat })
    assert(room)
    chats.push(room)
    await p.evaluate(name => { window.actor = name }, actor.name)
    await p.addScriptTag({ path: join(out, 'home.js') })
    let send
    await p.exposeFunction('toIntro', (...args) => send(...args))
    await p.exposeFunction('trader', async (name) => {
      assert(/^[a-z0-9-]+\+[0-9]+$/.test(name))
      return (await local(i, 'pit', '/trader/' + name)).toString('hex')
    })
    await frame.addScriptTag({ path: join(out, 'browser.js') })
    await room.addScriptTag({ path: join(out, 'chat.js') })
    send = await socket(i, actor, frame, market)
  }
  await until(
    async () =>
      (
        await Promise.all(
          pages.map((p) => p.evaluate(() => window.market.stats.links)),
        )
      ).every((x) => x === 2),
    'automatic WebRTC discovery',
    30000,
  )
  console.log('Three direct WebRTC connections ready')
  // Simulate one confirmed post at West. Peers receive a refresh hint, never a post.
  await Promise.all(chats.map(p => p.evaluate(() => window.startChat())))
  await until(async () => (await Promise.all(chats.map(p =>
    p.evaluate(() => window.statusText)))).every(s => s === '2 live links'),
    'Chat WebRTC discovery', 30000)
  const postId = '9007199254740993'
  await chats[2].evaluate(id => window.chat.seen(BigInt(id), true), postId)
  await until(async () => (await Promise.all(chats.slice(0, 2).map(p =>
    p.evaluate(() => window.tips[0])))).every(id => id === postId), 'Chat refresh hint')
  for (const p of pages) assert.deepEqual(await p.evaluate(() => window.market.seen), [])
  await checkInventory('Chat', chats)
  console.log('PASS Chat refresh hint from West to both peers with no Pit deliveries')
  if (defaults) {
    assert.equal(faults.length, 0)
    console.log('PASS three current nodes using XDefault and two app rooms')
  } else {
    await trade(0, 1, 500n, 751n)
    await trade(1, 2, 200n, 250n)
    await trade(2, 0, 100n, 176n)
    const stats = await Promise.all(
      pages.map((p) => p.evaluate(() => window.market.stats)),
    )
    await checkInventory('Pit', pages)
    assert(stats.every((s) => !s.errors.length))
    for (const p of chats.slice(0, 2)) assert.deepEqual(await p.evaluate(() => window.tips), [postId])
    assert.deepEqual(await chats[2].evaluate(() => window.tips), [])
    assert.equal(faults.length, 0)
    console.log(
      'PASS 3 makers, 3 takers, 6 transfers, 3 replay rejections',
      JSON.stringify(stats),
    )
  }
} finally {
  closing = true
  for (const ws of sockets) ws.close()
  await browser?.close()
  rmSync(fs, { recursive: true, force: true })
}
