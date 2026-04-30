"""scan_safe.py — test what Slither finds in the safe vault contract."""
import sys
sys.path.insert(0, '.')
from dotenv import load_dotenv
load_dotenv('../.env', override=True)

from static_analysis import run_static_analysis
from scanner import scan_contract

code = open('../test_contracts/safe_vault.sol', encoding='utf-8').read()

print("=== SLITHER RAW FINDINGS ===")
result = run_static_analysis(code)
print(f"Total findings: {len(result['findings'])}")
for f in result['findings']:
    cat = f['category']
    name = f['name']
    print(f"  [{cat:8s}] {name}")

print()
bad = [f for f in result['findings'] if f['category'] in ('HIGH', 'CRITICAL')]
print(f"Blocking (HIGH/CRITICAL): {len(bad)}")

print()
print("=== FULL SCANNER RESULT ===")
out = scan_contract(code)
gate = out['decision_gate']
print(f"risk_score        : {out['overall_risk_score']}")
print(f"is_safe_to_deploy : {out['is_safe_to_deploy']}")
print(f"can_certify       : {gate['can_certify']}")
print(f"gate_reason       : {gate['gate_reason']}")
print(f"executive_summary : {out['executive_summary']}")
