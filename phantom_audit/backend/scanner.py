"""
scanner.py — Orchestrates the 4-step PhantomAudit pipeline.

Step 1 — Static Analysis:   Run Slither + Mythril (deterministic tools)
Step 2 — Exploit Stories:   Feed structured findings to Gemini (narrative only)
Step 3 — Decision Gate:     CRITICAL/HIGH → block certificate; LOW/CLEAN → allow
Step 4 — Certificate:       Handled by blockchain.py / main.py

Public API:
    scan_contract(solidity_code: str) -> dict
"""

from __future__ import annotations

import os
import json
from typing import Any

from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))

from static_analysis import run_static_analysis
from exploit_story import generate_all_stories


# ── Severity ordering ──────────────────────────────────────────────────────────

_SEV_RANK = {"CRITICAL": 4, "HIGH": 3, "MEDIUM": 2, "LOW": 1, "INFO": 0}


def _overall_risk_score(findings: list[dict]) -> int:
    """Compute 0-100 risk score from combined findings."""
    if not findings:
        return 0
    score = 0
    weights = {"CRITICAL": 40, "HIGH": 20, "MEDIUM": 8, "LOW": 2, "INFO": 0}
    for f in findings:
        score += weights.get(f.get("category", "INFO"), 0)
    return min(score, 100)


def _is_safe_to_deploy(findings: list[dict]) -> bool:
    """Safe to deploy only if no CRITICAL or HIGH findings."""
    return not any(
        f.get("category") in ("CRITICAL", "HIGH") for f in findings
    )


def _decision_gate(findings: list[dict]) -> dict:
    """
    Step 3 — Decision Gate.

    Returns:
        {
          "can_certify": bool,
          "gate_reason": str,
          "blocking_count": int,
        }
    """
    blocking = [f for f in findings if f.get("category") in ("CRITICAL", "HIGH")]
    if blocking:
        return {
            "can_certify": False,
            "gate_reason": (
                f"Found {len(blocking)} Critical/High severity vulnerability(ies). "
                "Fix all issues and re-scan before certification."
            ),
            "blocking_count": len(blocking),
        }
    return {
        "can_certify": True,
        "gate_reason": "No Critical or High vulnerabilities found. Contract may be certified.",
        "blocking_count": 0,
    }


def _build_executive_summary(findings: list[dict], tools_used: list[str], tool_errors: dict) -> str:
    """Build a 2-sentence summary from structured findings."""
    counts: dict[str, int] = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0, "INFO": 0}
    for f in findings:
        cat = f.get("category", "INFO")
        counts[cat] = counts.get(cat, 0) + 1

    tools_str = " and ".join(tools_used) if tools_used else "no tools (install Slither/Mythril)"
    total = len(findings)

    if total == 0:
        return (
            f"Scanned with {tools_str}. No vulnerabilities were detected — "
            "the contract appears structurally sound."
        )

    parts = []
    for sev in ("CRITICAL", "HIGH", "MEDIUM", "LOW"):
        if counts[sev]:
            parts.append(f"{counts[sev]} {sev}")

    sev_summary = ", ".join(parts) if parts else f"{total} INFO"
    safe = _is_safe_to_deploy(findings)

    line1 = (
        f"Static analysis via {tools_str} found {total} issue(s): {sev_summary}."
    )
    line2 = (
        "This contract is NOT safe to deploy without fixes."
        if not safe
        else "No critical issues were found; the contract may proceed to certification."
    )
    return f"{line1} {line2}"


# ── Public API ─────────────────────────────────────────────────────────────────

def scan_contract(solidity_code: str) -> dict:
    """
    Full PhantomAudit scan pipeline.

    Returns:
        {
          "overall_risk_score": int,
          "is_safe_to_deploy":  bool,
          "executive_summary":  str,
          "vulnerabilities":    list[dict],   # from Slither + Mythril
          "exploit_stories":    list[dict],   # Gemini narratives for CRITICAL/HIGH
          "decision_gate":      dict,
          "tools_used":         list[str],
          "tool_errors":        dict,
        }

    On hard failure: {"error": "..."}
    """
    if not solidity_code or not solidity_code.strip():
        return {"error": "No contract code provided"}

    # ── Step 1: Static Analysis (Slither + Mythril) ────────────────────────────
    try:
        static = run_static_analysis(solidity_code)
    except Exception as exc:
        return {"error": f"Static analysis crashed: {exc}"}

    findings: list[dict] = static.get("findings", [])
    tool_errors: dict = static.get("tool_errors", {})
    tools_used: list[str] = static.get("tools_used", [])

    # Sort by severity (highest first)
    findings.sort(key=lambda f: _SEV_RANK.get(f.get("category", "INFO"), 0), reverse=True)

    # ── Step 2: Exploit Stories (Gemini — CRITICAL + HIGH only) ───────────────
    # Build a minimal scan_results dict that exploit_story.py expects
    scan_results_for_stories = {"vulnerabilities": findings}
    try:
        exploit_stories = generate_all_stories(scan_results_for_stories, solidity_code)
        # Attach stories back to the findings dicts for the frontend to consume
        story_map = {s["vulnerability"]["name"]: s["story"] for s in exploit_stories}
        for f in findings:
            if f["name"] in story_map:
                f["exploit_story"] = story_map[f["name"]]
    except Exception as exc:
        exploit_stories = []
        tool_errors["exploit_story"] = str(exc)

    # ── Step 3: Decision Gate ──────────────────────────────────────────────────
    gate = _decision_gate(findings)

    # ── Assemble final report ──────────────────────────────────────────────────
    risk_score = _overall_risk_score(findings)
    safe = _is_safe_to_deploy(findings)
    summary = _build_executive_summary(findings, tools_used, tool_errors)

    return {
        "overall_risk_score": risk_score,
        "is_safe_to_deploy":  safe,
        "executive_summary":  summary,
        "vulnerabilities":    findings,
        "exploit_stories":    exploit_stories,
        "decision_gate":      gate,
        "tools_used":         tools_used,
        "tool_errors":        tool_errors,
    }


# ── Standalone test ────────────────────────────────────────────────────────────

if __name__ == "__main__":
    sample = """
pragma solidity ^0.8.0;
contract Test {
    mapping(address => uint256) public balances;
    function withdraw() external {
        uint256 amount = balances[msg.sender];
        require(amount > 0);
        (bool ok,) = msg.sender.call{value: amount}("");
        require(ok);
        balances[msg.sender] = 0;
    }
}
"""
    import pprint
    result = scan_contract(sample)
    pprint.pprint({
        "risk_score": result.get("overall_risk_score"),
        "safe": result.get("is_safe_to_deploy"),
        "tools_used": result.get("tools_used"),
        "tool_errors": result.get("tool_errors"),
        "vuln_count": len(result.get("vulnerabilities", [])),
        "stories_count": len(result.get("exploit_stories", [])),
        "gate": result.get("decision_gate"),
    })
