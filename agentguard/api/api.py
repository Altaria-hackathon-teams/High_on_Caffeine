# api/api.py — AgentGuard FastAPI server with Universal HITL routing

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
    intercept,
)
from middleware.transaction_history import get_history, clear_history
from middleware.rules_engine import config
from agent.agent import run_safe_demo, run_attack_demo

# Import web3_connector via explicit path (avoids pip `web3` package conflict)
import importlib.util as _ilu
_w3_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web3", "web3_connector.py")
_w3_spec = _ilu.spec_from_file_location("agentguard_web3_connector", _w3_path)
_w3_mod = _ilu.module_from_spec(_w3_spec)
_w3_spec.loader.exec_module(_w3_mod)  # type: ignore
send_approved_transaction    = _w3_mod.send_approved_transaction
approve_jailed_transaction   = _w3_mod.approve_jailed_transaction
reject_jailed_transaction    = _w3_mod.reject_jailed_transaction

app = FastAPI(title="AgentGuard API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Request models ─────────────────────────────────────────────────────────────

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


# ── Endpoints ──────────────────────────────────────────────────────────────────

@app.get("/")
def root():
    return {"status": "AgentGuard API running", "version": "2.0.0", "hitl": "universal"}


@app.get("/transactions")
def get_transactions():
    return {"transactions": get_all_transactions(), "total": len(get_all_transactions())}


@app.get("/flagged")
def get_flagged():
    flagged = get_flagged_transactions()
    return {
        "flagged": flagged,
        "total": len(flagged),
        "pending": len([f for f in flagged if f.get("jail_status") == "pending"]),
    }


@app.get("/risk-score")
def get_risk_score():
    score = calculate_live_risk_score()
    label = "LOW" if score < 30 else "MEDIUM" if score < 60 else "HIGH"
    color = "green" if score < 30 else "orange" if score < 60 else "red"
    return {"score": score, "label": label, "color": color}


@app.get("/history")
def get_transaction_history():
    return {"history": get_history(), "total": len(get_history())}


@app.post("/decision")
def make_decision(request: DecisionRequest):
    """
    Universal HITL decision endpoint.

    SAFE tx (alert_type == 'safe') + approve  → send_approved_transaction (real ETH transfer)
    FLAGGED tx                     + approve  → approve_jailed_transaction (AuditCertificate)
    Any tx                         + reject   → reject_jailed_transaction  (no ETH cost)
    """
    if request.decision not in ["approve", "reject"]:
        raise HTTPException(status_code=400, detail="Decision must be 'approve' or 'reject'")

    flagged = get_flagged_transactions()

    if request.index >= len(flagged):
        raise HTTPException(status_code=404, detail=f"No transaction at index {request.index}")

    flagged_tx = flagged[request.index]

    # Resolve state first (optimistic)
    success = resolve_flagged(request.index, request.decision)
    if not success:
        raise HTTPException(status_code=404, detail=f"Could not resolve transaction {request.index}")

    web3_result: dict = {"success": False, "tx_hash": None}

    if request.decision == "approve":
        alert_type = flagged_tx.get("alert_type", "flagged")
        action = flagged_tx.get("action", {})

        if alert_type == "safe":
            # All layers passed → execute the real ETH transfer now
            print(f"[HITL] Approving SAFE tx — executing ETH transfer: {action.get('value_eth')} ETH")
            web3_result = send_approved_transaction(action)
        else:
            # Flagged tx — operator chose to approve anyway → issue AuditCertificate
            print(f"[HITL] Approving FLAGGED tx — issuing on-chain approval record")
            web3_result = approve_jailed_transaction(request.index, flagged_tx)

    elif request.decision == "reject":
        web3_result = reject_jailed_transaction(request.index)

    return {
        "success": True,
        "message": f"Transaction {request.index} {request.decision}d",
        "tx_hash": web3_result.get("tx_hash"),
        "sepolia_url": web3_result.get("sepolia_url"),
        "web3": web3_result,
    }


@app.post("/intercept")
def manual_intercept(request: ManualActionRequest):
    action = {
        "type":         request.type,
        "function":     request.function,
        "contract":     request.contract,
        "value_eth":    request.value_eth,
        "recipient":    request.recipient,
        "params":       request.params,
        "agent_thought": request.agent_thought,
    }
    return intercept(action)


class SafeDemoRequest(BaseModel):
    value_eth: float = 0.0000001


@app.post("/demo/safe")
def trigger_safe_demo(request: SafeDemoRequest = SafeDemoRequest()):
    try:
        result = run_safe_demo(value_eth=request.value_eth)
        return {"success": True, "message": f"Safe demo running ({request.value_eth} ETH)", "result": str(result)}
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.post("/demo/attack")
def trigger_attack_demo():
    try:
        result = run_attack_demo()
        return {"success": True, "message": "Attack demo completed — check /flagged for FLAGGED", "result": str(result)}
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.post("/update-constitution")
async def update_constitution(constitution_data: dict):
    try:
        blocked = constitution_data.get(
            "blocked_functions", []
        )
        flagged = constitution_data.get(
            "flagged_functions", []
        )
        constitution_text = constitution_data.get(
            "constitution_text", ""
        )
        
        if "hard_rules" in config:
            config["hard_rules"]["blocked_functions"] = blocked
            config["hard_rules"]["flagged_risk_functions"] = flagged
        elif "rules" in config:
            config["rules"]["blocked_functions"] = blocked
            config["rules"]["flagged_risk_functions"] = flagged
        else:
            config["blocked_functions"] = blocked
            config["flagged_risk_functions"] = flagged
        
        for key in ["agent_constitution", "constitution", 
                    "constitution_text"]:
            if key in config:
                config[key] = constitution_text
                break
        
        config["auto_generated"] = True
        
        return {
            "success": True,
            "message": (
                f"Constitution updated. "
                f"{len(blocked)} functions blocked, "
                f"{len(flagged)} flagged."
            ),
            "blocked_functions": blocked,
            "flagged_functions": flagged
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Update failed: {str(e)}"
        )


@app.post("/reset")
def reset_demo():
    clear_history()
    # Also clear in-memory state
    from middleware import middleware as _mw
    _mw._flagged_transactions.clear()
    _mw._all_transactions.clear()
    return {"success": True, "message": "Demo reset complete"}