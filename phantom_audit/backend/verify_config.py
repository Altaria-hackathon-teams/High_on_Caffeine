"""verify_config.py — quick config and connectivity check."""
from dotenv import load_dotenv
load_dotenv('../.env', override=True)
from web3 import Web3
import os

rpc = os.getenv('SEPOLIA_RPC_URL', '')
pk  = os.getenv('PRIVATE_KEY', '')

print("=== .env values ===")
print(f"SEPOLIA_RPC_URL : {rpc[:45]}...")
print(f"PRIVATE_KEY     : {pk[:10]}... (length={len(pk)})")

print()
print("=== Connectivity ===")
w3 = Web3(Web3.HTTPProvider(rpc))
print(f"Connected   : {w3.is_connected()}")
print(f"Chain ID    : {w3.eth.chain_id}  (expected: 11155111 for Sepolia)")

acct = w3.eth.account.from_key(pk)
print(f"Wallet addr : {acct.address}")

bal = w3.eth.get_balance(acct.address)
print(f"Balance     : {float(w3.from_wei(bal, 'ether')):.6f} ETH")

gp = w3.eth.gas_price
print(f"Gas price   : {gp} wei")

print()
if w3.is_connected() and w3.eth.chain_id == 11155111:
    print("ALL GOOD: RPC URL and Private Key are correct!")
else:
    print("ERROR: Something is wrong with your config.")
