Git bundles of the local branch tips of psibase that were on no remote on
28 Dec 2026, kept here so that they exist outside one machine.
Private: they include branches whose push to the public repository is held.

psibase-local-only-28dec.bundle                134 tips, made 23:16
psibase-local-only-28dec-after-cleanup.bundle  128 tips, made after the
  clean-up of old work trees: it adds seven commits of files that were found
  uncommitted in old work trees (held, unfinished, each on its own branch)
  and branch names for commits that had none (kept-detached/...).
  sha256 36831be4703f63b37dfdc1d3b6ae42f74615bb8b555669fab974bcae2174a124

Read with: git bundle list-heads <file>
