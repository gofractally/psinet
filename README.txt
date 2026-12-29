Git bundles of the local branch tips of psibase that were on no remote on
28 Dec 2026, kept here so that they exist outside one machine.
Private: they include branches whose push to the public repository is held.

FROM THE MAC
psibase-local-only-28dec.bundle                134 tips, made 23:16
psibase-local-only-28dec-after-cleanup.bundle  128 tips, made after the
  clean-up of old work trees: it adds seven commits of files that were found
  uncommitted in old work trees (held, unfinished, each on its own branch)
  and branch names for commits that had none (kept-detached/...).
  sha256 36831be4703f63b37dfdc1d3b6ae42f74615bb8b555669fab974bcae2174a124

FROM THE LINUX BUILD MACHINE
linux-psibase-vc-local-only-28dec.bundle       14 tips of one clone there
  that were on no branch of GitHub.
  sha256 c952f27d9a487e5732669cd16da06b195186b2e15b8119e77522c00f387a9ecc
linux-psibase-tx-Transact-test.diff            an uncommitted test case
  (44 lines added to packages/system/Transact/test/Transact-test.cpp),
  written by git diff in a tree that stands on psibase e0ea4bd456.
  Not compiled or run since; apply with git apply on that commit.
  sha256 4aedd6d1ef4c04320346975b04851c214514412c37d2f909af603ed37fb85c55

FROM AN OLD WORK TREE ON THE MAC THAT NO SESSION CLAIMS
psibase-pql-tokens2-leftover-28dec.bundle      one commit, 14b5f2b60a, on
  top of psibase b2c9f854ed (branch claude/pql-tokens2, which is public):
  90 changed files and 2 new ones as they stood, last written 1 Dec 2026.
  Not compiled, not run, not reviewed. Kept private because nobody has read
  it; it may be published once somebody has.
  sha256 643ec0d231f98bfb479e0ae846979259978eec06a9325c85dff1821dbd4d620d

Read a bundle with: git bundle list-heads <file>
