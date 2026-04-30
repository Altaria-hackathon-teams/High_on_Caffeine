"""debug_certify.py — diagnose why certification reverts."""
import sys, json
sys.path.insert(0, '.')
from dotenv import load_dotenv
load_dotenv('../.env', override=True)

from web3 import Web3
from web3.middleware import ExtraDataToPOAMiddleware
import os
from pathlib import Path

# Setup
rpc_url     = os.getenv('SEPOLIA_RPC_URL')
private_key = os.getenv('PRIVATE_KEY')
contract_addr = Path('../deployed_address.txt').read_text().strip()
abi = json.load(open('contract_abi.json'))

w3 = Web3(Web3.HTTPProvider(rpc_url))
w3.middleware_onion.inject(ExtraDataToPOAMiddleware, layer=0)
contract = w3.eth.contract(address=Web3.to_checksum_address(contract_addr), abi=abi)

account = w3.eth.account.from_key(private_key)
print(f"Wallet address : {account.address}")

# 1. Check wallet ETH balance
bal_wei = w3.eth.get_balance(account.address)
bal_eth = w3.from_wei(bal_wei, 'ether')
print(f"Wallet balance : {bal_eth:.6f} ETH (Sepolia)")
if bal_eth < 0.001:
    print("  *** WARNING: Balance is too low to pay gas! ***")
    print("  Get free Sepolia ETH at: https://sepoliafaucet.com")
    print("  Or: https://faucet.quicknode.com/ethereum/sepolia")

# 2. Check if certificate already exists for the secure escrow
code = open('../test_contracts/safe_vault.sol', encoding='utf-8').read()
contract_hash = w3.keccak(text=code)
print(f"\nContract hash  : 0x{contract_hash.hex()}")
already_exists = contract.functions.hasCertificate(contract_hash).call()
print(f"Already issued : {already_exists}")

if already_exists:
    cert = contract.functions.getCertificate(contract_hash).call()
    print(f"  -> Issued at  : {cert[1]} (unix)")
    print(f"  -> Risk score : {cert[3]}")
    print(f"  -> Auditor    : {cert[4]}")

# 3. Try to estimate gas for issueCertificate
print("\nGas estimation:")
try:
    findings = '{"risk_score":2,"total":2,"high":0,"critical":0}'
    gas_est = contract.functions.issueCertificate(
        contract_hash, findings, 2
    ).estimate_gas({'from': account.address})
    print(f"  Estimated gas : {gas_est:,}")
    gas_price = w3.eth.gas_price
    cost_eth = w3.from_wei(gas_est * gas_price, 'ether')
    print(f"  Gas price     : {w3.from_wei(gas_price, 'gwei'):.2f} gwei")
    print(f"  Estimated cost: {cost_eth:.6f} ETH")
    if bal_eth >= cost_eth:
        print("  Balance is sufficient to certify")
    else:
        print(f"  *** INSUFFICIENT BALANCE: need {cost_eth:.6f} ETH, have {bal_eth:.6f} ETH ***")
except Exception as e:
    print(f"  estimate_gas FAILED: {e}")
    if 'already issued' in str(e).lower():
        print("  -> Certificate already exists on-chain")
    elif 'revert' in str(e).lower():
        print("  -> Transaction will revert (check error above)")
