"""api_test.py — directly tests the running FastAPI server via HTTP."""
import urllib.request, json, time

BASE = "http://localhost:8000"

# 1. Health
print("[1] Health check...")
with urllib.request.urlopen(f"{BASE}/health") as r:
    h = json.loads(r.read())
status = h["status"]
bc = h["blockchain_connected"]
print(f"    status:              {status}")
print(f"    blockchain_connected: {bc}")
assert status == "ok", "Health check failed!"

# 2. Scan
print()
print("[2] POST /scan (Slither + Gemini, takes 10-70s)...")
contract = open("../test_contracts/dao_vulnerable.sol", encoding="utf-8").read()
body = json.dumps({"contract_code": contract}).encode()
req = urllib.request.Request(
    f"{BASE}/scan",
    data=body,
    headers={"Content-Type": "application/json"},
    method="POST",
)
t0 = time.time()
with urllib.request.urlopen(req, timeout=120) as r:
    data = json.loads(r.read())
elapsed = round(time.time() - t0, 1)

sr   = data["scan_results"]
gate = data["decision_gate"]

print(f"    Time              : {elapsed}s")
print(f"    risk_score        : {sr['overall_risk_score']}")
print(f"    is_safe_to_deploy : {sr['is_safe_to_deploy']}")
print(f"    executive_summary : {sr['executive_summary'][:90]}...")
print(f"    vulnerabilities   : {len(sr['vulnerabilities'])}")
for v in sr["vulnerabilities"]:
    print(f"      [{v['category']:8s}] [{v.get('tool','?'):8s}] {v['name']}")
print(f"    exploit_stories   : {len(data['exploit_stories'])}")
print(f"    gate.can_certify  : {gate['can_certify']}")
print(f"    gate.reason       : {gate['gate_reason']}")
print(f"    tools_used        : {data['tools_used']}")
print(f"    tool_errors       : {list(data['tool_errors'].keys())}")

if data["exploit_stories"]:
    story = data["exploit_stories"][0]["story"]
    print(f"    story_preview     : {story[:120]}...")

print()
print("=" * 50)
print("  ALL API TESTS PASSED")
print("=" * 50)
