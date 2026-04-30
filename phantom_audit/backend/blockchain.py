"""
blockchain.py — Web3 interface for issuing and querying AuditCertificate on Sepolia.

Environment variables (loaded from ../.env):
    SEPOLIA_RPC_URL   — Alchemy / Infura Sepolia HTTPS endpoint
    PRIVATE_KEY       — Deployer's private key (with leading 0x)

Runtime files (generated after Hardhat deployment):
    ../deployed_address.txt   — contract address on Sepolia
    ./contract_abi.json       — ABI extracted from Hardhat artifacts
"""

from __future__ import annotations

import json
import os
import time
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

# ── Load .env ─────────────────────────────────────────────────────────────────
_BASE = Path(__file__).resolve().parent  # backend/
_ROOT = _BASE.parent                     # project root

load_dotenv(dotenv_path=_ROOT / ".env")

# ── Lazy Web3 imports (avoid hard crash if web3 not installed yet) ────────────
try:
    from web3 import Web3
    from web3.middleware import ExtraDataToPOAMiddleware
    _WEB3_AVAILABLE = True
except ImportError:
    _WEB3_AVAILABLE = False

# ── Module-level singletons ───────────────────────────────────────────────────
_w3: Any = None
_contract: Any = None
_blockchain_enabled: bool = False


def _load_blockchain() -> tuple[Any, Any, bool]:
    """
    Attempt to initialise the Web3 instance and contract.
    Returns (w3, contract, enabled).
    """
    if not _WEB3_AVAILABLE:
        return None, None, False

    rpc_url = os.getenv("SEPOLIA_RPC_URL", "")
    private_key = os.getenv("PRIVATE_KEY", "")

    if not rpc_url or not private_key:
        return None, None, False

    # Load deployed address
    addr_file = _ROOT / "deployed_address.txt"
    if not addr_file.exists():
        return None, None, False

    contract_address = addr_file.read_text().strip()
    if not contract_address:
        return None, None, False

    # Load ABI
    abi_file = _BASE / "contract_abi.json"
    if not abi_file.exists():
        return None, None, False

    with open(abi_file) as f:
        abi = json.load(f)

    # Connect
    w3 = Web3(Web3.HTTPProvider(rpc_url))
    # Inject POA middleware for networks that use it (Sepolia sometimes needs it)
    w3.middleware_onion.inject(ExtraDataToPOAMiddleware, layer=0)

    if not w3.is_connected():
        return None, None, False

    contract = w3.eth.contract(
        address=Web3.to_checksum_address(contract_address),
        abi=abi,
    )
    return w3, contract, True


# Initialise once at import time
_w3, _contract, _blockchain_enabled = _load_blockchain()


# ── Helpers ───────────────────────────────────────────────────────────────────

def is_connected() -> bool:
    return _blockchain_enabled and _w3 is not None and _w3.is_connected()


def _build_findings_summary(scan_results: dict) -> str:
    """
    Build a compact JSON string (≤ 1 000 chars) for on-chain storage.
    """
    vulns = scan_results.get("vulnerabilities", [])

    counts: dict[str, int] = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0, "INFO": 0}
    for v in vulns:
        cat = v.get("category", "INFO").upper()
        counts[cat] = counts.get(cat, 0) + 1

    top3 = [v.get("name", "") for v in vulns[:3]]

    summary = {
        "risk_score": scan_results.get("overall_risk_score", 0),
        "total": len(vulns),
        "critical": counts["CRITICAL"],
        "high": counts["HIGH"],
        "medium": counts["MEDIUM"],
        "low": counts["LOW"],
        "executive_summary": scan_results.get("executive_summary", "")[:300],
        "top_findings": top3,
    }

    raw = json.dumps(summary, separators=(",", ":"))
    # Truncate to 1 000 chars to control gas costs
    return raw[:1000]


# ── Public API ─────────────────────────────────────────────────────────────────

def issue_certificate(contract_code: str, scan_results: dict) -> dict:
    """
    Write an audit certificate to the Sepolia blockchain.

    Returns a dict with keys:
        success, tx_hash, contract_hash, sepolia_url, risk_score, timestamp
    On failure returns {"success": False, "error": "..."}
    """
    if not _WEB3_AVAILABLE:
        return {"success": False, "error": "web3 package not installed"}

    if not _blockchain_enabled or _w3 is None or _contract is None:
        # Provide specific diagnostic
        rpc = os.getenv("SEPOLIA_RPC_URL", "")
        pk = os.getenv("PRIVATE_KEY", "")
        if not rpc or not pk:
            return {
                "success": False,
                "error": "Blockchain not configured. Set SEPOLIA_RPC_URL and PRIVATE_KEY in .env",
            }
        if not (_ROOT / "deployed_address.txt").exists():
            return {
                "success": False,
                "error": "deployed_address.txt not found. Run: cd contracts && npx hardhat run ../scripts/deploy.js --network sepolia",
            }
        if not (_BASE / "contract_abi.json").exists():
            return {
                "success": False,
                "error": "contract_abi.json not found. Run Hardhat compile then copy the ABI.",
            }
        return {"success": False, "error": "Blockchain connection failed"}

    try:
        # 1. Generate contract hash
        contract_hash: bytes = _w3.keccak(text=contract_code)
        contract_hash_hex = "0x" + contract_hash.hex()

        # 2. Check for existing certificate
        already_exists = _contract.functions.hasCertificate(contract_hash).call()
        if already_exists:
            cert = _contract.functions.getCertificate(contract_hash).call()
            return {
                "success": True,
                "already_exists": True,
                "contract_hash": contract_hash_hex,
                "tx_hash": contract_hash_hex,  # use hash as identifier
                "sepolia_url": f"https://sepolia.etherscan.io/address/0xC5A467E57C4F3519Ab5aF8ef480E296CC46a3F80",
                "risk_score": cert[3],   # riskScore field
                "timestamp": cert[1],    # timestamp field
                "note": "Certificate already exists on-chain for this contract code.",
            }

        # 3. Build findings summary
        findings_summary = _build_findings_summary(scan_results)
        risk_score = int(scan_results.get("overall_risk_score", 0))
        risk_score = max(0, min(255, risk_score))  # clamp to uint8

        # 4. Build and send transaction
        private_key: str = os.getenv("PRIVATE_KEY", "")
        account = _w3.eth.account.from_key(private_key)

        nonce = _w3.eth.get_transaction_count(account.address)
        gas_price = _w3.eth.gas_price

        txn = _contract.functions.issueCertificate(
            contract_hash,
            findings_summary,
            risk_score,
        ).build_transaction(
            {
                "from": account.address,
                "nonce": nonce,
                "gas": 400_000,        # 316k used in practice; 400k gives headroom
                "gasPrice": gas_price,
            }
        )

        signed = _w3.eth.account.sign_transaction(txn, private_key=private_key)
        tx_hash_bytes = _w3.eth.send_raw_transaction(signed.raw_transaction)
        tx_hash_hex = "0x" + tx_hash_bytes.hex()

        # 5. Wait for receipt (up to 120 s)
        receipt = _w3.eth.wait_for_transaction_receipt(tx_hash_bytes, timeout=120)

        if receipt.status != 1:
            return {
                "success": False,
                "error": "Transaction reverted on-chain",
                "tx_hash": tx_hash_hex,
            }

        return {
            "success": True,
            "already_exists": False,
            "tx_hash": tx_hash_hex,
            "contract_hash": contract_hash_hex,
            "sepolia_url": f"https://sepolia.etherscan.io/tx/{tx_hash_hex}",
            "risk_score": risk_score,
            "timestamp": int(time.time()),
        }

    except Exception as exc:
        return {"success": False, "error": "Transaction failed", "details": str(exc)}


def get_certificate(contract_hash_hex: str) -> dict:
    """
    Look up an existing on-chain certificate by its 0x-prefixed hex hash.

    Returns a dict with all certificate fields, or {"error": "..."}.
    """
    if not is_connected():
        return {"error": "Blockchain not connected"}

    try:
        if not contract_hash_hex.startswith("0x"):
            contract_hash_hex = "0x" + contract_hash_hex

        contract_hash_bytes = bytes.fromhex(contract_hash_hex[2:])
        hash_bytes32 = contract_hash_bytes.ljust(32, b"\x00")[:32]

        exists = _contract.functions.hasCertificate(hash_bytes32).call()
        if not exists:
            return {"error": "No certificate found for this hash"}

        cert = _contract.functions.getCertificate(hash_bytes32).call()
        # cert tuple: (contractHash, timestamp, findingsSummary, riskScore, auditor, exists)
        return {
            "contract_hash": "0x" + cert[0].hex(),
            "timestamp": cert[1],
            "findings_summary": cert[2],
            "risk_score": cert[3],
            "auditor": cert[4],
            "exists": cert[5],
        }

    except Exception as exc:
        return {"error": "Failed to retrieve certificate", "details": str(exc)}


# ── Standalone test ───────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("Blockchain connected:", is_connected())
    print("RPC URL set:", bool(os.getenv("SEPOLIA_RPC_URL")))
    print("Private key set:", bool(os.getenv("PRIVATE_KEY")))
    print("deployed_address.txt exists:", (_ROOT / "deployed_address.txt").exists())
    print("contract_abi.json exists:", (_BASE / "contract_abi.json").exists())
