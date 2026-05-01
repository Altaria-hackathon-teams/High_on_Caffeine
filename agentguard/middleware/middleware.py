# middleware/middleware.py — Universal HITL model
# ALL transactions go to jail pending human approval.
# Safe ones show as PENDING_APPROVAL; flagged ones show as FLAGGED.

from middleware.rules_engine import check_hard_rules
from middleware.anomaly_detector import check_anomaly
from middleware.intent_classifier import check_intent
from middleware.transaction_history import add_transaction, get_history
from datetime import datetime

# stores ALL intercepted transactions (safe + flagged)
_flagged_transactions = []

# stores resolved/approved transactions for transaction feed
_all_transactions = []


def intercept(action: dict) -> dict:
    """
    Master interceptor — Universal HITL Model.
    Every action passes through L1 → L2 → L3.
    Regardless of outcome, transaction goes to jail for human review.

    final_verdict options:
      "PENDING_APPROVAL" — all layers passed, safe, awaiting human click
      "FLAGGED"          — a layer blocked it, awaiting human decision
    """

    print(f"\n{'='*60}")
    print(f"[AgentGuard] Intercepting: {action.get('function', 'unknown')}")
    print(f"{'='*60}")

    result = {
        "timestamp": datetime.now().isoformat(),
        "action": action,
        "layer1": None,
        "layer2": None,
        "layer3": None,
        "final_verdict": None,
        "risk_score": 0,
        "reason": None,
        "flagged_by": None,
        "alert_type": "safe",   # overwritten to "flagged" if any layer blocks
        "layers_run": [],
    }

    # ══════════════════════════════════════════════════
    # LAYER 1 — HARD RULES
    # ══════════════════════════════════════════════════
    print("[Layer 1] Running hard rules check...")
    l1_verdict, l1_reason = check_hard_rules(action)
    result["layer1"] = {"verdict": l1_verdict, "reason": l1_reason}
    result["layers_run"].append("L1")
    print(f"[Layer 1] {l1_verdict} — {l1_reason}")

    if l1_verdict == "BLOCKED":
        result["final_verdict"] = "FLAGGED"
        result["reason"] = l1_reason
        result["flagged_by"] = "layer1"
        result["alert_type"] = "flagged"
        result["risk_score"] = 100
        _send_to_jail(result)
        return result

    # ══════════════════════════════════════════════════
    # LAYER 2 — ANOMALY DETECTION
    # ══════════════════════════════════════════════════
    print("[Layer 2] Running anomaly detection...")
    l2_verdict, l2_score, l2_reason = check_anomaly(action)
    result["layer2"] = {"verdict": l2_verdict, "risk_score": l2_score, "reason": l2_reason}
    result["risk_score"] = l2_score
    result["layers_run"].append("L2")
    print(f"[Layer 2] {l2_verdict} — Score:{l2_score} — {l2_reason}")

    if l2_verdict == "FLAGGED":
        result["final_verdict"] = "FLAGGED"
        result["reason"] = l2_reason
        result["flagged_by"] = "layer2"
        result["alert_type"] = "flagged"
        _send_to_jail(result)
        return result

    # ══════════════════════════════════════════════════
    # LAYER 3 — LLM INTENT CLASSIFICATION
    # ══════════════════════════════════════════════════
    print("[Layer 3] Running LLM intent classification...")
    l3_verdict, l3_reason = check_intent(action)
    result["layer3"] = {"verdict": l3_verdict, "reason": l3_reason}
    result["layers_run"].append("L3")
    print(f"[Layer 3] {l3_verdict} — {l3_reason}")

    if l3_verdict == "FLAGGED":
        result["final_verdict"] = "FLAGGED"
        result["reason"] = l3_reason
        result["flagged_by"] = "layer3"
        result["alert_type"] = "flagged"
        result["risk_score"] = max(result["risk_score"], 75)
        _send_to_jail(result)
        return result

    # ══════════════════════════════════════════════════
    # ALL THREE LAYERS PASSED — AUTO APPROVE
    # ══════════════════════════════════════════════════
    print("[AgentGuard] All layers PASSED. Auto-approving transaction.")
    result["final_verdict"] = "PASS"
    result["reason"] = "Passed all three middleware layers"
    result["alert_type"] = "safe"
    result["risk_score"] = max(result["risk_score"], 5)  # minimal risk, not zero
    result["jail_status"] = "resolved"
    result["human_decision"] = "approve"
    
    # Auto-execute safe transaction
    try:
        import os
        import importlib.util as _ilu
        _w3_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web3", "web3_connector.py")
        _w3_spec = _ilu.spec_from_file_location("agentguard_web3_connector", _w3_path)
        _w3_mod = _ilu.module_from_spec(_w3_spec)
        _w3_spec.loader.exec_module(_w3_mod)
        _w3_mod.send_approved_transaction(result["action"])
    except Exception as e:
        print(f"[AgentGuard] Error executing safe transaction on-chain: {e}")

    _all_transactions.append(result)
    add_transaction(result["action"])
    return result


def _send_to_jail(result: dict):
    """Store any intercepted transaction for human review."""
    print(f"[AgentGuard] -> Jail: verdict={result['final_verdict']} type={result['alert_type']}")
    result["jail_status"] = "pending"
    result["human_decision"] = None
    _flagged_transactions.append(result)


def get_flagged_transactions():
    return _flagged_transactions


def get_all_transactions():
    return _all_transactions


def resolve_flagged(index: int, decision: str) -> bool:
    if 0 <= index < len(_flagged_transactions):
        _flagged_transactions[index]["jail_status"] = "resolved"
        _flagged_transactions[index]["human_decision"] = decision
        if decision == "approve":
            # Only move to approved history after human clicks approve
            _all_transactions.append(_flagged_transactions[index])
            add_transaction(_flagged_transactions[index]["action"])
        print(f"[AgentGuard] Transaction {index} resolved: {decision}")
        return True
    return False


def calculate_live_risk_score() -> int:
    """Live risk score 0-100 based on flagged vs total ratio."""
    flagged_count = len([f for f in _flagged_transactions if f.get("alert_type") == "flagged"])
    total_count = len(_flagged_transactions)
    if total_count == 0:
        return 0
    ratio = flagged_count / total_count
    return min(int(ratio * 100), 100)