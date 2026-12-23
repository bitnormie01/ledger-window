# Ledger Window: interface verification plan

> **DO NOT DISPATCH AS A BUILD.** Retrospective verification-only task; the earlier plan was not re-executed. Current review/approval remains pending. Neither a gate pass nor this manifest supplies historical approval.

**Goal:** Verify CLI replay and existing static server.
**Architecture:** Existing source stays unchanged. This is a retrospective read-only verification task, not a reconstructed earlier implementation dispatch.
**Tech Stack:** Node >=22.12, TypeScript 7.1.2, @stellar/stellar-sdk 17.5.0, esbuild 0.25.11 (lock), npm.
**Source spec:** docs/superpowers/specs/2026-12-23-ledger-window-design.md

> RETROSPECTIVE 2026-12-23. Not an approved build plan or evidence that the original orchestrator accepted any task. No code mutation, key generation, signing or deployment; all gates are verification-only.

---

### Task 2: Verify CLI replay and existing static server

**Files:**
- Test: `src/cli.ts`
- Test: `src/main.ts`
- Test: `src/serve.ts`
- Test: `src/web.ts`
- Test: `scripts/build-site.mjs`
- Test: `public/index.html`
- Test: `sample/complete.json`
- Test: `sample/proof.json`
- Test: `test/tools.test.ts`

**Depends on:** Task 1
**Effort:** medium
**Model tier:** standard
**Provides:** `main(argv: string[]): Promise<number>`
**Requires:** `check(request: Request, source: Source): Promise<Report>`

Verified upstream interface/result contract: `check(request: Request, source: Source): Promise<Report>` (must be independently established first).

- [ ] **Step 1: Inspect the exact existing code and tests**
      Review the named tracked paths against the as-built design; no source generation or historical failing test is claimed.
- [ ] **Step 2: Run the existing verification gate**
      Run: `node --test dist/test/tools.test.js && node dist/src/main.js sample/complete.json --proof sample/proof.json && printf 'PASS\n'`
      Expected: PASS
      Scope of this check: CLI 0 and tooling tests pass using saved proof, no live transaction.
- [ ] **Step 3: Commit (kernel-performed — no agent runs this)**
      Verification-only, no source edit; allow an empty worktree. Record current output separately, never invent a historical implementation commit.
      Message: `test: revalidate ledger-window interface boundary`
