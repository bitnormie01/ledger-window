<!-- demo-script-schema: v2 -->
# Ledger Window — demo script

## 0 — Production card

| field | value |
|---|---|
| Project | Ledger Window |
| Event | Stellar Hacks: Full Orbit |
| Target length | 1:30 |
| Resolution / fps | 1920×1080 @ 30 |
| Voice | Kokoro ONNX · af_heart |
| Music | off |
| Wallet on camera | N/A · read-only |
| Upload target | Local review only |
| Layout | framed · 1360×765 |
| Assembly | compose |
| Schema | v2 |

## 1 — Story & time budget

Prove: A default page returns ten of thirty requested ledgers and leaves out the marker.
Money shot: scene S2.

| criterion | weight | seconds |
|---|---|---|
| Working product | 30 | 27 |
| Innovation | 25 | 22.5 |
| Market fit | 25 | 22.5 |
| Code quality | 20 | 18 |

## 2 — Pre-flight — set up before recording

| # | item | how to verify | ✓ |
|---|---|---|---|
| 1 | App running | Hosted build, no local server. Open https://bitnormie01.github.io/ledger-window/ and https://github.com/bitnormie01/ledger-window and verify project headings. | ✓ |
| 2 | Demo data | Check the public Testnet example against the README. Confirm twenty ledgers and the marker ledger are missing. | ✓ |
| 3 | Wallet state | N/A. Public examples only, no signing or funding. | ✓ |
| 4 | Browser hygiene | New headless context at 1360×765, no login, storage state or extensions. | ✓ |
| 5 | Desktop hygiene | No desktop capture. Check the viewport for private data and notifications. | ✓ |
| 6 | Capture toolchain | See the session card below. Require row 20 before capture. | ✓ |
| 7 | Assets | Text title “Ledger Window”, Full Orbit outro and QR for https://github.com/bitnormie01/ledger-window. No logo or music. | ✓ |

Session card · 2026-12-24 · Step 2.5. Rows 9, 11, 16 and 19 passed with Node 22.21, npm 10.9, Python 3.13, over 35 GiB free and FFmpeg 8.1.1 with libx264, AAC and subtitles. Rows 5, 6, 8, 10, 12 and 13 are inapplicable for local headless capture with Kokoro. Row 20 subsequently passed with Chromium 161.0.8219.4 and Playwright FFmpeg.

## 3 — Shot list

| id | title | seconds | visual (route/action/window) | narration cue | driver | wallet verbs | gate assertion | retakes | take |
|---|---|---|---|---|---|---|---|---|---|
| S0 | Ledger Window | 6.3 | showCard title | S0 A successful export… | recorder | — | Project and claim visible | 3 | 1 |
| S1 | Define the range | 18.8 | Open the page and point to the ledger sample and expected range | S1 An analyst sends… | recorder | — | Ledger samples visible | 3 | 1 |
| S2 | Twenty missing ledgers | 24.0 | Select the default ledger query and inspect the report and marker | S2 Ledger Window compares… | recorder | — | twenty ledgers and the marker ledger are missing | 3 | 1 |
| S3 | A second way to lose data | 20.2 | Run the missing failed transaction example, then the complete control | S3 Even a single… | recorder | — | Missing failed transaction followed by complete verdict | 3 | 1 |
| S4 | Keep the proof | 13.0 | Show report download and proof bundle controls, then README verification scope | S4 Keep the report… | recorder | — | Report and proof controls present | 3 | 1 |
| S5 | Try it yourself | 5.8 | showCard outro | S5 Scan for the… | recorder | — | Full Orbit and repository QR visible | 3 | 1 |

## 4 — Narration script

**S0** · words: 13 · planned: 5.4s @ ~2.4 w/s · tone: conversational · gloss: Horizon → huh-RYE-zun
1. A successful export can still leave out the payment you need to find.

**S1** · words: 39 · planned: 16.2s @ ~2.4 w/s · tone: conversational · gloss: Horizon → huh-RYE-zun
1. An analyst sends you an export to investigate a missing transaction.
2. Every record in the file looks reasonable.
3. Before searching the rows, ask what the file should cover.
4. Here we expect thirty consecutive ledgers and a known marker transaction.

**S2** · words: 50 · planned: 20.8s @ ~2.4 w/s · tone: conversational · gloss: Horizon → huh-RYE-zun
1. Ledger Window compares the exported page with the requested range.
2. The default query returned just ten ledgers.
3. Twenty are missing, including the ledger containing our marker.
4. Searching this file for the transaction would give a misleading answer.
5. The report tells us where coverage ends and which records to fetch next.

**S3** · words: 42 · planned: 17.5s @ ~2.4 w/s · tone: conversational · gloss: Horizon → huh-RYE-zun
1. Even a single ledger can produce an incomplete export.
2. This query leaves out a failed transaction.
3. Compare it with the version that includes failures and asks for a larger page.
4. The complete sample accounts for all twenty eight transactions in that ledger.

**S4** · words: 27 · planned: 11.2s @ ~2.4 w/s · tone: conversational · gloss: Horizon → huh-RYE-zun
1. Keep the report alongside the original export and the proof bundle.
2. Another reviewer can check the comparison.
3. A complete result only covers the range you asked about.

**S5** · words: 12 · planned: 5.0s @ ~2.4 w/s · tone: conversational · gloss: Horizon → huh-RYE-zun
1. Scan for the sample queries and try them against your own export.

## 5 — Assembly plan

Cut directly from the title through S1, S2, S3 and S4 to the S5 repository card. Use compose with high-contrast sentence captions below the footage and a separate SRT. Music off. Normalize to −14 LUFS with finish.py and export 1080p H.264 to exports/demo-final.mp4 per references/demo-stack.md.

## 6 — QC record

| check | scene(s) | pass/fail | note |
|---|---|---|---|
| money shot visible | S2 | pass | Verified against the public sample or linked Testnet evidence |
| text legible at 1080p | S0–S5 | pass | Reviewed scene frames and browser screenshots |
| captions present + synced | S0–S5 | pass | Sentence clips and SRT checked against the script |
| no capture yellow border | S0–S5 | N/A | Browser capture only |
| no secret / no address that shouldn't be on screen | S0–S5 | pass | Public examples and public identifiers only |
| per-scene duration within budget | S0–S5 | pass | Actual seconds in order: 6.4, 18.9, 24.1, 20.3, 13.4, 5.9 |
| total duration within ±10% | S0–S5 | pass | 89.1 seconds |
| audio present, loudness sane | S0–S5 | pass | AAC 48 kHz, -14.7 LUFS |
| pointer visible at every click | S0–S5 | pass | Recorder pointer used for app interactions |
| title and captions clear of the product | S0–S5 | pass | Framed layout |
| narration matches the recorded result | S0–S5 | pass | Claims checked against the captured results |
| page errors reviewed (each listed with a verdict) | S0–S5 | pass | No page errors |

## 7 — Publish block

| field | value |
|---|---|
| Upload target + account | Local only, no upload authorized |
| Title | Ledger Window — Twenty missing ledgers |
| Description | A default page returns ten of thirty requested ledgers and leaves out the marker. Try it at https://bitnormie01.github.io/ledger-window/ Source https://github.com/bitnormie01/ledger-window · Public Stellar Testnet examples and prior results; synthetic voice Kokoro af_heart; no sped-up footage. Music attribution is inapplicable. |
| Tags | Stellar, Full Orbit, Testnet, Ledger Window |
| Disclosures | Public Stellar Testnet examples and prior results; synthetic voice Kokoro af_heart; no sped-up footage |
| Visibility | unlisted |
| URL | TBD |
| Verified logged-out | TBD |
| Resolves | submission-draft demo video URL |

## 8 — Status ledger

| date | event | by |
|---|---|---|
| 2026-12-24 | scripted | demo-studio |
| 2026-12-24 | approved | Project owner in chat, including Kokoro af_heart |
| 2026-12-24 | pre-flight verified | Demo Studio, six headless scene checks passed |
| 2026-12-24 | narrated (kokoro-onnx full, af_heart) | Demo Studio |
| 2026-12-24 | recorded (6/6 scenes) | Demo Studio |
| 2026-12-24 | assembled | Demo Studio |
| 2026-12-24 | finished (I=-14.7 LUFS) | Demo Studio |
| 2026-12-24 | rehearsed (silent preview) | Demo Studio |
| 2026-12-24 | QC passed [residuals:  human watch and listening pending] | Demo Studio |
