# The signed invitation, version 2

An invitation is what a link to sign up carries: who invites, through which sub-account,
until when, how often, with what funds, and into which app. It is 320 bytes of fixed
layout. Nothing in it has a length of its own and nothing is optional, so a given
invitation is written in one way only, and given bytes read in one way only.

Two codecs read and write it, and both are held to one vector file:

| Where | What |
| --- | --- |
| `invite/statement` (this crate) | Rust, `no_std`, for the host and for Wasm |
| `invite/ui/src/statement.ts` | TypeScript, for a page |
| `invite/ui/src/statement.vector.json` | the vector both are tested against |

## What is signed

The DIGEST of an invitation is sha256 over the domain tag and then the 320 bytes:

```text
digest = sha256( "psibase/invite/2" 00 | the 320 bytes )
                 '------ 17 bytes ----'
```

- The issuer of a free link signs the digest with its key.
- The record of a registered link keeps the digest; no signature is needed for it.

The tag names the version. Version 1 had another tag and another size, so nothing signed
as version 1 is ever the digest of a version 2 invitation, and the other way round.

## The layout

Numbers are unsigned and little-endian. An account is its number. Offsets count from the
first byte of the invitation; the tag is not part of the 320 bytes.

```text
   0                 32        40      48       56             64         80
   +-----------------+---------+-------+--------+--------------+----------+
   | chainId         | invite  | child | parent | authSequence | inviteId |
   | 32              | Service | 8     | 8      | 8            | 16       |
   +-----------------+---------+-------+--------+--------------+----------+
  80                                 145                                 210
   +----------------------------------+----------------------------------+
   | issuerKey                        | temporaryKey                     |
   | 65                               | 65                               |
   +----------------------------------+----------------------------------+
 210         218       226       230      231       239     243           251    259
   +-----------+---------+---------+--------+---------+-------+-------------+------+
   | validFrom | expires | maxUses | flavor | billing | token | starterFuel | gift |
   | 8         | 8       | 4       | 1      | 8       | 4     | 8           | 8    |
   +-----------+---------+---------+--------+---------+-------+-------------+------+
 259                   263           271              279     280   288          320
   +---------------------+-------------+----------------+-------+-----+------------+
   | maxTransactionBytes | maxClaimGas | optionalTarget | flags | app | appArg     |
   | 4                   | 8           | 8              | 1     | 8   | 32         |
   +---------------------+-------------+----------------+-------+-----+------------+
```

| Offset | Size | Name | Meaning |
| ---: | ---: | --- | --- |
| 0 | 32 | `chainId` | The chain the invitation is for. |
| 32 | 8 | `inviteService` | The account of the invite service that may take it. |
| 40 | 8 | `child` | The sponsor's sub-account that sends the sign-up: the campaign. |
| 48 | 8 | `parent` | The sponsor: the account `child` is a sub-account of. |
| 56 | 8 | `authSequence` | The sign-in sequence of `child` when the invitation was made. |
| 64 | 16 | `inviteId` | The link's id within the campaign. Uses are counted under it. |
| 80 | 65 | `issuerKey` | The key that signs the campaign's free links. Zeros: none. |
| 145 | 65 | `temporaryKey` | The key that signs the transaction that uses the link. |
| 210 | 8 | `validFrom` | The first second at which the link may be used. |
| 218 | 8 | `expires` | The second from which it may not be used any more. |
| 226 | 4 | `maxUses` | How many times the link may be used. |
| 230 | 1 | `flavor` | 0 plain, 1 with a gift for one person, 2 from a sign-up host. |
| 231 | 8 | `billing` | Refills the sub-account's fuel at each use, from the link's funds. |
| 239 | 4 | `token` | The token the three amounts are in. |
| 243 | 8 | `starterFuel` | The amount the new account is given as fuel. |
| 251 | 8 | `gift` | The amount that waits for the new account as a gift. |
| 259 | 4 | `maxTransactionBytes` | The largest transaction the link pays for, packed. |
| 263 | 8 | `maxClaimGas` | The most claim gas that transaction may state. |
| 271 | 8 | `optionalTarget` | 0: any new account. Otherwise the one account it is for. |
| 279 | 1 | `flags` | Bits, below. |
| 280 | 8 | `app` | The app that is told of the sign-up. 0: none. |
| 288 | 32 | `appArg` | The app's own 32 bytes, handed to it as they are. |
| 320 | | | the end |

Times are seconds since 1970-01-01 00:00 UTC, as a transaction's expiration is. A link may
be used at a time `t` with `validFrom <= t < expires`.

### Flags

| Bit | Value | Name | Meaning |
| ---: | ---: | --- | --- |
| 0 | 1 | registered | The chain holds a record of the link, which pays for it. |
| 1 | 2 | existing account | An account that exists may accept. Kept for later. |
| 2 to 7 | 4 to 128 | | Not known. |

Without bit 0 the link is a free link: the invitation and the issuer's signature are all
there is, and it is paid from the campaign's pool. The bit is under the digest, so a free
link cannot be passed off as a registered one or the other way round.

Bit 1 has its place now so that the layout need not change when accepting is built. Until
then the codecs refuse it, so that nobody issues or takes such a link by mistake.

### Keys

A key is a point of the curve P-256, not compressed: the byte 04, then X, then Y, 32 bytes
each. An invitation cannot name a key of another curve.

A claim of a transaction holds a key as DER SubjectPublicKeyInfo. For a P-256 point that
is 26 fixed bytes and then the 65: `claim_key` (Rust) and `claimKey` (TypeScript) write
it. In that form the temporary key is the key of the claim of the transaction that uses
the link, and the issuer's key is what the chain's key checker is asked about.

## What the codecs refuse

| Reason in the vector | Refused |
| --- | --- |
| `length` | Any size but 320 bytes: one byte short, one byte long, none. |
| `unknown flag` | A flag bit from 2 to 7. |
| `reserved flag` | Flag bit 1, while it is kept for later. |

An unknown bit is looked for first: bytes with both kinds of bit are refused as `unknown
flag`. Writing refuses what reading refuses, so nothing is written that cannot be read.

The codecs judge nothing else. Whether an invitation is in time, whose it is, what it may
spend, what its flavor allows and whether its keys are keys at all is for the invite
service to decide, against the chain's state, when the link is used.

## Tests

```sh
cargo test --locked -- --test-threads=2                   # in this folder
cargo build --locked --target wasm32-unknown-unknown      # it builds for Wasm
```

The TypeScript tests (`invite/ui/src/statement.test.ts`) run with the page's other tests.

Both read `invite/ui/src/statement.vector.json`. It is kept in the page's folder because
the page's tests run in a copy of that folder alone; this crate's tests read it from
there. Its first entry says how to read it: three invitations with their fields, bytes
and digest, nine refusals with their reason, and two keys in both forms. Its bytes and
digests were written by a third, separate writing of the layout and not by either codec.
