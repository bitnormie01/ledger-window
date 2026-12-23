# Ledger Window — current draft, NOT FILED (retrospective 2026-12-23)
Event / platform: Stellar Hacks: Full Orbit, DoraHacks. Track: open pool, developer tooling. Name: Ledger Window.
One-liner: Identify what Stellar ledger or transaction exports omit, using linked headers and transaction result proofs.
Description: A data editor, analyst or developer publishes a Stellar export without noticing omitted records caused by defaults such as limit=10 or include_failed=false. Parse the supplied export, recompute a chain of Testnet headers and transaction results, and identify missing/wrong rows and the requested transaction placement.
Stack: Node >=22.12, TypeScript 7.1.2, @stellar/stellar-sdk 17.5.0, esbuild 0.25.11 (lock), npm.
Source: https://github.com/bitnormie01/ledger-window (public; no visibility changes authorized here).
Team/author: actual entrant identity, rights, team members and allowed entries require owner verification. AI-assisted code work; do not infer a legal identity or prior consent from this document.
Run: npm ci --ignore-scripts; npm start; open http://127.0.0.1:4173; npm test.
Demo video: https://github.com/bitnormie01/ledger-window/blob/main/docs/demo/ledger-window-demo.mp4. Existing public file is not evidence of recorded original script or verified media QC.
Live demo: https://bitnormie01.github.io/ledger-window/.
Stellar evidence: [public Testnet transaction](https://horizon-testnet.stellar.org/transactions/a14b99fadbea3f3fbce17509a637734e5c21861787c52cde250a61c78a0e39fa); README identifies the original ManageData marker; direct official-source receipt verifies exact hash and ledger successful. Ownership, separate marker operation fields and organizer acceptance remain unverified by this audit.
Contract: not applicable, read-only tool; optional sample/marker scripts separate and not executed.
Closing: no submission, release publication, identity, admissibility, rights or eligibility action taken in recovery. Verify current official rules, genuine project-owned evidence and entry allowance before submission. Unknown form fields remain unknown, not omitted approvals.
