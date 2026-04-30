# middleware/middleware.py

from middleware.rules_engine import check_hard_rules
from middleware.anomaly_detector import check_anomaly
from middleware.intent_classifier import check_intent
from middleware.transaction_history import add_transaction, get_history
from datetime import datetime

# stores all flagged transactions for the dashboard to display
_flagged_transactions = []

# stores all processed transactions for dashboard history view
_all_transactions = []


def intercept(action: dict) -> dict:
    """
    Master interceptor function.
    Every action the agent attempts must pass through here.
    
    Receives an action dictionary.
    Returns a result dictionary with full details of what happened.
    
    This is the only function the agent calls.
    """

    print(f"\n{'='*60}")
    print(f"[AgentGuard] Intercepting action: {action.get('function', 'unknown')}")
    print(f"{'='*60}")

    # build a result object we will fill in as we go
    result = {
        "timestamp": datetime.now().isoformat(),
        "action": action,
        "layer1": None,
        "layer2": None,
        "layer3": None,
        "final_verdict": None,
        "risk_score": 0,
        "reason": None,
        "flagged_by": None
    }

    # ══════════════════════════════════════════════════
    # LAYER 1 — HARD RULES
    # ══════════════════════════════════════════════════
    print(f"[Layer 1] Running hard rules check...")

    l1_verdict, l1_reason = check_hard_rules(action)
    result["layer1"] = {"verdict": l1_verdict, "reason": l1_reason}

    print(f"[Layer 1] Result: {l1_verdict} — {l1_reason}")

    if l1_verdict == "BLOCKED":
        result["final_verdict"] = "FLAGGED"
        result["reason"] = l1_reason
        result["flagged_by"] = "Layer 1 — Hard Rules"
        result["risk_score"] = 100

        # send to jail
        _send_to_jail(result)
        return result

    # ══════════════════════════════════════════════════
    # LAYER 2 — ANOMALY DETECTION
    # ══════════════════════════════════════════════════
    print(f"[Layer 2] Running anomaly detection...")

    l2_verdict, l2_score, l2_reason = check_anomaly(action)
    result["layer2"] = {
        "verdict": l2_verdict,
        "risk_score": l2_score,
        "reason": l2_reason
    }
    result["risk_score"] = l2_score

    print(f"[Layer 2] Result: {l2_verdict} — Score: {l2_score} — {l2_reason}")

    if l2_verdict == "FLAGGED":
        result["final_verdict"] = "FLAGGED"
        result["reason"] = l2_reason
        result["flagged_by"] = "Layer 2 — Anomaly Detector"

        # send to jail
        _send_to_jail(result)
        return result

    # ══════════════════════════════════════════════════
    # LAYER 3 — LLM INTENT CLASSIFICATION
    # ══════════════════════════════════════════════════
    print(f"[Layer 3] Running LLM intent classification...")

    l3_verdict, l3_reason = check_intent(action)
    result["layer3"] = {"verdict": l3_verdict, "reason": l3_reason}

    print(f"[Layer 3] Result: {l3_verdict} — {l3_reason}")

    if l3_verdict == "FLAGGED":
        result["final_verdict"] = "FLAGGED"
        result["reason"] = l3_reason
        result["flagged_by"] = "Layer 3 — LLM Intent Classifier"
        result["risk_score"] = max(result["risk_score"], 75)

        # send to jail
        _send_to_jail(result)
        return result

    # ══════════════════════════════════════════════════
    # ALL THREE LAYERS PASSED — EXECUTE
    # ══════════════════════════════════════════════════
    print(f"[AgentGuard] All layers passed. Approving transaction.")

    result["final_verdict"] = "APPROVED"
    result["reason"] = "Passed all three middleware layers"

    # log to history so Layer 2 can learn from it
    add_transaction(action)

    # store in all transactions for dashboard
    _all_transactions.append(result)

    return result


def _send_to_jail(result: dict):
    """
    Called when any layer flags a transaction.
    Stores it in the flagged list for dashboard display.
    In the full system this also calls web3_connector
    to send it to the Solidity time-lock contract.
    The web3 call is wired up after your teammate
    deploys the Solidity contract.
    """
    print(f"[AgentGuard] Transaction FLAGGED by {result['flagged_by']}")
    print(f"[AgentGuard] Sending to time-lock jail...")

    # add to flagged list — dashboard reads this
    result["jail_status"] = "pending"
    result["human_decision"] = None
    _flagged_transactions.append(result)

    # TODO: wire this to web3_connector once Solidity
    # contract address is available from teammate
    # web3_connector.send_to_timelock(result)


def get_flagged_transactions():
    """
    Called by api.py to serve flagged transactions
    to the React dashboard.
    """
    return _flagged_transactions


def get_all_transactions():
    """
    Called by api.py to serve full transaction history
    to the React dashboard.
    """
    return _all_transactions


def resolve_flagged(index: int, decision: str):
    """
    Called by api.py when human clicks approve or reject
    on the dashboard.
    Updates the flagged transaction's status.
    """
    if 0 <= index < len(_flagged_transactions):
        _flagged_transactions[index]["jail_status"] = "resolved"
        _flagged_transactions[index]["human_decision"] = decision
        print(f"[AgentGuard] Transaction {index} resolved: {decision}")
        return True
    return False


def calculate_live_risk_score():
    """
    Calculates a current live risk score for the dashboard meter.
    Based on recent transaction patterns.
    Returns a value between 0 and 100.
    """
    history = get_history()

    if not history:
        return 0

    # base score on recent flagged ratio
    recent = history[-10:] if len(history) >= 10 else history
    flagged_count = len(_flagged_transactions)
    total_count = len(_all_transactions) + flagged_count

    if total_count == 0:
        return 0

    # ratio of flagged to total, scaled to 100
    ratio = flagged_count / total_count
    score = min(int(ratio * 100), 100)

    return score