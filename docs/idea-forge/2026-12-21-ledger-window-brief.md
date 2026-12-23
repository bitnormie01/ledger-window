# Ledger Window: Show what a missing ledger hides

> **Historical brief recovered; public-safe derivative dated 2026-12-23.** Original archived file SHA-256 `c7f9055272f8ee43833a3c54dfa920954829a642b1d4176860e6f3526f843d4b`. It records the initial idea, not the later changed implementation's approval. Internal coordination phrasing omitted/generalized. The original archive records Step 0 LOCAL approval, design and written-spec approvals; two correction rounds failed the final Step 1 conformance audit (restore/restart authority and malformed-success handling), no Step 2 authorized. Later released product is not a pass for that earlier plan. Current scope: The historical five-ledger header worksheet and protected one-shot marker plan evolved into a browser/CLI export checker for wider arbitrary ranges, hash-consistency verification, transaction result coverage, proof bundles and offline replay. There is no signed application transaction or contract. The separate marker tool has a write boundary. The original Step 1 conformance stop remains: later source must not inherit approval for a different architecture. See [current design](../superpowers/specs/2026-12-23-ledger-window-design.md) and the recovery runsheet.

## Problem
A data editor is about to publish a five-ledger sample for a workshop. If the export omits the ledger holding the example transaction, readers cannot reproduce the lesson and the editor must rebuild the sample.

## Solution
Ledger Window shows a data editor which ledger their export skipped and whether it contains the transaction they expected.

## Must-have demo features
1. Compare the supplied five-ledger inclusive range to the small export’s actual header rows; name each absent sequence. Distinguish an absent header from a present header reporting zero successful transactions.
2. Check the project's one original successful Testnet marker transaction independently and show whether its confirmed ledger is missing. Show the linked public receipt, verified network, and exact ledger, or “not verified” with reason.
3. Ship the complete original five headers and an explicitly derived four-row control that omits the marker’s ledger. Let a judge rerun both without a wallet. “5/5 headers” means header coverage only, never full transaction coverage. Reject duplicate, foreign or conflicting headers; never count a repeated row as a missing ledger. Dated saved evidence must say replay, never live.

## Target sponsor track(s)
Stellar Development Foundation, one open Full Orbit prize pool; developer tooling for editors of public data. Not a separate prize track.

## Judging criteria (published)
Working product 30; innovation 25; market fit 25; code quality 20. Judges clone/build/run and check on-chain references. Source: Dec 16 capture in docs/resources/2026-12-16-stellar-hacks-full-orbit/event.md, linked to the [rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules). The published deadline in that capture is 2026-12-29 20:00 UTC.

## Why it wins
[Galexie’s detect-gaps](https://developers.stellar.org/docs/data/indexers/build-your-own/galexie/admin_guide/running) already finds missing ledgers in a data lake. Ledger Window’s working-product edge for a downstream editor is narrower: identify the missing row **and** show that the editor’s named transaction belongs to it, without configuring the original exporter.

## Demo money shot
**0–4s, before:** “Expected: 5 ledgers; export: 4 rows” and the workshop’s expected transaction. **4–6s, one action:** click **Check sample**. **6–15s, after:** the missing ledger lights up beside the independently fetched Testnet transaction in that ledger; “missing ≠ zero”. An unreachable source must display “not verified”, not a green result.

## Out of scope (explicit)
No full-history scans, automatic repair, arbitrary user-specified URLs, wallet histories or balances, personal information, assessment of the entire network, or claims that all operation rows are complete. No contract, real funds, live market, mainnet or third-party identities. Public publishing/submission is not cleared. No claim of editor adoption, superior software quality or globally novel gap detection.

## Feasibility notes for the architect (primitives, not design)
From pack sponsors/stellar-sdf-core.md, verbatim: `Testnet "Test SDF Network ; September 2015"`; `testnet Horizon https://horizon-testnet.stellar.org`; `Use Stellar CLI 30.0.1, Soroban Rust SDK 30.0.0 and JavaScript SDK 17.4.0 (Node 22.12 or later).` The dated pack conflicts with an older version snapshot; verify before pinning. No CLI/Rust contract or contract address is needed for this classic operation.
- Public primitives, since pack has no endpoint signatures: [GET /ledgers/{sequence}](https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-a-ledger), [GET /transactions/{transaction_hash}](https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-a-transaction). Horizon header sequence/hash/successful_transaction_count and transaction hash/ledger/successful/source_account, plus its operation record. Check the project marker's expected ManageData operation name/value and source; reject wrong network, failed/foreign/purported marker or header mismatch. A present header with a zero counter says **zero successful transactions**, not necessarily zero failed transactions.
- Exactly one original project-authored operation, later and only through preflight/approved gate: a fixed nonpersonal ManageData test marker on a new project-only faucet-funded Testnet account. The faucet bootstrap is separate; never claim its transaction as original proof. No chain action, account or hash exists for this brief yet. Day-1 external dependency: free SDF Testnet (faucet funding and public Horizon readback); no paid service, secret on screen, or fallback to someone else's receipt. Save just five headers, the marker’s own public evidence and capture time for **labeled replay**. The [SDK operation signature](https://stellar.github.io/js-stellar-sdk/reference/core-transactions/) is `static manageData: (opts: ManageDataOpts) => Operation;` with name, value and optional source. Read-only check on Dec 21 returned HTTP 200 and the required header fields; not chain proof for this project.

## Assumptions
assumed: target tracks = open pool, developer tooling/public-good data as an illustrative lane.
assumed: team/build capacity = autonomous architect → executor pool → reviewer plus builder; independent review was used.
assumed: builder skill set = TypeScript and Stellar SDK.
assumed: risk appetite = safe-feasible as locked from guide recommendation; working product is the largest criterion.
