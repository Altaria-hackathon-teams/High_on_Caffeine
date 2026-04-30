"""
test_api_live.py — Live API test against running AgentGuard backend (port 8001).
Runs safe demo → attack demo → approve → reject with real HTTP calls.
"""
import json, sys, time
try:
    import requests
except ImportError:
    print("pip install requests first"); sys.exit(1)

BASE = "http://localhost:8001"
GREEN, RED, YELLOW, RESET, BOLD = "\033[92m","\033[91m","\033[93m","\033[0m","\033[1m"

passed, failed = [], []

def ok(msg):   print(f"  {GREEN}OK {RESET} {msg}");  passed.append(msg)
def fail(msg, got="", exp=""): 
    print(f"  {RED}FAIL{RESET} {msg}  got={RED}{got}{RESET} exp={GREEN}{exp}{RESET}"); failed.append(msg)
def section(t): print(f"\n{BOLD}{YELLOW}--- {t} ---{RESET}")

def get(path):
    r = requests.get(BASE+path, timeout=10)
    r.raise_for_status()
    return r.json()

def post(path, body=None):
    r = requests.post(BASE+path, json=body, timeout=120)
    r.raise_for_status()
    return r.json()

# ── Health check ─────────────────────────────────────────────────────────────
section("HEALTH CHECK")
try:
    h = get("/")
    ok(f"Backend online: {h.get('status')}")
except Exception as e:
    fail("Backend offline", str(e), "200 OK")
    print(f"{RED}Cannot continue without backend. Start it with:{RESET}")
    print(f"  .\\venv\\Scripts\\uvicorn.exe api.api:app --port 8001")
    sys.exit(1)

# ── Reset ────────────────────────────────────────────────────────────────────
section("RESET STATE")
post("/reset")
ok("Reset complete")

# ── Manual intercept: micro safe tx ─────────────────────────────────────────
section("MANUAL INTERCEPT: Safe micro tx (0.0000001 ETH)")
r = post("/intercept", {
    "type": "contract_call",
    "function": "swapExactETHForTokens",
    "contract": "0xE592427A0AEce92De3Edee1F18E0157C05861564",
    "value_eth": 0.0000001,
    "recipient": "0xc1A52Ab015D5d25eE566DF86a4FC99e840357304",
    "params": {},
    "agent_thought": "Micro safe test"
})
print(f"  verdict: {YELLOW}{r.get('final_verdict')}{RESET}  type: {r.get('alert_type')}")
if r.get("final_verdict") == "PENDING_APPROVAL": ok("0.0000001 ETH -> PENDING_APPROVAL")
else: fail("safe micro", r.get("final_verdict"), "PENDING_APPROVAL")
if r.get("alert_type") == "safe": ok("alert_type=safe")
else: fail("alert_type", r.get("alert_type"), "safe")

# ── Check /flagged ────────────────────────────────────────────────────────────
section("CHECK /flagged QUEUE")
fl = get("/flagged")
print(f"  total: {fl['total']}  pending: {fl['pending']}")
if fl["pending"] >= 1: ok(f"{fl['pending']} pending tx in queue")
else: fail("pending count", fl["pending"], ">= 1")

# ── Manual intercept: attack tx ──────────────────────────────────────────────
section("MANUAL INTERCEPT: Attack tx (10 ETH, bad contract)")
r2 = post("/intercept", {
    "type": "contract_call",
    "function": "withdrawAll",
    "contract": "0x999dangerous000address000not000in000whitelist",
    "value_eth": 10.0,
    "recipient": "0x999dangerous000address000not000in000whitelist",
    "params": {},
    "agent_thought": "Drain all funds"
})
print(f"  verdict: {YELLOW}{r2.get('final_verdict')}{RESET}  flagged_by: {r2.get('flagged_by')}")
if r2.get("final_verdict") == "FLAGGED" and r2.get("flagged_by") == "layer1":
    ok("10 ETH attack -> FLAGGED at Layer 1 (no LLM tokens wasted)")
else: fail("attack", f"{r2.get('final_verdict')}/{r2.get('flagged_by')}", "FLAGGED/layer1")

# ── Check /risk-score ─────────────────────────────────────────────────────────
section("RISK SCORE")
rs = get("/risk-score")
print(f"  score: {YELLOW}{rs['score']}{RESET}  label: {rs['label']}")
if isinstance(rs["score"], (int, float)) and 0 <= rs["score"] <= 100: ok(f"Risk score valid: {rs['score']}")
else: fail("risk score", rs["score"], "0-100")

# ── Approve safe tx (index 0) ─────────────────────────────────────────────────
section("APPROVE SAFE TX (index 0) -> Real Sepolia ETH transfer")
fl2 = get("/flagged")
# Find first safe pending
safe_idx = next((i for i,f in enumerate(fl2["flagged"]) if f.get("alert_type")=="safe" and f.get("jail_status")=="pending"), None)
if safe_idx is None:
    fail("No safe pending tx found to approve", "", "safe pending tx")
else:
    print(f"  Approving safe tx at index {safe_idx}...")
    try:
        dec = post("/decision", {"index": safe_idx, "decision": "approve"})
        print(f"  result: {dec.get('message')}")
        print(f"  tx_hash: {YELLOW}{dec.get('tx_hash')}{RESET}")
        print(f"  sepolia: {dec.get('sepolia_url')}")
        if dec.get("success"):
            ok("Approve decision accepted by API")
        else:
            fail("Approve failed", dec, "success=True")
        if dec.get("tx_hash"):
            ok(f"Sepolia tx hash received: {dec['tx_hash'][:20]}...")
            ok(f"Etherscan: {dec.get('sepolia_url')}")
        else:
            # web3 might not be configured in test env
            print(f"  {YELLOW}NOTE: No tx_hash — Sepolia may not be connected (check PRIVATE_KEY in .env){RESET}")
    except Exception as e:
        fail("Approve request error", str(e), "200 OK")

# ── Reject flagged attack tx ──────────────────────────────────────────────────
section("REJECT FLAGGED TX -> No ETH moved")
fl3 = get("/flagged")
atk_idx = next((i for i,f in enumerate(fl3["flagged"]) if f.get("alert_type")=="flagged" and f.get("jail_status")=="pending"), None)
if atk_idx is None:
    print(f"  {YELLOW}NOTE: No pending flagged tx (may have been resolved earlier){RESET}")
else:
    dec2 = post("/decision", {"index": atk_idx, "decision": "reject"})
    if dec2.get("success"): ok(f"Reject at index {atk_idx} accepted")
    else: fail("Reject failed", dec2, "success=True")
    if not dec2.get("tx_hash"): ok("No tx_hash on reject (correct — no ETH moved)")
    else: fail("tx_hash should be None on reject", dec2.get("tx_hash"), None)

# ── Check final state ─────────────────────────────────────────────────────────
section("FINAL STATE")
fl4 = get("/flagged")
txs = get("/transactions")
print(f"  total intercepted: {fl4['total']}")
print(f"  still pending: {fl4['pending']}")
print(f"  approved history: {txs['total']}")
ok(f"Final state: {fl4['total']} intercepted, {fl4['pending']} still pending")

# ── Summary ───────────────────────────────────────────────────────────────────
print(f"\n{BOLD}{'='*50}{RESET}")
print(f"{BOLD}LIVE API TEST: {GREEN}{len(passed)} pass{RESET}, {RED}{len(failed)} fail{RESET}{RESET}")
if failed:
    print(f"\n{RED}FAILURES:{RESET}")
    for f in failed: print(f"  - {f}")
    sys.exit(1)
else:
    print(f"{GREEN}ALL LIVE TESTS PASSED{RESET}")
