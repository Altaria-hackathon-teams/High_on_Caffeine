"""deep_debug.py — eth_call simulation + raw transaction debug for certification."""
import sys, json
sys.path.insert(0, '.')
from dotenv import load_dotenv
load_dotenv('../.env', override=True)

from web3 import Web3
from web3.middleware import ExtraDataToPOAMiddleware
import os
from pathlib import Path

# Setup fresh Web3 — no cached state
rpc_url       = os.getenv('SEPOLIA_RPC_URL')
private_key   = os.getenv('PRIVATE_KEY')
contract_addr = Path('../deployed_address.txt').read_text().strip()
abi           = json.load(open('contract_abi.json'))

print(f"Contract address : {contract_addr}")
print(f"RPC URL          : {rpc_url[:40]}...")
print(f"Private key set  : {'Yes (0x prefix: ' + str(private_key.startswith('0x')) + ')'}")

w3 = Web3(Web3.HTTPProvider(rpc_url))
w3.middleware_onion.inject(ExtraDataToPOAMiddleware, layer=0)
contract = w3.eth.contract(address=Web3.to_checksum_address(contract_addr), abi=abi)
account  = w3.eth.account.from_key(private_key)

print(f"Wallet address   : {account.address}")
print(f"Chain ID         : {w3.eth.chain_id}")
print(f"Block number     : {w3.eth.block_number}")

# Build the exact same inputs as issue_certificate()
code = open('../test_contracts/safe_vault.sol', encoding='utf-8').read()
contract_hash = w3.keccak(text=code)
print(f"\ncontract_hash    : 0x{contract_hash.hex()}")
print(f"hash type        : {type(contract_hash)}, len={len(contract_hash)}")

findings = json.dumps({
    "risk_score": 2, "total": 2, "critical": 0, "high": 0,
    "medium": 0, "low": 1,
    "executive_summary": "Static analysis via Slither found 2 issue(s): 1 LOW.",
    "top_findings": ["Solc Version", "Missing Zero Check"]
}, separators=(',', ':'))
risk_score = 2

print(f"findings length  : {len(findings)} chars")
print(f"risk_score       : {risk_score}")

# 1. Check hasCertificate
exists = contract.functions.hasCertificate(contract_hash).call()
print(f"\nhasCertificate   : {exists}")

# 2. Try eth_call simulation FIRST
print("\nSimulating issueCertificate via eth_call...")
try:
    result = contract.functions.issueCertificate(
        contract_hash, findings, risk_score
    ).call({'from': account.address})
    print("  eth_call SUCCESS — transaction should work!")
except Exception as e:
    print(f"  eth_call FAILED: {e}")
    print("  -> The Solidity code itself is rejecting this call")
    sys.exit(1)

# 3. Build and send the actual transaction
print("\nSending real transaction...")
nonce     = w3.eth.get_transaction_count(account.address)
gas_price = w3.eth.gas_price
print(f"  nonce      : {nonce}")
print(f"  gas_price  : {w3.from_wei(gas_price, 'gwei'):.4f} gwei")

txn = contract.functions.issueCertificate(
    contract_hash, findings, risk_score
).build_transaction({
    'from'     : account.address,
    'nonce'    : nonce,
    'gas'      : 350_000,
    'gasPrice' : gas_price,
})
print(f"  to         : {txn['to']}")
print(f"  data[:10]  : {txn['data'][:10]}")

signed   = w3.eth.account.sign_transaction(txn, private_key=private_key)
tx_bytes = w3.eth.send_raw_transaction(signed.raw_transaction)
tx_hex   = '0x' + tx_bytes.hex()
print(f"  tx_hash    : {tx_hex}")
print("  Waiting for receipt (up to 120s)...")

receipt = w3.eth.wait_for_transaction_receipt(tx_bytes, timeout=120)
print(f"  status     : {receipt.status} ({'SUCCESS' if receipt.status == 1 else 'REVERT'})")
print(f"  gasUsed    : {receipt.gasUsed:,}")
print(f"  blockNumber: {receipt.blockNumber}")

if receipt.status == 1:
    print(f"\n✅ CERTIFICATE ISSUED!")
    print(f"   Etherscan: https://sepolia.etherscan.io/tx/{tx_hex}")
else:
    print(f"\n❌ STILL REVERTING — gasUsed={receipt.gasUsed:,} / gasLimit=350,000")
    if receipt.gasUsed >= 349_000:
        print("   Likely OUT OF GAS — try increasing gas limit")
    else:
        print("   Solidity require() failed after eth_call passed (race condition?)")
