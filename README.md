<!-- readme-schema: R3-cli-tool v1 + event-overlay -->
# Ledger Window

Check Stellar ledger and transaction exports for missing data.

## Demo

**Live page (Testnet, runs in your browser):** https://bitnormie01.github.io/ledger-window/

[![Watch the demo (89 seconds): one default Horizon query returns 10 of 30 ledgers](docs/demo/thumbnail.png)](docs/demo/ledger-window-demo.mp4)

## What it does

**Did your Stellar export silently leave something out?**

Give Ledger Window a ledger or transaction export. It rebuilds the real Testnet ledgers from
their hashes and names what the file does not have: missing ledgers, wrong rows, missing
transactions, and whether the one transaction you care about is in it. It runs in the browser
(a static page, no server, no wallet, nothing uploaded) or from the command line.

A short export looks exactly like a complete one. With Horizon's defaults:

- a query returns **10 records** unless you set `limit`
  ([ledger transactions reference](https://developers.stellar.org/docs/data/apis/horizon/api-reference/retrieve-a-ledgers-transactions));
- **failed transactions are left out** unless you pass `include_failed=true`.

Neither raises an error. Forgetting the flag has happened in real code: in
[Tx-wats/core#173](https://github.com/Tx-wats/core/pull/173) (merged September 2026) a
monitoring poller never asked for failed transactions, so its "transaction failed" alert could
never fire, and its tests did not notice.

**Who it is for:** Someone about to publish, hand on or rely on a slice of Stellar data: a tutorial or workshop
author, an analyst, a developer attaching data to a bug report, a reviewer who was sent such a
file.

To be plain about demand: **no one is known to have asked for this tool**, and it has no users
yet. The evidence above is that the mistake it catches is easy to make, not that people will
use a checker for it.

## Quickstart

Node 22.12 or later. No accounts, keys or environment variables.

```sh
npm ci
npm start
```

Open <http://127.0.0.1:4173> (`npm start -- --port 5000` for another port) and click a sample.
Each sample is the **unedited answer of a real Horizon query**, linked on the page:

| Sample | Result |
|---|---|
| 30 ledgers wanted, one query with no `limit` | 20 ledgers missing, including the one with the marker transaction |
| One ledger's transactions without `include_failed` | the one failed transaction is absent |
| One ledger's transactions with no parameters | 18 of 28 transactions absent |
| The same ledger with `include_failed=true&limit=200` | complete |

The queries and ranges were chosen to show these mistakes; the data in them was not altered. If
a live check of a sample fails (for example after a Testnet reset), the page replays the saved
bytes instead and says so.

Then open your own file, say which ledgers you meant to export, and optionally paste the hash
of your transaction. From a check you can download the list of what is missing, and a **proof
bundle** that repeats the check with no network.

`npm run marker` writes a new transaction of your own to Testnet (throwaway key, funded by
Friendbot, never saved).

## Built at Stellar Hacks: Full Orbit

Open pool, developer tooling. Team/entrant details are not independently verified here. The repository records work during the event and subsequent documentation repair; no claim of organizer acceptance or submitted entry. See [recovery runsheet](docs/guide/2026-12-23-stellar-hacks-full-orbit-runsheet.md) for exact historical/current boundaries, limitations and unresolved gates.

## Install

Node 22.12 or later. Run npm ci using the committed package lock. npm run build creates the static site.

## Usage

```sh
npm run check -- sample/ledger-page.json --from 6387355 --to 6387384 --tx a14b99fadbea3f3fbce17509a637734e5c21861787c52cde250a61c78a0e39fa
npm run check -- sample/complete.json --proof sample/proof.json     # offline
npm run check -- my-export.csv --from 100 --to 200 --save proof.json
```

Exit code `0`: nothing missing. `1`: something is missing or wrong. `2`: the file was rejected
or something could not be verified. So it can gate a publishing script.

## Commands / API reference

CSV, TSV or semicolon-separated text with a header line; JSON arrays; newline-delimited JSON; a
Horizon page; a Stellar RPC `getLedgers` or `getTransactions` response.

| Kind | Needed | Also checked if present |
|---|---|---|
| Ledgers | `sequence` or `ledger_sequence` | `hash` / `ledger_hash`, `closed_at` / `ledgerCloseTime`, `successful_transaction_count` / `tx_success_count` |
| Transactions | `transaction_hash`, `txHash` or `hash` | `ledger` or `ledger_sequence` |

Column names follow Horizon and RPC; the other spellings are meant for warehouse-style exports.
No file from stellar-etl or Hubble itself has been tried. A file with a repeated ledger or an
unreadable value is rejected whole.

## How it works

### How the proof works
A ledger's ID is the SHA-256 of its header. The header names the ID of the ledger before it and
contains the SHA-256 of the results of every transaction in the ledger. So the tool:

1. hashes every header in your range and checks that each names the one before it;
2. hashes a ledger's full list of transaction results and compares it with the value in that
   header, so a list with anything removed or changed does not pass;
3. hashes your transaction's envelope to get its ID and finds that ID in one of those lists.

Anything that does not add up is shown as **not verified**, never as complete.

To check a proof bundle against SDF's history archive, without Horizon or this code
(Python 3.9+): `python scripts/verify-archive.py sample/proof.json`.

### On Testnet
| | |
|---|---|
| Marker transaction (`ManageData`, `ledger-window:marker`) | [`a14b99fa…e39fa`](https://stellar.expert/explorer/testnet/tx/a14b99fadbea3f3fbce17509a637734e5c21861787c52cde250a61c78a0e39fa) |
| Its ledger | [`6387374`](https://stellar.expert/explorer/testnet/ledger/6387374) |

There is no contract: the tool reads ledger data, so there is nothing to deploy.

### Development
`npm test` runs offline, against the real saved bytes in `sample/` (altered in places to see
the checks fail). CI runs it on Linux and Windows.

| Path | What it holds |
|---|---|
| `src/chain.ts` | the hash checks; pure |
| `src/export.ts` | reading the file under test |
| `src/check.ts` | comparing the two |
| `src/source.ts` | Testnet Horizon (one fixed host) and proof bundles |
| `src/web.ts`, `public/` | the page; `npm run build` puts it in `site/` |
| `src/cli.ts`, `src/serve.ts`, `src/marker.ts` | command line, local static server, marker |
| `scripts/capture-samples.mjs` | how `sample/` was made |

`site/` is self-contained and can be served by any static host.

## How to run

```sh
git clone https://github.com/bitnormie01/ledger-window.git
cd ledger-window
npm ci
npm start
```
Open http://127.0.0.1:4173. No credentials or wallet needed by the read-only app. Run npm test to recheck offline code paths. Optional sample/marker write commands are not part of startup or ordinary checking; they require separate authorized Testnet-only use.

## Roadmap

- **Testnet only.**
- **The anchor is trusted.** The hashes prove the ledgers are consistent with each other. That
  they are Testnet's comes from Horizon (or the history archive in the script). Validator
  signatures are not checked. An offline replay proves only that the bundle is consistent.
- **Ranges:** up to 2000 ledgers for a ledger export, 60 for a transaction export. For a ledger
  export, the contents of at most 30 missing ledgers and 30 counted rows are read; beyond that
  a row's transaction count is not checked.
- If you give no range it comes from the file, so rows lost at either end cannot be noticed.
  The page says so when that happens.
- Operations, effects, balances and other columns are not checked. An operations export is
  checked only for which transactions it mentions.
- It reports what is missing; it does not rebuild your file.
- Horizon limits request rates; large ranges use many requests.

Finding gaps is not new: Galexie's
[`detect-gaps`](https://developers.stellar.org/docs/data/indexers/build-your-own/galexie/admin_guide/running)
audits a data lake, and Horizon has its own gap detection for its database. Both serve whoever
runs the pipeline. Ledger Window serves whoever holds the exported file.

## License

[MIT](LICENSE)
