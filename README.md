# Ledger Window

[![Watch the demo: a missing ledger lights up next to the transaction it held](docs/demo/thumbnail.png)](docs/demo/ledger-window-demo.mp4)

**Which ledger did your export skip, and was your transaction in it?**

Ledger Window takes a small export of Stellar ledger headers, names every ledger the file
left out of a five-ledger range, and shows whether a transaction you care about was inside
one of them. It does not take the API's word for that second part: it recomputes it from
hashes.

## Who it is for

Someone about to publish or hand on a small slice of ledger data: a workshop or tutorial
author, a data editor, a developer writing a bug report. If the export silently dropped the
ledger that holds the example transaction, readers cannot reproduce the lesson. A missing
row also reads very easily as "nothing happened there", which is a different claim.

## How to run

You need Node 22.12 or later and an internet connection for live mode. There are no
environment variables, accounts, wallets or keys to set up.

```sh
npm ci
npm start
```

Open <http://127.0.0.1:4173>. `npm start` builds and serves the page; `--port` or `PORT`
changes the port (`npm start -- --port 5000`).

1. The page opens with a sample export that has **4 rows** for a **5 ledger** range.
2. Press **Check sample**. The missing ledger lights up, next to the Testnet transaction
   that is inside it.
3. Try **Sample: all five rows**, or **Open your file**, or switch to **Replay saved
   evidence**, which works offline and is labelled as a dated replay.

Tests run offline:

```sh
npm test
```

## On Testnet

The project's one marker is a classic `ManageData` operation
(`ledger-window:marker` = `missing-is-not-zero`) from a throwaway account funded by
Friendbot.

| | |
|---|---|
| Transaction | [`a14b99fadbea3f3fbce17509a637734e5c21861787c52cde250a61c78a0e39fa`](https://stellar.expert/explorer/testnet/tx/a14b99fadbea3f3fbce17509a637734e5c21861787c52cde250a61c78a0e39fa) |
| Ledger | [`6387374`](https://stellar.expert/explorer/testnet/ledger/6387374), in the window `6387372` to `6387376` |
| Horizon | [receipt](https://horizon-testnet.stellar.org/transactions/a14b99fadbea3f3fbce17509a637734e5c21861787c52cde250a61c78a0e39fa) |

There is no contract: the product reads ledger data, so it has nothing to deploy.

To check the saved evidence without Horizon and without any of this project's code, compare
it with SDF's history archive (Python 3.9+, standard library only):

```sh
python scripts/verify-archive.py sample
```

### If Testnet has been reset, or the records are gone

Live mode then says **not verified** and shows no green result. Replay still works offline.
To get a live result again, make your own marker (about 30 seconds):

```sh
npm run marker
npm start -- --sample my-sample
```

`npm run marker` generates a key in memory, funds it with Friendbot, submits the marker,
verifies it and writes `my-sample/`. The key is never written or printed.

### Check your own transaction

Any successful Testnet transaction works. This builds a five-ledger window around it:

```sh
npm run capture -- <transaction hash> my-sample-2
npm start -- --sample my-sample-2
```

## Command line

```sh
npm run check -- sample/omitted.csv
npm run check -- sample/omitted.json --replay
```

Exit code `0`: all five headers present. `1`: ledgers are missing. `2`: the file was
rejected, or something could not be verified.

### Export format

CSV with exactly this header line, or JSON as in [`sample/intact.json`](sample/intact.json):

```
sequence,hash,closed_at,successful_transaction_count
```

`closed_at` looks like `2026-12-22T17:28:37Z`. Rows must be in ascending order. A file with
a repeated, out-of-range or altered row is rejected whole, so a duplicate can never be
counted as coverage.

## How the proof works

A ledger's ID is the SHA-256 of its header. The header contains the SHA-256 of the results
of every transaction in that ledger. So for five consecutive ledgers the tool:

1. hashes each header to get the ledger ID, and checks that each names the one before it;
2. hashes each ledger's full list of transaction results and compares it with the value
   inside that header, which also fixes the successful-transaction count;
3. hashes the transaction envelope to get its ID, and finds that ID with a success result in
   one of those lists;
4. for a marker, checks the source account and the single `ManageData` name and value.

Live mode reads all of this from `https://horizon-testnet.stellar.org` when you click, and
also requires the five ledger IDs to equal the saved ones. Replay runs steps 1 to 4 on the
saved bytes only. Both go through the same code. Anything that does not add up is shown as
**not verified**; a server calling a transaction "successful" counts for nothing by itself.

The file and the transaction are judged separately. A bad file does not hide the receipt,
and a valid receipt never makes a file look more complete.

## What is mocked, limited or unfinished

- **The gap in the demo is made on purpose.** `sample/omitted.*` is the complete export with
  one row removed. No real export or network lost data.
- **Replay is saved evidence**, captured at the time shown on screen. It proves the saved
  bytes agree with each other; it does not contact the network.
- **What you still trust:** that the five ledger IDs are Testnet's. The app reads them from
  Horizon, and the archive script reads the history archive. SDF runs both, and nothing here
  checks validator signatures.
- **Headers only.** "5/5" never means every transaction, operation or event was exported.
- **Fixed scope:** Testnet only, five consecutive ledgers, one expected transaction, and no
  scanning of history or repair of exports.
- The tests build altered ledgers for cases Testnet rarely shows, such as a ledger with no
  transactions, and use a stand-in Horizon. No test touches the network.
- No user research or adoption yet.

Gap detection itself is not new: Galexie's
[`detect-gaps`](https://developers.stellar.org/docs/data/indexers/build-your-own/galexie/admin_guide/running)
finds missing ledgers in a data lake, from the exporter's side. Ledger Window is for the
person holding the exported file, and ties the gap to a transaction they can prove.

## Code map

| Path | What it holds |
|---|---|
| `src/chain.ts` | the hash checks; pure, no network |
| `src/export.ts` | strict parsing of the file under test |
| `src/check.ts` | one check: coverage and receipt, kept separate |
| `src/horizon.ts` | read-only client, one fixed host, no redirects, timeouts |
| `src/server.ts`, `public/` | loopback page |
| `src/cli.ts`, `src/capture.ts`, `src/marker.ts` | command line tools |
| `sample/` | the saved evidence and sample exports |

The server listens on `127.0.0.1` only, rejects other host names, stores nothing and never
signs. The only signing in the project is `npm run marker`, with a key that exists for
that one run.

## License

[MIT](LICENSE)
