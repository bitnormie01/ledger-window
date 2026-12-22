"""Check a proof bundle against SDF's Testnet history archive, without Horizon or this project's code.

    python scripts/verify-archive.py sample/proof.json

Python 3.9+, standard library only. Exit code 0 means every check passed.
"""
import base64
import gzip
import hashlib
import json
import struct
import sys
import urllib.request
from pathlib import Path

ARCHIVE = "https://history.stellar.org/prd/core-testnet/core_testnet_001"


def records(category, sequence, cache={}):
    """XDR records of the 64-ledger checkpoint file that covers `sequence`."""
    checkpoint = f"{sequence // 64 * 64 + 63:08x}"
    url = f"{ARCHIVE}/{category}/{checkpoint[0:2]}/{checkpoint[2:4]}/{checkpoint[4:6]}/{category}-{checkpoint}.xdr.gz"
    if url not in cache:
        # The archive's CDN refuses Python's default user agent.
        request = urllib.request.Request(url, headers={"user-agent": "ledger-window-verify"})
        raw = gzip.decompress(urllib.request.urlopen(request, timeout=60).read())
        found, at = [], 0
        while at < len(raw):
            size = struct.unpack(">I", raw[at:at + 4])[0] & 0x7FFFFFFF
            found.append(raw[at + 4:at + 4 + size])
            at += 4 + size
        cache[url] = found
    return cache[url]


def main(path):
    proof = json.loads(Path(path).read_text(encoding="utf-8"))
    ok, headers = True, {}
    for sequence, header_xdr in sorted((int(k), v) for k, v in proof["headers"].items()):
        header = base64.b64decode(header_xdr)
        headers[sequence] = header
        # Each archive record starts with the ledger ID, followed by the header itself.
        prefix = hashlib.sha256(header).digest() + header
        if not any(r.startswith(prefix) for r in records("ledger", sequence)):
            ok = False
            print(f"ledger {sequence}: header DOES NOT MATCH the archive")
    print(f"{len(headers)} ledger headers compared with the archive: {'all match' if ok else 'MISMATCH'}")

    for tx_hex in proof["transactions"]:
        tx_hash, holders = bytes.fromhex(tx_hex), []
        for sequence, header in headers.items():
            # A results record is: ledger number, the result set, then an empty extension.
            for record in records("results", sequence):
                if struct.unpack(">I", record[:4])[0] == sequence:
                    result_set = record[4:-4]
                    if tx_hash in result_set and hashlib.sha256(result_set).digest() in header:
                        holders.append(sequence)
        ok = ok and len(holders) == 1
        print(f"transaction {tx_hex}: in the archived results of ledger(s) {holders or 'none'}")
    return 0 if ok and headers else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "sample/proof.json"))
