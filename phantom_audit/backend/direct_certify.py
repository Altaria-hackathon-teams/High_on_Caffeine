"""direct_certify.py — issues a certificate directly to verify the flow works."""
import sys, json
sys.path.insert(0, '.')
from dotenv import load_dotenv
load_dotenv('../.env', override=True)

from blockchain import issue_certificate

# Use the exact same contract code as in the browser
code = open('../test_contracts/safe_vault.sol', encoding='utf-8').read()

scan_results = {
    "overall_risk_score": 2,
    "is_safe_to_deploy": True,
    "executive_summary": "Static analysis via Slither found 2 issue(s): 1 LOW. No critical issues found.",
    "vulnerabilities": [
        {"category": "INFO", "name": "Solc Version", "tool": "Slither"},
        {"category": "LOW",  "name": "Missing Zero Check", "tool": "Slither"},
    ],
}

print("Issuing certificate to Sepolia...")
print("(This may take 30-60 seconds for block confirmation)")
print()

result = issue_certificate(code, scan_results)

print("Result:")
for k, v in result.items():
    print(f"  {k:20s}: {v}")

if result.get("success"):
    print()
    print("SUCCESS! Certificate issued.")
    if result.get("sepolia_url"):
        print(f"View on Etherscan: {result['sepolia_url']}")
    if result.get("already_exists"):
        print("(Certificate was already on-chain from a previous run)")
else:
    print()
    print("FAILED:", result.get("error"))
    if result.get("details"):
        print("Details:", result.get("details"))
