# Ledger Window: README schema verification plan

> **DO NOT DISPATCH AS A BUILD.** Retrospective verification-only task; the earlier plan was not re-executed. Current review/approval remains pending. Neither a gate pass nor this manifest supplies historical approval.

**Goal:** Check the restored README against the nearest R3-cli-tool v1 + event-overlay.
**Architecture:** Existing prose is preserved and reorganized under the kit headings; no product changes.
**Tech Stack:** Python 3.12 for this check.
**Source spec:** docs/superpowers/specs/2026-12-23-ledger-window-design.md

### Task 4: Verify judge-facing README schema

**Files:**
- Test: `README.md`

**Depends on:** Task 3
**Effort:** medium
**Model tier:** standard
**Provides:** `README heading conformance`
**Requires:** `Existing Pages GET reachable and media metadata parseable`

Verified upstream interface/result contract: `Existing Pages GET reachable and media metadata parseable` (must be independently established first).

- [ ] **Step 1: Review actual README content**
      Required stamp: `<!-- readme-schema: R3-cli-tool v1 + event-overlay -->`. Resolved headings: # Ledger Window, ## Demo, ## What it does, ## Quickstart, ## Built at Stellar Hacks: Full Orbit, ## Install, ## Usage, ## Commands / API reference, ## How it works, ## How to run, ## Roadmap, ## License. The event overlay is How to run. Existing video and live links remain; no new media or contract URL.
- [ ] **Step 2: Verify the locked schema**
      Run: `python3 -c 'from pathlib import Path; import re; t=Path("README.md").read_text(); assert t.splitlines()[0]=="<!-- readme-schema: R3-cli-tool v1 + event-overlay -->"; assert re.findall(r"^#{1,2} .*$","\n".join(t.split(chr(96)*3)[::2]),re.M)==["# Ledger Window", "## Demo", "## What it does", "## Quickstart", "## Built at Stellar Hacks: Full Orbit", "## Install", "## Usage", "## Commands / API reference", "## How it works", "## How to run", "## Roadmap", "## License"]; print("PASS")'`
      Expected: PASS
- [ ] **Step 3: Commit (kernel-performed — no agent runs this)**
      Verification-only: no new source edit; preserve historical content.
      Message: `test: verify restored README schema`
