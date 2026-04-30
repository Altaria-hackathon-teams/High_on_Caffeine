# web3/web3_connector.py

import os
import json
import sys

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from web3 import Web3
from dotenv import load_dotenv

load_dotenv()

# ══════════════════════════════════════════════════════
# CONNECTION SETUP
# points to local Hardhat node
# change this URL when moving to Sepolia testnet
# ══════════════════════════════════════════════════════

HARDHAT_URL = "http://127.0.0.1:8545"
w3 = Web3(Web3.HTTPProvider(HARDHAT_URL))

# ══════════════════════════════════════════════════════
# WALLET SETUP
# default Hardhat test wallet — has 10000 fake ETH
# replace private key with your teammate's deployed wallet
# ══════════════════════════════════════════════════════

WALLET_ADDRESS = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
PRIVATE_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"

# ══════════════════════════════════════════════════════
# TIME-LOCK CONTRACT
# replace TIMELOCK_ADDRESS with your teammate's
# deployed contract address when they give it to you
# replace TIMELOCK_ABI with the ABI from their
# compiled contract artifacts
# ══════════════════════════════════════════════════════

TIMELOCK_ADDRESS = None  # TODO: teammate fills this in

TIMELOCK_ABI = []  # TODO: teammate fills this in


def is_connected() -> bool:
    """Check if connected to blockchain node."""
    try:
        return w3.is_connected()
    except:
        return False


def get_balance(address: str = None) -> float:
    """Returns ETH balance of wallet in ETH."""
    if not is_connected():
        return 0.0
    addr = address or WALLET_ADDRESS
    balance_wei = w3.eth.get_balance(addr)
    return float(w3.from_wei(balance_wei, 'ether'))


def send_approved_transaction(action: dict) -> dict:
    """
    Called when all three middleware layers pass.
    Sends the transaction to the blockchain.
    For demo purposes on Hardhat this sends a simple
    ETH transfer to simulate the approved action.
    """
    if not is_connected():
        return {
            "success": False,
            "error": "Not connected to blockchain node",
            "tx_hash": None
        }

    try:
        # build transaction
        transaction = {
            'from': WALLET_ADDRESS,
            'to': action.get("contract", WALLET_ADDRESS),
            'value': w3.to_wei(action.get("value_eth", 0), 'ether'),
            'gas': 21000,
            'gasPrice': w3.eth.gas_price,
            'nonce': w3.eth.get_transaction_count(WALLET_ADDRESS),
        }

        # sign and send
        signed = w3.eth.account.sign_transaction(
            transaction,
            private_key=PRIVATE_KEY
        )
        tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash)

        return {
            "success": True,
            "tx_hash": tx_hash.hex(),
            "block_number": receipt.blockNumber,
            "gas_used": receipt.gasUsed
        }

    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "tx_hash": None
        }


def send_to_timelock(result: dict) -> dict:
    """
    Called when any middleware layer flags a transaction.
    Sends the flagged transaction details to the
    Solidity time-lock contract on-chain.

    This function is ready but needs two things from teammate:
    1. TIMELOCK_ADDRESS — the deployed contract address
    2. TIMELOCK_ABI — the contract's ABI JSON

    Until then it logs the flagged action locally.
    """
    if not TIMELOCK_ADDRESS or not TIMELOCK_ABI:
        # teammate hasn't deployed yet — log locally
        print(f"[Web3Connector] Time-lock contract not yet deployed.")
        print(f"[Web3Connector] Flagged action stored locally: {result.get('action', {}).get('function')}")
        return {
            "success": False,
            "reason": "Time-lock contract address not set yet",
            "stored_locally": True
        }

    if not is_connected():
        return {
            "success": False,
            "error": "Not connected to blockchain node"
        }

    try:
        # connect to deployed time-lock contract
        timelock_contract = w3.eth.contract(
            address=TIMELOCK_ADDRESS,
            abi=TIMELOCK_ABI
        )

        # encode the flagged action details as string
        action_details = json.dumps({
            "function": result.get("action", {}).get("function"),
            "contract": result.get("action", {}).get("contract"),
            "value_eth": result.get("action", {}).get("value_eth"),
            "flagged_by": result.get("flagged_by"),
            "reason": result.get("reason")
        })

        # call the submitTransaction function on the time-lock contract
        tx = timelock_contract.functions.submitTransaction(
            action_details
        ).build_transaction({
            'from': WALLET_ADDRESS,
            'gas': 200000,
            'gasPrice': w3.eth.gas_price,
            'nonce': w3.eth.get_transaction_count(WALLET_ADDRESS)
        })

        signed = w3.eth.account.sign_transaction(tx, private_key=PRIVATE_KEY)
        tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash)

        return {
            "success": True,
            "tx_hash": tx_hash.hex(),
            "block_number": receipt.blockNumber,
            "message": "Flagged transaction stored in time-lock contract on-chain"
        }

    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }


def approve_jailed_transaction(transaction_index: int) -> dict:
    """
    Called when human clicks Approve on the dashboard.
    Tells the time-lock contract to execute the held transaction.
    Needs TIMELOCK_ADDRESS and TIMELOCK_ABI from teammate.
    """
    if not TIMELOCK_ADDRESS or not TIMELOCK_ABI:
        return {"success": False, "reason": "Time-lock contract not deployed yet"}

    try:
        timelock_contract = w3.eth.contract(
            address=TIMELOCK_ADDRESS,
            abi=TIMELOCK_ABI
        )

        tx = timelock_contract.functions.approveTransaction(
            transaction_index
        ).build_transaction({
            'from': WALLET_ADDRESS,
            'gas': 200000,
            'gasPrice': w3.eth.gas_price,
            'nonce': w3.eth.get_transaction_count(WALLET_ADDRESS)
        })

        signed = w3.eth.account.sign_transaction(tx, private_key=PRIVATE_KEY)
        tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash)

        return {
            "success": True,
            "tx_hash": tx_hash.hex(),
            "message": f"Transaction {transaction_index} approved and executed on-chain"
        }

    except Exception as e:
        return {"success": False, "error": str(e)}


def reject_jailed_transaction(transaction_index: int) -> dict:
    """
    Called when human clicks Reject on the dashboard.
    Tells the time-lock contract to cancel the held transaction.
    """
    if not TIMELOCK_ADDRESS or not TIMELOCK_ABI:
        return {"success": False, "reason": "Time-lock contract not deployed yet"}

    try:
        timelock_contract = w3.eth.contract(
            address=TIMELOCK_ADDRESS,
            abi=TIMELOCK_ABI
        )

        tx = timelock_contract.functions.rejectTransaction(
            transaction_index
        ).build_transaction({
            'from': WALLET_ADDRESS,
            'gas': 200000,
            'gasPrice': w3.eth.gas_price,
            'nonce': w3.eth.get_transaction_count(WALLET_ADDRESS)
        })

        signed = w3.eth.account.sign_transaction(tx, private_key=PRIVATE_KEY)
        tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash)

        return {
            "success": True,
            "tx_hash": tx_hash.hex(),
            "message": f"Transaction {transaction_index} rejected on-chain"
        }

    except Exception as e:
        return {"success": False, "error": str(e)}


def get_connection_status() -> dict:
    """Returns blockchain connection status for dashboard display."""
    connected = is_connected()
    return {
        "connected": connected,
        "network": "Hardhat Local" if connected else "Disconnected",
        "node_url": HARDHAT_URL,
        "wallet_address": WALLET_ADDRESS,
        "balance_eth": get_balance() if connected else 0,
        "timelock_ready": bool(TIMELOCK_ADDRESS and TIMELOCK_ABI)
    }