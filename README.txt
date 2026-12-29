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

Read a bundle with: git bundle list-heads <file>
