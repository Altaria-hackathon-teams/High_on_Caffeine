"""
audit_cache.py — SHA-256 idempotency cache for PhantomAudit.

When a .sol file is uploaded:
  1. Compute SHA-256 of the contract source code.
  2. Check audit_cache.json for existing entry.
  3. If found → return cached result immediately (no re-scan, no gas cost).
  4. If new   → run full scan + blockchain issuance, then store result here.

Cache file: phantom_audit/backend/audit_cache.json
"""

from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path
from typing import Optional

_CACHE_FILE = Path(__file__).parent / "audit_cache.json"


def _load() -> dict:
    if _CACHE_FILE.exists():
        try:
            return json.loads(_CACHE_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def _save(data: dict) -> None:
    _CACHE_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def compute_hash(contract_code: str) -> str:
    """Return SHA-256 hex digest of the contract source."""
    return hashlib.sha256(contract_code.encode("utf-8")).hexdigest()


def get_cached(contract_code: str) -> Optional[dict]:
    """
    Return cached audit result for this contract, or None if not cached.
    Result includes: tx_hash, sepolia_url, risk_score, timestamp, scan_results
    """
    h = compute_hash(contract_code)
    cache = _load()
    entry = cache.get(h)
    if entry:
        return {**entry, "cached": True, "cache_hash": h}
    return None


def store_result(contract_code: str, tx_hash: str, sepolia_url: str,
                 risk_score: int, scan_results: dict) -> None:
    """
    Persist audit result after a successful blockchain issuance.
    Future uploads of the same contract will return this instantly.
    """
    h = compute_hash(contract_code)
    cache = _load()
    cache[h] = {
        "tx_hash":     tx_hash,
        "sepolia_url": sepolia_url,
        "risk_score":  risk_score,
        "timestamp":   int(time.time()),
        "cached":      True,
    }
    _save(cache)


def clear_cache() -> None:
    """Dev utility — wipes the cache file."""
    if _CACHE_FILE.exists():
        _CACHE_FILE.unlink()
