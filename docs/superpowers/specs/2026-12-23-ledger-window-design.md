# Ledger Window — as-built design and verification boundary
**RETROSPECTIVE 2026-12-23; not a historical design approval, build authorization or deployment approval.**
Source tree: `80e207f970b8f39bcbb05006c8da9d744a30abd1`. Event: Stellar Hacks: Full Orbit, developer tooling/open pool, dated deadline 2026-12-29 20:00 UTC. Reference: `docs/idea-forge/2026-12-21-ledger-window-brief.md`.
Archived design SHA-256 `e962b7d792a19fd91ee3d4f05222db2c4866e02f8ea4e27d9a1874bfb122336f`; original plan SHA-256 `3a300e35fee89d9a6a5f5f277dcb50dc705f9b40e568505035a98b25154579e4`; original manifest SHA-256 `d312b680fe61d70d6a380a025d1b8067f1bcea70198610e3b7fed6b7af82ee80`. Originals preserved offline, not used as current execution instructions; changed scope requires fresh review.
## Problem / scope
A data editor, analyst or developer publishes a Stellar export without noticing omitted records caused by defaults such as limit=10 or include_failed=false. Parse the supplied export, recompute a chain of Testnet headers and transaction results, and identify missing/wrong rows and the requested transaction placement.
The historical five-ledger header worksheet and protected one-shot marker plan evolved into a browser/CLI export checker for wider arbitrary ranges, hash-consistency verification, transaction result coverage, proof bundles and offline replay. There is no signed application transaction or contract. The separate marker tool has a write boundary. The original Step 1 conformance stop remains: later source must not inherit approval for a different architecture.
## Architecture and acceptance
### Components and interfaces
- `src/export.ts`: `parseExport(text): Parsed` accepts bounded CSV/TSV/semicolon or supported JSON/Horizon/RPC envelope shapes; returns normalized ledger rows or transaction hashes. Reject unreadable/out-of-range data, duplicate ledgers, malformed hashes and bad/missing range. Repeated transaction rows in operation exports are normalized by the checker.
- `src/chain.ts`: `readHeader(headerXdr): Header`, `readChain(headerXdrs,from,to): Header[]`, `readResults(header,pairs): Map<string,boolean>`, `checkEnvelope(txHash,envelopeXdr): {sourceAccount:string}` recompute SHA-256/XDR hashes for headers, contiguous predecessor links, full result-set hash, and exact envelope ID from Testnet passphrase. Wrong hashes reject rather than infer completeness.
- `src/source.ts`: `horizonSource(fetchImpl,timeoutMs)`, `emptyProof(capturedAt)`, `parseProof(text)`, `proofSource(proof)`, `recording(source,into)` separate fixed Horizon GETs, replay source and captured evidence. Read all pages for needed transactions including failures; check root identity; distinguish live result, dated replay, not verified. Proof integrity does not prove trusted-chain identity by itself.
- `src/check.ts`: `check(request:Request, source:Source): Promise<Report>` parses, chooses explicit or derived range, verifies chain then compares rows and transaction hashes. Reports complete/incomplete/rejected/not-verified, names missing/wrong ledger rows, transaction omissions and optional marker receipt. Max 2000 ledger or 60 transaction ledger range; detailed missing/count reads capped at 30 each; six-at-a-time batches. Range inferred from file cannot detect missing end rows.
- `src/cli.ts`: `main(argv:string[]): Promise<number>`, CLI 0 success, 1 incomplete, 2 invalid/unverified; proof save/replay. `src/main.ts` entry. `src/web.ts` and `public/` show samples, local file input, report/proof download. `scripts/build-site.mjs` bundles static site after strict tsc; `src/serve.ts` serves static site only. Existing Pages job uploads `site/`, not docs/private material.
- `src/marker.ts` optional Friendbot-funded marker creation is separate and NOT executed by audit or normal UI. It may write to Testnet only after explicit authorization; no private key secret is printed/stored by this audit. `scripts/verify-archive.py` is separate public history-archive verification, not a consensus-signature check.

### Failure and trust boundary
Testnet only; data saved on user's device, no file upload to application server. A valid proof proves consistency with the supplied anchor, not validator signatures. Failed fetches, malformed proof, incorrectly chained headers or partial result sets mean not verified. Detailed limits and inferred bounds are displayed. Checker does not repair files or promise completeness of operations/effects/balances. No actual market or user demand demonstrated.

### Acceptance checklist
Default ledger page with 10/30 and marker in skipped ledger; transactions without include_failed miss one failed row; default transaction page omits 18/28; complete control verifies. Altered saved results/headers reject; explicit range and marker identity are required for external claims. Use `npm test` (strict build plus node:test) and CLI offline proof. Existing public page GET is not full interactive browser acceptance or editorial validation.

### Design decisions
- Why hash exact header and result bytes? → source must show omitted or wrong rows based on canonical chain consistency, not file counts alone.
- Why proof replay? → Testnet history can expire/reset; captured evidence can be replayed with date and offline label, never presented as live.
- Why no contract? → export checking is read-only; optional marker is a separate classic operation and has no contract deploy gate.
- What changed? → Wider scope and cryptographic verification compared with earlier stopped five-ledger design; current retrospective review is not prior architectural approval.

## Toolchain
Node >=22.12, TypeScript 7.1.2, @stellar/stellar-sdk 17.5.0, esbuild 0.25.11 (lock), npm.
## Current verification
Isolated workspace-cache npm ci --ignore-scripts --no-audit --no-fund followed by npm test: locked strict TypeScript and static site build passed, 13/13 tests PASS (Node 24.24.0, npm 11.21.3). First default cache attempt failed due unwritable cache; fixed by selecting a writable workspace cache, no code change.
GET Pages returned HTTP 200; direct official Horizon GET for a14b99fadbea3f3fbce17509a637734e5c21861787c52cde250a61c78a0e39fa returned 200, successful, ledger 6387374 and close time 2026-12-22T17:28:47Z.
## Approval disposition
The original archive records Step 0 LOCAL approval, design and written-spec approvals; two correction rounds failed the final Step 1 conformance audit (restore/restart authority and malformed-success handling), no Step 2 authorized. Later released product is not a pass for that earlier plan. This spec records the observable code and checks, not evidence of an earlier approval. Independent current conformance review is required; no historical state or source is rewritten.

## Additional current command evidence
13/13 tests plus strict build; offline CLI proof for 6387374 returned complete, exit 0; output explicitly labeled saved replay at 2026-12-22T23:03:31.667Z.
