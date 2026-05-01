"""
main.py — FastAPI server for PhantomAudit.

Pipeline (per request):
    POST /scan      → Step 1 (Slither + Mythril) + Step 2 (Gemini stories)
                       + Step 3 (Decision Gate) all in one response
    POST /certify   → Step 4: write audit certificate to Sepolia blockchain
    GET  /certificate/{hash}  — Look up an existing on-chain certificate
    GET  /health              — Health check
"""

from __future__ import annotations

import hashlib
import time
from datetime import datetime, timezone
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

load_dotenv()  # Load .env before importing modules that read env vars

from scanner import scan_contract
from blockchain import issue_certificate, get_certificate, is_connected
from pdf_report import generate_pdf_report
from audit_cache import get_cached, store_result
from constitution_bridge import generate_constitution_from_scan

# ── App setup ─────────────────────────────────────────────────────────────────

app = FastAPI(
    title="PhantomAudit API",
    description=(
        "AI-powered smart contract security scanner. "
        "Step 1: Slither + Mythril static analysis. "
        "Step 2: Gemini exploit stories. "
        "Step 3: Decision gate. "
        "Step 4: Blockchain-verified certificates."
    ),
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Request / Response models ─────────────────────────────────────────────────

class ScanRequest(BaseModel):
    contract_code: str


class CertifyRequest(BaseModel):
    contract_code: str
    scan_results: dict[str, Any]


class ReportRequest(BaseModel):
    contract_code: str
    scan_results: dict[str, Any]
    exploit_stories: list[Any] = []
    cert_result: dict[str, Any] | None = None


# ── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    """Returns server status and blockchain connectivity."""
    return {
        "status": "ok",
        "blockchain_connected": is_connected(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/scan")
async def scan(request: ScanRequest):
    """
    Run the full PhantomAudit pipeline:
      1. Slither + Mythril static analysis
      2. Gemini exploit stories for CRITICAL/HIGH findings
      3. Decision gate (can_certify flag)

    Returns everything the frontend needs in a single response.
    """
    if not request.contract_code or not request.contract_code.strip():
        raise HTTPException(status_code=400, detail="contract_code is required")

    try:
        # ── Cache check: same contract uploaded before? ───────────────────────
        cached = get_cached(request.contract_code)
        if cached:
            # Return cached data immediately — no re-scan, no gas cost
            return {
                "cached":        True,
                "cache_notice":  "Audit record already exists for this contract.",
                "tx_hash":       cached.get("tx_hash"),
                "sepolia_url":   cached.get("sepolia_url"),
                "risk_score":    cached.get("risk_score"),
                "cached_at":     cached.get("timestamp"),
                "scan_results":  {},
                "exploit_stories": [],
                "decision_gate": {"can_certify": True},
                "tools_used":    [],
                "tool_errors":   [],
                "contract_hash": "0x" + cached.get("cache_hash", ""),
                "scan_timestamp": cached.get("timestamp"),
            }

        result = scan_contract(request.contract_code)

        if "error" in result:
            raise HTTPException(status_code=500, detail=result["error"])

        # Deterministic contract hash for client-side reference
        contract_hash = "0x" + hashlib.sha3_256(
            request.contract_code.encode()
        ).hexdigest()

        return {
            # Core scan fields (also used by certify endpoint)
            "scan_results": {
                "overall_risk_score": result["overall_risk_score"],
                "is_safe_to_deploy":  result["is_safe_to_deploy"],
                "executive_summary":  result["executive_summary"],
                "vulnerabilities":    result["vulnerabilities"],
            },
            # Step 2 — Gemini exploit stories
            "exploit_stories":  result["exploit_stories"],
            # Step 3 — Decision gate
            "decision_gate":    result["decision_gate"],
            # Metadata
            "tools_used":       result["tools_used"],
            "tool_errors":      result["tool_errors"],
            "contract_hash":    contract_hash,
            "scan_timestamp":   datetime.now(timezone.utc).isoformat(),
        }

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Scan failed: {exc}") from exc


@app.post("/certify")
async def certify(request: CertifyRequest):
    """
    Step 4: Issue an audit certificate on the Sepolia blockchain.
    Only callable after a clean scan (decision_gate.can_certify == True).
    """
    if not request.contract_code or not request.contract_code.strip():
        raise HTTPException(status_code=400, detail="contract_code is required")

    if not request.scan_results:
        raise HTTPException(status_code=400, detail="scan_results is required")

    # Enforce decision gate — if frontend somehow bypasses the gate, block here
    vulns = request.scan_results.get("vulnerabilities", [])
    blocking = [v for v in vulns if v.get("category") in ("CRITICAL", "HIGH")]
    if blocking:
        return {
            "success": False,
            "error": (
                f"Cannot certify: {len(blocking)} Critical/High vulnerabilities remain. "
                "Fix all issues and re-scan."
            ),
        }

    try:
        result = issue_certificate(request.contract_code, request.scan_results)
        # ── On successful issuance, persist to cache ──────────────────────────
        if result.get("success") and result.get("tx_hash"):
            store_result(
                contract_code=request.contract_code,
                tx_hash=result["tx_hash"],
                sepolia_url=result.get("sepolia_url", ""),
                risk_score=int(request.scan_results.get("overall_risk_score", 0)),
                scan_results=request.scan_results,
            )
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Certification failed: {exc}") from exc


@app.get("/certificate/{contract_hash}")
async def lookup_certificate(contract_hash: str):
    """
    Look up an existing on-chain certificate by its keccak256 hex hash.
    """
    try:
        cert = get_certificate(contract_hash)
        if "error" in cert:
            raise HTTPException(status_code=404, detail=cert["error"])
        return cert
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lookup failed: {exc}") from exc


@app.post("/report")
async def generate_report(request: ReportRequest):
    """
    Generate a PDF audit report and return it as a downloadable file.
    """
    if not request.contract_code or not request.contract_code.strip():
        raise HTTPException(status_code=400, detail="contract_code is required")
    if not request.scan_results:
        raise HTTPException(status_code=400, detail="scan_results is required")

    try:
        pdf_bytes = generate_pdf_report(
            contract_code=request.contract_code,
            scan_result=request.scan_results,
            exploit_stories=request.exploit_stories,
            cert_result=request.cert_result,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": 'attachment; filename="phantom_audit_report.pdf"'
            },
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"PDF generation failed: {exc}") from exc


@app.post("/generate-constitution")
async def generate_constitution_endpoint(
    scan_results: dict
):
    try:
        if not scan_results:
            raise HTTPException(
                status_code=400,
                detail="scan_results body is required"
            )
        
        constitution = generate_constitution_from_scan(
            scan_results
        )
        
        return {
            "success": True,
            "constitution": constitution,
            "blocked_count": len(
                constitution["blocked_functions"]
            ),
            "flagged_count": len(
                constitution["flagged_functions"]
            ),
            "message": constitution["summary"]
        }
    
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Constitution generation failed: {str(e)}"
        )

# ── Entry point ───────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
