# Ledger Window: proof verification plan

> **DO NOT DISPATCH AS A BUILD.** Retrospective verification-only task; the earlier plan was not re-executed. Current review/approval remains pending. Neither a gate pass nor this manifest supplies historical approval.

**Goal:** Revalidate export parser and cryptographic proof coverage.
**Architecture:** Existing source stays unchanged. This is a retrospective read-only verification task, not a reconstructed earlier implementation dispatch.
**Tech Stack:** Node >=22.12, TypeScript 7.1.2, @stellar/stellar-sdk 17.5.0, esbuild 0.25.11 (lock), npm.
**Source spec:** docs/superpowers/specs/2026-12-23-ledger-window-design.md

> RETROSPECTIVE 2026-12-23. Not an approved build plan or evidence that the original orchestrator accepted any task. No code mutation, key generation, signing or deployment; all gates are verification-only.

---

### Task 1: Revalidate export parser and cryptographic proof coverage

**Files:**
- Test: `src/export.ts`
- Test: `src/chain.ts`
- Test: `src/source.ts`
- Test: `src/check.ts`
- Test: `sample/proof.json`
- Test: `test/export.test.ts`
- Test: `test/check.test.ts`

**Effort:** high
**Model tier:** top
**Provides:** `check(request: Request, source: Source): Promise<Report>`

- [ ] **Step 1: Inspect the exact existing code and tests**
      Review the named tracked paths against the as-built design; no source generation or historical failing test is claimed.
- [ ] **Step 2: Run the existing verification gate**
      Run: `npm test && printf 'PASS\n'`
      Expected: PASS
      Scope of this check: Strict TypeScript + offline proof and negative tests pass; trusted anchor limitations remain.
- [ ] **Step 3: Commit (kernel-performed — no agent runs this)**
      Verification-only, no source edit; allow an empty worktree. Record current output separately, never invent a historical implementation commit.
      Message: `test: revalidate ledger-window proof boundary`
