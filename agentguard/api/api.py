# api/api.py

import os
import sys

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from middleware.middleware import (
    get_flagged_transactions,
    get_all_transactions,
    resolve_flagged,
    calculate_live_risk_score,
    intercept
)
from middleware.transaction_history import get_history, clear_history
from agent.agent import run_safe_demo, run_attack_demo

app = FastAPI(title="AgentGuard API", version="1.0.0")

# ══════════════════════════════════════════════════════
# CORS — allows React frontend to call this API
# without getting blocked by browser security
# ══════════════════════════════════════════════════════
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ══════════════════════════════════════════════════════
# REQUEST MODELS
# defines what JSON body the frontend must send
# ══════════════════════════════════════════════════════

class DecisionRequest(BaseModel):
    index: int
    decision: str  # "approve" or "reject"


class ManualActionRequest(BaseModel):
    type: str
    function: str
    contract: str
    value_eth: float
    recipient: str = ""
    params: dict = {}
    agent_thought: str = ""


# ══════════════════════════════════════════════════════
# ENDPOINTS
# ══════════════════════════════════════════════════════

@app.get("/")
def root():
    """Health check — confirms API is running."""
    return {"status": "AgentGuard API is running", "version": "1.0.0"}


@app.get("/transactions")
def get_transactions():
    """
    Returns full transaction history.
    Dashboard uses this for the transaction log view.
    """
    return {
        "transactions": get_all_transactions(),
        "total": len(get_all_transactions())
    }


@app.get("/flagged")
def get_flagged():
    """
    Returns all flagged transactions currently in jail.
    Dashboard uses this for the approval queue.
    """
    flagged = get_flagged_transactions()
    return {
        "flagged": flagged,
        "total": len(flagged),
        "pending": len([f for f in flagged if f.get("jail_status") == "pending"])
    }


@app.get("/risk-score")
def get_risk_score():
    """
    Returns current live risk score 0-100.
    Dashboard uses this for the animated meter.
    """
    score = calculate_live_risk_score()
    
    # also return a label for easy display
    if score < 30:
        label = "LOW"
        color = "green"
    elif score < 60:
        label = "MEDIUM"
        color = "orange"
    else:
        label = "HIGH"
        color = "red"

    return {
        "score": score,
        "label": label,
        "color": color
    }


@app.get("/history")
def get_transaction_history():
    """
    Returns raw transaction history list.
    Used by Layer 2 anomaly detector display.
    """
    return {
        "history": get_history(),
        "total": len(get_history())
    }


@app.post("/decision")
def make_decision(request: DecisionRequest):
    """
    Called when human clicks approve or reject on dashboard.
    Updates the flagged transaction's status.
    """
    if request.decision not in ["approve", "reject"]:
        raise HTTPException(
            status_code=400,
            detail="Decision must be approve or reject"
        )

    success = resolve_flagged(request.index, request.decision)

    if not success:
        raise HTTPException(
            status_code=404,
            detail=f"No flagged transaction found at index {request.index}"
        )

    return {
        "success": True,
        "message": f"Transaction {request.index} {request.decision}d successfully"
    }


@app.post("/intercept")
def manual_intercept(request: ManualActionRequest):
    """
    Manually send any action through the middleware.
    Useful for testing and for frontend demo controls.
    """
    action = {
        "type": request.type,
        "function": request.function,
        "contract": request.contract,
        "value_eth": request.value_eth,
        "recipient": request.recipient,
        "params": request.params,
        "agent_thought": request.agent_thought
    }

    result = intercept(action)
    return result


@app.post("/demo/safe")
def trigger_safe_demo():
    """
    Triggers Act 1 of the demo — normal agent behavior.
    Frontend can call this button to start the safe demo.
    """
    try:
        result = run_safe_demo()
        return {
            "success": True,
            "message": "Safe demo completed",
            "result": str(result)
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.post("/demo/attack")
def trigger_attack_demo():
    """
    Triggers Act 2 of the demo — prompt injection attack.
    Frontend can call this button to show AgentGuard catching it.
    """
    try:
        result = run_attack_demo()
        return {
            "success": True,
            "message": "Attack demo completed",
            "result": str(result)
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.post("/reset")
def reset_demo():
    """
    Resets everything for a clean demo run.
    Clears history and flagged transactions.
    """
    clear_history()
    return {"success": True, "message": "Demo reset complete"}