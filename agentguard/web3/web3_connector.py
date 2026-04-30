# web3/web3_connector.py — Sepolia connector with dynamic action-based values

import os
import json
import sys
from pathlib import Path

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from web3 import Web3
from dotenv import load_dotenv

_here = Path(__file__).parent.parent
load_dotenv(_here / ".env")
_phantom_env = _here.parent / "phantom_audit" / ".env"
if _phantom_env.exists():
    load_dotenv(_phantom_env, override=False)

# ── Sepolia connection ─────────────────────────────────────────────────────────
SEPOLIA_RPC_URL = os.getenv("SEPOLIA_RPC_URL", "")
w3 = Web3(Web3.HTTPProvider(SEPOLIA_RPC_URL)) if SEPOLIA_RPC_URL else None

# ── Hardcoded production wallets (hackathon constants) ─────────────────────────
WALLET_ADDRESS   = "0x1ffa77807BB44e59AbF8F327F6Ff9CA6511124A0"   # Sender (agent wallet)
RECEIVER_ADDRESS = "0xc1A52Ab015D5d25eE566DF86a4FC99e840357304"   # Default trusted receiver
PRIVATE_KEY      = os.getenv("PRIVATE_KEY", "")

# ── AuditCertificate contract (Sepolia) ───────────────────────────────────────
AUDIT_CONTRACT_ADDRESS = "0xC5A467E57C4F3519Ab5aF8ef480E296CC46a3F80"

def _load_abi() -> list:
    abi_paths = [
        _here.parent / "phantom_audit" / "backend" / "contract_abi.json",
        _here / "contract_abi.json",
    ]
    for p in abi_paths:
        if p.exists():
            with open(p, "r", encoding="utf-8") as f:
                return json.load(f)
    return []

AUDIT_CONTRACT_ABI = _load_abi()


def is_connected() -> bool:
    try:
        return w3 is not None and w3.is_connected()
    except Exception:
        return False


def get_balance(address: str = None) -> float:
    if not is_connected():
        return 0.0
    try:
        addr = Web3.to_checksum_address(address or WALLET_ADDRESS)
        return float(w3.from_wei(w3.eth.get_balance(addr), "ether"))
    except Exception:
        return 0.0


def send_approved_transaction(action: dict) -> dict:
    """
    Called when human clicks Approve on a SAFE (PENDING_APPROVAL) transaction.
    Sends a REAL ETH transfer on Sepolia using values from the stored action dict.
    value_eth and recipient are taken DYNAMICALLY from the action — not hardcoded.
    """
    if not is_connected():
        return {"success": False, "error": "Not connected to Sepolia", "tx_hash": None}
    if not PRIVATE_KEY:
        return {"success": False, "error": "PRIVATE_KEY not set in .env", "tx_hash": None}

    # Dynamic values from stored action — the exact amount the agent requested
    value_eth = float(action.get("value_eth", 0))
    recipient = action.get("recipient", RECEIVER_ADDRESS) or RECEIVER_ADDRESS

    if value_eth <= 0:
        return {"success": False, "error": "Transaction value must be > 0", "tx_hash": None}

    try:
        sender   = Web3.to_checksum_address(WALLET_ADDRESS)
        receiver = Web3.to_checksum_address(recipient)

        transaction = {
            "from":     sender,
            "to":       receiver,
            "value":    w3.to_wei(value_eth, "ether"),
            "gas":      21000,
            "gasPrice": w3.eth.gas_price,
            "nonce":    w3.eth.get_transaction_count(sender),
            "chainId":  11155111,
        }

        signed  = w3.eth.account.sign_transaction(transaction, private_key=PRIVATE_KEY)
        tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

        return {
            "success":      True,
            "tx_hash":      tx_hash.hex(),
            "sepolia_url":  f"https://sepolia.etherscan.io/tx/{tx_hash.hex()}",
            "block_number": receipt.blockNumber,
            "gas_used":     receipt.gasUsed,
            "value_eth":    value_eth,
            "recipient":    recipient,
        }

    except Exception as e:
        return {"success": False, "error": str(e), "tx_hash": None}


def approve_jailed_transaction(transaction_index: int, flagged_tx: dict = None) -> dict:
    """
    Called when human approves a FLAGGED transaction.
    Issues issueCertificate() on the AuditCertificate contract as on-chain proof.
    NO ETH is transferred — just a certificate is issued.
    """
    if not is_connected():
        return {"success": False, "error": "Not connected to Sepolia"}
    if not PRIVATE_KEY:
        return {"success": False, "error": "PRIVATE_KEY not set in .env"}
    if not AUDIT_CONTRACT_ABI:
        return {"success": False, "error": "AuditCertificate ABI not loaded"}

    try:
        sender = Web3.to_checksum_address(WALLET_ADDRESS)
        contract = w3.eth.contract(
            address=Web3.to_checksum_address(AUDIT_CONTRACT_ADDRESS),
            abi=AUDIT_CONTRACT_ABI,
        )

        action_summary = json.dumps({
            "index":      transaction_index,
            "function":   (flagged_tx or {}).get("action", {}).get("function", "unknown"),
            "flagged_by": (flagged_tx or {}).get("flagged_by", "unknown"),
            "decision":   "approve",
        }, sort_keys=True)

        import hashlib
        contract_hash_bytes = hashlib.sha3_256(action_summary.encode()).digest()

        findings_summary = (
            f"OPERATOR APPROVED flagged tx #{transaction_index}. "
            f"Action: {(flagged_tx or {}).get('action', {}).get('function', 'unknown')}. "
            f"Flagged by: {(flagged_tx or {}).get('flagged_by', 'unknown')}."
        )[:1000]

        # Estimate gas dynamically to avoid revert from insufficient gas
        fn = contract.functions.issueCertificate(contract_hash_bytes, findings_summary, 50)
        try:
            estimated_gas = fn.estimate_gas({"from": sender})
            gas_limit = int(estimated_gas * 1.3)  # 30% headroom
        except Exception:
            gas_limit = 300_000  # safe fallback

        tx = fn.build_transaction({
            "from":     sender,
            "gas":      gas_limit,
            "gasPrice": w3.eth.gas_price,
            "nonce":    w3.eth.get_transaction_count(sender),
            "chainId":  11155111,
        })

        signed  = w3.eth.account.sign_transaction(tx, private_key=PRIVATE_KEY)
        tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

        if receipt.status != 1:
            return {
                "success": False,
                "error": "Transaction reverted on-chain (certificate may already exist)",
                "tx_hash": tx_hash.hex(),
                "sepolia_url": f"https://sepolia.etherscan.io/tx/{tx_hash.hex()}",
            }

        return {
            "success":     True,
            "tx_hash":     tx_hash.hex(),
            "sepolia_url": f"https://sepolia.etherscan.io/tx/{tx_hash.hex()}",
            "message":     f"Approval recorded on-chain for tx #{transaction_index}",
        }

    except Exception as e:
        return {"success": False, "error": str(e)}


def reject_jailed_transaction(transaction_index: int) -> dict:
    """Reject — local log only, no gas cost."""
    print(f"[Web3Connector] Transaction {transaction_index} REJECTED by operator (local log only)")
    return {
        "success": True,
        "tx_hash": None,
        "message": f"Transaction {transaction_index} rejected — no on-chain action taken.",
    }


def get_connection_status() -> dict:
    connected = is_connected()
    return {
        "connected":        connected,
        "network":          "Sepolia Testnet" if connected else "Disconnected",
        "wallet_address":   WALLET_ADDRESS,
        "receiver_address": RECEIVER_ADDRESS,
        "balance_eth":      get_balance() if connected else 0,
        "contract_address": AUDIT_CONTRACT_ADDRESS,
    }