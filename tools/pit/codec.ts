import { resolvedIntroCodec as codec } from 'home-intro-codec'
import { namesQuery } from 'account-resolver'

export const resolvedIntroCodec = (lookup: (query: string) => Promise<unknown>) =>
  codec((ids: bigint[] | string) => lookup(typeof ids === 'string' ? ids : namesQuery(ids)))
