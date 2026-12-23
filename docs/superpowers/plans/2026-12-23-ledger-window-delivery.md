# Ledger Window: delivery verification plan

> **DO NOT DISPATCH AS A BUILD.** Retrospective verification-only task; the earlier plan was not re-executed. Current review/approval remains pending. Neither a gate pass nor this manifest supplies historical approval.

**Goal:** Inspect public Pages and committed media metadata.
**Architecture:** Existing source stays unchanged. This is a retrospective read-only verification task, not a reconstructed earlier implementation dispatch.
**Tech Stack:** Node >=22.12, TypeScript 7.1.2, @stellar/stellar-sdk 17.5.0, esbuild 0.25.11 (lock), npm.
**Source spec:** docs/superpowers/specs/2026-12-23-ledger-window-design.md

> RETROSPECTIVE 2026-12-23. Not an approved build plan or evidence that the original orchestrator accepted any task. No code mutation, key generation, signing or deployment; all gates are verification-only.

---

### Task 3: Inspect public Pages and committed media metadata

**Files:**
- Test: `.github/workflows/pages.yml`
- Test: `.github/workflows/ci.yml`
- Test: `docs/demo/ledger-window-demo.mp4`
- Test: `README.md`

**Depends on:** Task 2
**Effort:** medium
**Model tier:** standard
**Provides:** `Existing Pages GET reachable and media metadata parseable`
**Requires:** `main(argv: string[]): Promise<number>`

Verified upstream interface/result contract: `main(argv: string[]): Promise<number>` (must be independently established first).

- [ ] **Step 1: Inspect the exact existing code and tests**
      Review the named tracked paths against the as-built design; no source generation or historical failing test is claimed.
- [ ] **Step 2: Run the existing verification gate**
      Run: `curl -fsS --max-time 20 https://bitnormie01.github.io/ledger-window/ >/dev/null && ffprobe -v error -show_entries format=duration docs/demo/ledger-window-demo.mp4 && printf 'PASS\n'`
      Expected: PASS
      Scope of this check: Static page reachable; committed demo metadata decodable. No deploy/signing action.
- [ ] **Step 3: Commit (kernel-performed — no agent runs this)**
      Verification-only, no source edit; allow an empty worktree. Record current output separately, never invent a historical implementation commit.
      Message: `test: revalidate ledger-window delivery boundary`
