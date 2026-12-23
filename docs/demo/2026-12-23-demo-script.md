<!-- demo-script-schema: v2 -->
# Ledger Window — demo script

## 0 — Production card
RETROSPECTIVE prospective re-record proposal, not the original script used for existing committed media. No fresh production approval, take, QC or upload occurred.
| field | value |
|---|---|
| Project | Ledger Window |
| Event | Stellar Hacks: Full Orbit |
| Target length | 60s |
| Resolution / fps | 1920×1080 / 30 |
| Voice | User-approved narrator or approved local voice (not yet selected) |
| Music | off |
| Wallet on camera | no |
| Upload target | none authorized; existing repository media retained |
| Layout | framed · 1920×1080 |
| Assembly | compose |
| Schema | v2 |

## 1 — Story & time budget
Name the ledgers omitted by a default query and locate the requested transaction.
Money shot: S2
| criterion | weight | seconds |
|---|---|---|
| Working product | 30 | 18 |
| Innovation | 25 | 15 |
| Market fit | 25 | 15 |
| Code quality | 20 | 12 |

## 2 — Pre-flight — set up before recording
| # | item | how to verify | ✓ |
|---|---|---|---|
| 1 | App running | npm start; http://127.0.0.1:4173/ must respond | not verified for a new take |
| 2 | Demo data | Use labeled committed sample; verify exact source/rerun | pending |
| 3 | Wallet state | N/A: read-only UI | N/A |
| 4 | Browser hygiene | isolated protected browser; no credentials or storage state | pending |
| 5 | Desktop hygiene | no account, secrets, notifications or private context in view | pending |
| 6 | Capture toolchain | docs/tollgate/2026-12-23-tollgate.md; complete new protected recorder check first | pending |
| 7 | Assets | Project title + public repo URL; committed thumbnail; no music | pending |

## 3 — Shot list
| id | title | seconds | visual (route/action/window) | narration cue | driver | wallet verbs | gate assertion | retakes | take |
|---|---|---|---|---|---|---|---|---|---|
| S0 | Title | 5 | showCard title | S0: This is Ledger… | recorder | N/A | Observable result; no placeholder success | 3 | |
| S1 | The problem | 15 | show existing local app and sample | S1: A Horizon export… | recorder | N/A | Observable result; no placeholder success | 3 | |
| S2 | The key check | 25 | Check sample then show exact result | S2: Select the sample… | recorder | N/A | Observable result; no placeholder success | 3 | |
| S3 | Boundaries | 10 | show report/source and limitations | S3: The proof recomputes… | recorder | N/A | Observable result; no placeholder success | 3 | |
| S4 | Outro | 5 | showCard outro | S4: Review the source… | recorder | N/A | Observable result; no placeholder success | 3 | |

## 4 — Narration script
**S0** — 13 words, 5.4s at planning rate, measured calm; pronunciation: Stellar = STEL-er, Ledger Window as written.
1. This is Ledger Window, a Stellar Testnet developer tool for checking public evidence.
**S1** — 37 words, 15.4s at planning rate, measured calm; pronunciation: Stellar = STEL-er, Ledger Window as written.
1. A Horizon export may appear complete while silently omitting data.
2. A default query can return only a fraction of the requested ledgers.
3. The file alone cannot establish what is absent.
4. We compare it against the ledger source.
**S2** — 61 words, 25.4s at planning rate, measured calm; pronunciation: Stellar = STEL-er, Ledger Window as written.
1. Select the sample with a default page of ten records.
2. The requested range contains thirty ledgers, so twenty are absent.
3. The checker shows the expected marker transaction and its missing ledger.
4. Open the complete control and see how the verdict changes.
5. Download the report and the source proof bundle.
6. The offline replay uses recorded bytes; it is not current network evidence.
**S3** — 25 words, 10.4s at planning rate, measured calm; pronunciation: Stellar = STEL-er, Ledger Window as written.
1. The proof recomputes chains and result hashes, not validator signatures.
2. A range inferred from the file cannot detect missing end rows.
3. No account is required.
**S4** — 10 words, 4.2s at planning rate, measured calm; pronunciation: Stellar = STEL-er, Ledger Window as written.
1. Review the source and run instructions before trusting the result.

## 5 — Assembly plan
S0–S4 hard cuts, sentence-timed captions unobstructed, no music, finish −14 LUFS; export 1080p H.264 to exports/demo-final.mp4. Follow kit demo-stack.md after actual production approval. Existing committed video metadata is historical evidence only and is not this proposed recording.

## 6 — QC record
| check | scene(s) | pass/fail | note |
|---|---|---|---|
| money shot visible | S2 | pending | New take not recorded |
| text legible at 1080p | all | pending | New take not recorded |
| captions present + synced | all | pending | New take not recorded |
| no capture yellow border | all | N/A | no native capture |
| no secret / no address that shouldn't be on screen | all | pending | independent visual review required |
| per-scene duration within budget | all | pending | no measured audio |
| total duration within ±10% | all | pending | no current render |
| audio present, loudness sane | all | pending | no current render |
| pointer visible at every click | S2 | pending | protected browser take required |
| title and captions clear of the product | all | pending | no current render |
| narration matches the recorded result | all | pending | no current render |
| page errors reviewed | all | pending | no current take |

## 7 — Publish block
| field | value |
|---|---|
| Upload target + account | none authorized; no account sign-in |
| Title | Ledger Window — public Testnet checker |
| Description | Demonstrate exact documented read-only check. Music attribution: none. Label replay and source limits. |
| Tags | Stellar, Testnet, developer tooling |
| Disclosures | documented sample data; no synthetic voice selected; no sped-up footage planned |
| Visibility | unlisted only if subsequently authorized; existing public repo media unchanged |
| URL | TBD |
| Verified logged-out | pending |
| Resolves | submission-draft demo video URL |

## 8 — Status ledger
| date | event | by |
|---|---|---|
| 2026-12-23 | scripted | retrospective document recovery; no original script or approval claimed |
