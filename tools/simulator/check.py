"""Compare psitest output with the authenticated package set and frozen fixture."""
import json,sys
from pathlib import Path
def verify(fixture, manifest):
    # This enforces the same exact service set even if two packages have the
    # same version or Cargo happened to regenerate one of the service modules.
    hashes = {x['account']: x['sha256'] for x in manifest['services']}
    if hashes != fixture['codeHashes']:
        names = sorted(set(hashes) | set(fixture['codeHashes']))
        changed = [n for n in names if hashes.get(n) != fixture['codeHashes'].get(n)]
        raise ValueError('Package and native code hashes differ for ' + ', '.join(changed))
    steps = fixture['steps']
    if len(steps) != len({s['transaction'] for s in steps}):
        raise ValueError('Duplicate packed transaction')
    if len(bytes.fromhex(fixture['pass'])) != 72:
        raise ValueError('Unexpected admission payload size')
    if any(s.get('error') and s['expect'] for s in steps):
        raise ValueError('Rejected transactions must leave no row changes')
    checks = [q for s in steps for q in s.get('queries', [])]
    # Require the native run to prove the expected visibility and outcomes
    # before accepting a refreshed reference file.
    data = {q["name"]: q["answer"]["data"] for q in checks}
    ticket = fixture["nft"]
    owner = data["Holder sees their ticket"]["desk"]["tickets"]
    private = data["Other accounts cannot see the ticket"]["desk"]["tickets"]
    visible = data["Organizer can read the roster"]["roster"]
    hidden = data["Usher cannot read the roster"]["roster"]
    if ([t["owner"] for t in owner] != ["bob"] or owner[0]["id"] != ticket
            or private or visible != [{"account": "door"}] or hidden):
        raise ValueError("Native ticket ownership or visibility check failed")
    if (data["Read the pinned brochure"]["brochure"] != "# Main hall"
            or data["Listing is public"]["desk"]["listings"][0]["id"] != ticket):
        raise ValueError("Published listing or brochure changed")
    binding = data["Usher can check the binding"]["scan"]
    restricted = {"scan": None, "receipt": None}
    if (not binding["eligible"] or len(binding["key"]) != 32 or len(binding["context"]) != 32
            or data["Stranger cannot check the binding"] != restricted
            or data["Stranger cannot read the receipt"] != restricted):
        raise ValueError("Native admission visibility check failed")
    final = data["Winning usher can read the receipt"]
    consumed = data["Holder sees the consumed ticket"]["desk"]["tickets"][0]
    if (final["receipt"] != {"id": ticket, "usher": "door", "scan": 7,
                              "used": fixture["clock"], "block": fixture["block"]}
            or final["scan"]["eligible"] or final["scan"]["key"]
            or consumed["used"] != fixture["clock"] or consumed["id"] != ticket
            or data["Organizer counts one admission"]["desk"]["stats"][0]["admitted"] != 1):
        raise ValueError("Native receipt or consumption check failed")
    results = {
        'services': len(hashes),
        'rows': len(fixture['seed']),
        'transactions': len(steps),
        'refusals': sum('error' in s for s in steps),
        'oracleDeltas': sum(len(s['expect']) for s in steps),
        'events': len(fixture['events']),
        'pqlChecks': len(checks),
    }
    if min(results.values()) == 0:
        raise ValueError('Unexpectedly empty scenario')
    return results


def app_view(fixture, summary_key):
    """Compare exact service effects after checking both native headers in Rust."""
    # The header now carries only the reference index. Its full signing
    # block id is outside the packed transaction. Compare every byte.
    rows = [row for row in fixture["seed"] if tuple(row[:2]) not in
            {(2, "000100"), (0, summary_key)}]
    return {**fixture, "seed": rows}


raw=Path(sys.argv[1]).read_text()
kit=Path(sys.argv[2])
if raw.count("PSIDE_JSON_START") != 1 or "1 passed" not in raw:
    raise ValueError("psitest did not complete")
recorded=json.loads((kit/"native.json").read_text())
current=json.loads(raw.split("PSIDE_JSON_START")[1].split("PSIDE_JSON_END")[0])
summary=int(recorded["accounts"]["transact"]).to_bytes(8,"big").hex()+"000200"
print(verify(current,json.loads((kit/"services.json").read_text())))
for row in json.loads((kit / "services.json").read_bytes())["services"]:
    if "checkerHash" in row and row["checkerHash"] != current["storedCodeHashes"][row["account"]]:
        raise SystemExit(f"Wrong stored verifier hash for {row['account']}")
if recorded != current:
    if "PSIDE_CHECKED_HEADER" not in raw or app_view(recorded,summary) != app_view(current,summary):
        raise SystemExit("New native run differs from pinned reference")
