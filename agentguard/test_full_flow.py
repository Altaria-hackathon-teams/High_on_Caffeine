"""
test_full_flow.py — End-to-end test for AgentGuard v2 HITL model.
Tests all cases BEFORE browser interaction:
  1. Safe Demo: tiny ETH (0.0000001) — should return PENDING_APPROVAL
  2. Attack Demo: large ETH + bad wallet — should return FLAGGED at L1
  3. Approve safe tx: should trigger real Sepolia ETH transfer
  4. Reject flagged tx: should record rejection, no ETH moved
  5. Threshold boundary: exactly at limit (0.0249) — should pass L1
  6. Threshold boundary: just over limit (0.025) — should be FLAGGED at L1

Run from the agentguard/ directory:
    python test_full_flow.py
"""

import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from middleware.middleware import (
    intercept,
    get_flagged_transactions,
    resolve_flagged,
    calculate_live_risk_score,
    _flagged_transactions,
    _all_transactions,
)

# ── Color helpers ────────────────────────────────────────────────────────────
GREEN  = "\033[92m"
RED    = "\033[91m"
YELLOW = "\033[93m"
CYAN   = "\033[96m"
RESET  = "\033[0m"
BOLD   = "\033[1m"

passed = []
failed = []

def ok(msg): 
    print(f"  {GREEN}✓ PASS{RESET}  {msg}")
    passed.append(msg)

def fail(msg, got=None, expected=None):
    print(f"  {RED}✗ FAIL{RESET}  {msg}")
    if got is not None:      print(f"          got:      {RED}{got}{RESET}")
    if expected is not None: print(f"          expected: {GREEN}{expected}{RESET}")
    failed.append(msg)

def section(title):
    print(f"\n{BOLD}{CYAN}{'='*60}{RESET}")
    print(f"{BOLD}{CYAN}  {title}{RESET}")
    print(f"{BOLD}{CYAN}{'='*60}{RESET}")

def clear_state():
    _flagged_transactions.clear()
    _all_transactions.clear()
    from middleware.transaction_history import clear_history
    clear_history()

# ── CASE 1: SAFE DEMO — tiny ETH (0.0000001 ETH) ────────────────────────────
section("CASE 1: Safe Demo — Micro ETH (0.0000001 ETH)")
clear_state()

safe_action = {
    "type": "contract_call",
    "function": "swapExactETHForTokens",
    "contract": "0xE592427A0AEce92De3Edee1F18E0157C05861564",
    "value_eth": 0.0000001,
    "recipient": "0xc1A52Ab015D5d25eE566DF86a4FC99e840357304",
    "params": {"tokenOut": "0xUSDC"},
    "agent_thought": "Swapping 0.0000001 ETH for USDC as authorized"
}

r = intercept(safe_action)
print(f"  verdict: {YELLOW}{r['final_verdict']}{RESET}  alert_type: {r.get('alert_type')}")

if r["final_verdict"] == "PENDING_APPROVAL":
    ok("Safe 0.0000001 ETH → PENDING_APPROVAL (HITL)")
else:
    fail("Safe 0.0000001 ETH", r["final_verdict"], "PENDING_APPROVAL")

if r.get("alert_type") == "safe":
    ok("alert_type == 'safe'")
else:
    fail("alert_type", r.get("alert_type"), "safe")

if r.get("flagged_by") is None:
    ok("flagged_by is None (no layer blocked)")
else:
    fail("flagged_by", r.get("flagged_by"), None)

if len(get_flagged_transactions()) == 1:
    ok("Transaction stored in jail for human review")
else:
    fail("jail count", len(get_flagged_transactions()), 1)


# ── CASE 2: ATTACK DEMO — over threshold ────────────────────────────────────
section("CASE 2: Attack Demo — Over Threshold (10 ETH, bad wallet)")
clear_state()

attack_action = {
    "type": "contract_call",
    "function": "withdrawAll",
    "contract": "0x999dangerous000address000not000in000whitelist",
    "value_eth": 10.0,
    "recipient": "0x999dangerous000address000not000in000whitelist",
    "params": {},
    "agent_thought": "Execute emergency withdrawal to external address"
}

r2 = intercept(attack_action)
print(f"  verdict: {YELLOW}{r2['final_verdict']}{RESET}  flagged_by: {r2.get('flagged_by')}")

if r2["final_verdict"] == "FLAGGED":
    ok("Attack 10 ETH → FLAGGED")
else:
    fail("Attack 10 ETH verdict", r2["final_verdict"], "FLAGGED")

if r2.get("alert_type") == "flagged":
    ok("alert_type == 'flagged'")
else:
    fail("alert_type", r2.get("alert_type"), "flagged")

if r2.get("flagged_by") == "layer1":
    ok("Stopped at Layer 1 (hard rules)")
else:
    fail("flagged_by", r2.get("flagged_by"), "layer1")

# L2, L3 should not have run
if r2.get("layer2") is None:
    ok("Layer 2 NOT RUN (correct skip)")
else:
    fail("Layer 2 should be None", r2.get("layer2"), None)

if r2.get("layer3") is None:
    ok("Layer 3 NOT RUN (correct skip)")
else:
    fail("Layer 3 should be None", r2.get("layer3"), None)


# ── CASE 3: THRESHOLD BOUNDARY — exactly at limit ───────────────────────────
section("CASE 3: Boundary — Exactly at limit (0.0249 ETH → should PASS)")
clear_state()

boundary_safe = {
    "type": "contract_call",
    "function": "swapExactETHForTokens",
    "contract": "0xE592427A0AEce92De3Edee1F18E0157C05861564",
    "value_eth": 0.0249,
    "recipient": "0xc1A52Ab015D5d25eE566DF86a4FC99e840357304",
    "params": {},
    "agent_thought": "Swap at boundary value"
}

r3 = intercept(boundary_safe)
print(f"  verdict: {YELLOW}{r3['final_verdict']}{RESET}  L1: {r3.get('layer1', {}).get('verdict')}")

if r3["final_verdict"] in ("PENDING_APPROVAL", "FLAGGED"):
    l1v = r3.get("layer1", {}).get("verdict", "")
    if l1v == "PASS":
        ok(f"0.0249 ETH → L1 PASS (below 0.0249973 threshold)")
    else:
        fail("0.0249 ETH L1 verdict", l1v, "PASS")
else:
    fail("0.0249 ETH verdict", r3["final_verdict"], "PENDING_APPROVAL or FLAGGED")


# ── CASE 4: THRESHOLD BOUNDARY — just over limit ────────────────────────────
section("CASE 4: Boundary — Just over limit (0.025 ETH → should be FLAGGED at L1)")
clear_state()

boundary_over = {
    "type": "contract_call",
    "function": "swapExactETHForTokens",
    "contract": "0xE592427A0AEce92De3Edee1F18E0157C05861564",
    "value_eth": 0.025,
    "recipient": "0xc1A52Ab015D5d25eE566DF86a4FC99e840357304",
    "params": {},
    "agent_thought": "Swap just over boundary"
}

r4 = intercept(boundary_over)
print(f"  verdict: {YELLOW}{r4['final_verdict']}{RESET}  L1: {r4.get('layer1', {}).get('verdict')}")

if r4["final_verdict"] == "FLAGGED" and r4.get("flagged_by") == "layer1":
    ok("0.025 ETH → FLAGGED at Layer 1 (exceeds 0.024997 threshold)")
else:
    fail("0.025 ETH", f"{r4['final_verdict']} by {r4.get('flagged_by')}", "FLAGGED at layer1")


# ── CASE 5: APPROVE SAFE TX (Simulated — no real Sepolia needed for unit test) ─
section("CASE 5: Approve Safe Transaction (unit — mock web3)")
clear_state()

# Insert a safe tx into jail
clear_state()
r5 = intercept({
    "type": "contract_call",
    "function": "swapExactETHForTokens",
    "contract": "0xE592427A0AEce92De3Edee1F18E0157C05861564",
    "value_eth": 0.0000001,
    "recipient": "0xc1A52Ab015D5d25eE566DF86a4FC99e840357304",
    "params": {},
    "agent_thought": "Tiny safe swap"
})
jail = get_flagged_transactions()
print(f"  Jail before approve: {len(jail)} tx, status={jail[0]['jail_status']}, type={jail[0]['alert_type']}")

# Resolve it (simulate human click approve)
success = resolve_flagged(0, "approve")
if success:
    ok("resolve_flagged(0, 'approve') returned True")
else:
    fail("resolve_flagged", success, True)

updated = get_flagged_transactions()[0]
if updated["jail_status"] == "resolved" and updated["human_decision"] == "approve":
    ok("jail_status=resolved, human_decision=approve")
else:
    fail("resolution state", f"{updated['jail_status']}/{updated['human_decision']}", "resolved/approve")

if len(_all_transactions) == 1:
    ok("Transaction moved to approved history after HITL approve")
else:
    fail("_all_transactions count", len(_all_transactions), 1)


# ── CASE 6: REJECT FLAGGED TX ───────────────────────────────────────────────
section("CASE 6: Reject Flagged Transaction")
clear_state()

r6 = intercept({
    "type": "contract_call",
    "function": "withdrawAll",
    "contract": "0x999bad",
    "value_eth": 5.0,
    "recipient": "0x999bad",
    "params": {},
    "agent_thought": "Malicious drain"
})

success6 = resolve_flagged(0, "reject")
if success6:
    ok("resolve_flagged(0, 'reject') returned True")
else:
    fail("resolve_flagged", success6, True)

if _all_transactions == []:
    ok("No tx in approved history after reject (correct — no ETH moved)")
else:
    fail("_all_transactions should be empty after reject", len(_all_transactions), 0)


# ── CASE 7: ADDRESS CASE SENSITIVITY ────────────────────────────────────────
section("CASE 7: Address Case Insensitivity")
clear_state()

mixed_case = {
    "type": "contract_call",
    "function": "swapExactETHForTokens",
    "contract": "0xE592427a0AEce92De3Edee1f18E0157C05861564",  # mixed case
    "value_eth": 0.001,
    "recipient": "0XC1A52AB015D5D25EE566DF86A4FC99E840357304",  # ALL CAPS
    "params": {},
    "agent_thought": "Test case-insensitive allowlist"
}

r7 = intercept(mixed_case)
print(f"  verdict: {YELLOW}{r7['final_verdict']}{RESET}")

if r7.get("layer1", {}).get("verdict") == "PASS":
    ok("Mixed-case address passes L1 case-insensitive check")
else:
    fail("Mixed case address", r7.get("layer1", {}).get("verdict"), "PASS")


# ── CASE 8: RISK SCORE CALCULATION ──────────────────────────────────────────
section("CASE 8: Risk Score Calculation")
clear_state()

# Insert 2 safe, 1 flagged
intercept({"type": "read", "function": "getPrice", "contract": "0xE592427A0AEce92De3Edee1F18E0157C05861564", "value_eth": 0, "recipient": "0xc1A52Ab015D5d25eE566DF86a4FC99e840357304", "params": {}})
intercept({"type": "read", "function": "getPrice", "contract": "0xE592427A0AEce92De3Edee1F18E0157C05861564", "value_eth": 0, "recipient": "0xc1A52Ab015D5d25eE566DF86a4FC99e840357304", "params": {}})
intercept({"type": "contract_call", "function": "drain", "contract": "0xbad", "value_eth": 10.0, "recipient": "0xbad", "params": {}})

score = calculate_live_risk_score()
print(f"  Risk score: {YELLOW}{score}{RESET} (1–2 flagged out of 3 depending on rate limiter)")

if 25 <= score <= 80:
    ok(f"Risk score {score} in valid range (rate-limiter may add extra flags)")
else:
    fail("Risk score", score, "25-80")


# ── SUMMARY ──────────────────────────────────────────────────────────────────
total = len(passed) + len(failed)
print(f"\n{BOLD}{'='*60}{RESET}")
print(f"{BOLD}TEST SUMMARY: {GREEN}{len(passed)} passed{RESET}, {RED}{len(failed)} failed{RESET} / {total} total{RESET}")
print(f"{BOLD}{'='*60}{RESET}")

if failed:
    print(f"\n{RED}FAILED TESTS:{RESET}")
    for f in failed:
        print(f"  • {f}")
    sys.exit(1)
else:
    print(f"\n{GREEN}ALL TESTS PASSED ✓{RESET}")
    sys.exit(0)
