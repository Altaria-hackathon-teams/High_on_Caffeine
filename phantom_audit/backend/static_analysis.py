"""
static_analysis.py — Slither integration for PhantomAudit.

Uses Slither's Python API directly (not subprocess) to avoid Windows path
handling issues. Falls back gracefully if Slither is not installed.

Returns normalized vulnerability dicts:
  {
    "tool":            "slither",
    "category":        "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO",
    "name":            str,
    "description":     str,
    "impact":          str,
    "vulnerable_code": str,
    "line_numbers":    list[int],
  }
"""

from __future__ import annotations

import os
import re
import tempfile
from pathlib import Path


# ── Severity mappings ─────────────────────────────────────────────────────────

_SLITHER_SEV = {
    "High":          "HIGH",
    "Medium":        "MEDIUM",
    "Low":           "LOW",
    "Informational": "INFO",
    "Optimization":  "INFO",
}

_MYTHRIL_SEV = {
    "High":   "CRITICAL",
    "Medium": "HIGH",
    "Low":    "MEDIUM",
}


# ── Locate solc binary ────────────────────────────────────────────────────────

def _find_solc_exe() -> str | None:
    """
    Return the absolute path to the solc binary installed by solc-select,
    or None if not found.  We search common Windows Store Python Script dirs.
    """
    import subprocess

    # 1. Standard PATH first
    try:
        r = subprocess.run(["solc", "--version"], capture_output=True, timeout=5)
        if r.returncode == 0:
            return "solc"
    except (FileNotFoundError, OSError):
        pass

    # 2. Windows Store Python Scripts directories
    local_appdata = Path(os.environ.get("LOCALAPPDATA", ""))
    for pkg_dir in local_appdata.glob("Packages/PythonSoftwareFoundation.Python.3.*_*"):
        for solc_exe in (pkg_dir / "LocalCache" / "local-packages").glob("Python3*/Scripts/solc.exe"):
            try:
                r = subprocess.run([str(solc_exe), "--version"], capture_output=True, timeout=5)
                if r.returncode == 0:
                    return str(solc_exe)
            except (FileNotFoundError, OSError):
                pass

    # 3. solc-select artifacts directory (the actual compiled binary)
    artifacts_dir = Path.home() / ".solc-select" / "artifacts"
    for version_dir in sorted(artifacts_dir.glob("solc-*"), reverse=True):
        for binary in version_dir.glob("solc-*"):
            if binary.is_file() and not binary.suffix:
                pass   # Linux/Mac — not Windows
            elif binary.suffix == ".exe" or binary.is_file():
                try:
                    import subprocess as sp
                    r = sp.run([str(binary), "--version"], capture_output=True, timeout=5)
                    if r.returncode == 0:
                        return str(binary)
                except Exception:
                    pass

    return None


_SOLC_EXE: str | None | bool = False   # False = not yet searched


def _get_solc() -> str | None:
    global _SOLC_EXE
    if _SOLC_EXE is False:
        _SOLC_EXE = _find_solc_exe()
    return _SOLC_EXE  # type: ignore[return-value]


def remap_severity(slither_severity: str, check_name: str) -> str:
    FORCE_MEDIUM = [
        "reentrancy-benign", "reentrancy-events", "calls-loop",
        "divide-before-multiply", "tautology", "boolean-equality",
        "tx-origin", "suicidal", "arbitrary-send-eth",
        "controlled-delegatecall", "weak-prng", "block-timestamp",
        "msg-value-loop", "dangerous-strict-equalities",
        "constant-function-asm", "uninitialized-local"
    ]
    FORCE_HIGH = [
        "reentrancy-eth", "controlled-array-length",
        "delegatecall-loop", "msg-value-loop"
    ]
    
    if check_name in FORCE_MEDIUM:
        return "MEDIUM"
    if check_name in FORCE_HIGH:
        return "HIGH"
    return slither_severity

# ── Slither via Python API ────────────────────────────────────────────────────

def run_slither(solidity_code: str) -> tuple[list[dict], str | None]:
    """
    Run Slither using its Python API (avoids Windows subprocess path issues).
    Returns (findings, error_message).
    """
    tmp_path = Path("pa_slither_tmp.sol")
    try:
        tmp_path.write_text(solidity_code, encoding="utf-8")

        try:
            from slither.slither import Slither
            from slither.__main__ import get_detectors_and_printers
        except ImportError:
            return [], "Slither not installed. Run: pip install slither-analyzer"

        # Activate a known-installed solc version
        try:
            from solc_select.solc_select import installed_versions, switch_global_version
            versions = list(installed_versions())
            if versions:
                switch_global_version(versions[0], always_install=False)
        except Exception:
            pass

        solc = _get_solc()
        slither_kwargs: dict = {}
        if solc and solc != "solc":
            slither_kwargs["solc"] = solc

        try:
            sl = Slither(str(tmp_path), **slither_kwargs)
        except Exception as exc:
            return [], f"Slither compilation failed: {exc}"

        # Register all 101+ detectors
        detector_classes, _ = get_detectors_and_printers()
        for detector_cls in detector_classes:
            sl.register_detector(detector_cls)

        raw_results = sl.run_detectors()   # list[list[OrderedDict]]

        findings: list[dict] = []
        for group in raw_results:
            if not group:       # empty list = detector found nothing → skip
                continue
            for r in group:
                r = dict(r)    # convert OrderedDict to plain dict

                check_name = r.get("check", "Unknown")
                impact = str(r.get("impact", "Informational"))
                sev = _SLITHER_SEV.get(impact, "INFO")
                sev = remap_severity(sev, check_name)
                
                desc = r.get("description", "").strip()
                elements = r.get("elements", [])

                lines: list[int] = []
                snippet = ""
                if elements:
                    src = elements[0].get("source_mapping", {})
                    raw_lines = src.get("lines", [])
                    if isinstance(raw_lines, list) and raw_lines:
                        lines = [int(x) for x in raw_lines[:5]
                                 if isinstance(x, (int, float))]
                        snippet = f"Lines {raw_lines[:5]}"

                if not lines:
                    lines = [int(m) for m in re.findall(r"#(\d+)", desc)[:5]]

                findings.append({
                    "tool":            "slither",
                    "category":        sev,
                    "name":            check_name.replace("-", " ").title(),
                    "description":     desc,
                    "impact":          f"Confidence: {r.get('confidence', 'Unknown')}. {desc[:250]}",
                    "vulnerable_code": snippet,
                    "line_numbers":    lines,
                    "elements":        elements,
                })

        return findings, None

    except Exception as exc:
        return [], f"Slither error: {exc}"
    finally:
        try:
            tmp_path.unlink(missing_ok=True)
        except Exception:
            pass


# ── Mythril (optional) ────────────────────────────────────────────────────────

def run_mythril(solidity_code: str) -> tuple[list[dict], str | None]:
    """
    Run Mythril via subprocess. Optional — gracefully skipped if not installed.
    """
    import subprocess
    import json

    tmp_path = Path(tempfile.mktemp(suffix=".sol", prefix="pa_myth_", dir="."))
    try:
        tmp_path.write_text(solidity_code, encoding="utf-8")

        result = subprocess.run(
            ["myth", "analyze", str(tmp_path),
             "-o", "json",
             "--execution-timeout", "60",
             "--max-depth", "22"],
            capture_output=True,
            text=True,
            timeout=130,
        )
        raw = result.stdout.strip() or result.stderr.strip()

        try:
            issues = json.loads(raw)
            if isinstance(issues, dict):
                issues = issues.get("issues", [])
        except json.JSONDecodeError:
            if result.returncode == 0:
                return [], None
            return [], f"Mythril output not parseable: {raw[:200]}"

        findings: list[dict] = []
        for issue in issues:
            sev = _MYTHRIL_SEV.get(issue.get("severity", ""), "MEDIUM")
            lineno = issue.get("lineno") or issue.get("line")
            lines = [int(lineno)] if lineno else []
            findings.append({
                "tool":            "mythril",
                "category":        sev,
                "name":            issue.get("title", "Unknown"),
                "description":     issue.get("description", ""),
                "impact":          issue.get("description", "")[:300],
                "vulnerable_code": issue.get("code", ""),
                "line_numbers":    lines,
            })
        return findings, None

    except FileNotFoundError:
        return [], "Mythril not installed (optional). Run: pip install mythril"
    except subprocess.TimeoutExpired:
        return [], "Mythril timed out (>130 s)"
    except Exception as exc:
        return [], f"Mythril error: {exc}"
    finally:
        try:
            tmp_path.unlink(missing_ok=True)
        except Exception:
            pass


# ── Combined runner ───────────────────────────────────────────────────────────

def run_static_analysis(solidity_code: str) -> dict:
    """
    Run Slither (and Mythril if available). Merge and de-duplicate findings.

    Returns:
      {
        "findings":    list[dict],
        "tool_errors": dict[str, str],
        "tools_used":  list[str],
      }
    """
    slither_findings, slither_err = run_slither(solidity_code)
    mythril_findings, mythril_err = run_mythril(solidity_code)

    tool_errors: dict[str, str] = {}
    tools_used: list[str] = []

    if slither_err:
        tool_errors["slither"] = slither_err
    else:
        tools_used.append("Slither")

    if mythril_err:
        tool_errors["mythril"] = mythril_err
    else:
        tools_used.append("Mythril")

    # De-duplicate: drop mythril findings whose name already appears in slither
    slither_names = {f["name"].lower() for f in slither_findings}
    deduped_mythril = [
        f for f in mythril_findings
        if f["name"].lower() not in slither_names
    ]

    return {
        "findings":    slither_findings + deduped_mythril,
        "tool_errors": tool_errors,
        "tools_used":  tools_used,
    }


# ── Standalone test ───────────────────────────────────────────────────────────

if __name__ == "__main__":
    code = open("../test_contracts/dao_vulnerable.sol", encoding="utf-8").read()
    result = run_static_analysis(code)
    print("Tools used:", result["tools_used"])
    print("Tool errors:", result["tool_errors"])
    print("Findings:", len(result["findings"]))
    for f in result["findings"]:
        print(f"  [{f['category']}] {f['tool']}: {f['name']}")
