"""
pdf_report.py — Generates a professional PDF audit report for PhantomAudit.
Uses fpdf2 library. No external fonts required.
"""

from __future__ import annotations
import io
import hashlib
from datetime import datetime, timezone
from fpdf import FPDF, XPos, YPos


# ── Colour palette ────────────────────────────────────────────────────────────
BG_DARK   = (15,  23,  42)   # #0f172a
BG_CARD   = (30,  41,  59)   # #1e293b
ACCENT    = (99,  102, 241)  # #6366f1  indigo
GREEN     = (34,  197, 94)   # #22c55e
RED       = (239, 68,  68)   # #ef4444
ORANGE    = (249, 115, 22)   # #f97316
YELLOW    = (234, 179, 8)    # #eab308
BLUE      = (59,  130, 246)  # #3b82f6
WHITE     = (255, 255, 255)
GRAY      = (148, 163, 184)  # #94a3b8
DARK_GRAY = (71,  85,  105)  # #475569

SEVERITY_COLORS = {
    "CRITICAL": RED,
    "HIGH":     ORANGE,
    "MEDIUM":   YELLOW,
    "LOW":      BLUE,
    "INFO":     GRAY,
}


def safe(text: str) -> str:
    """Strip/replace characters not supported by fpdf2 core fonts (Latin-1 range)."""
    if not text:
        return ""
    replacements = {
        "\u2014": "-",  # em dash
        "\u2013": "-",  # en dash
        "\u2018": "'",  # left single quote
        "\u2019": "'",  # right single quote
        "\u201c": '"',  # left double quote
        "\u201d": '"',  # right double quote
        "\u2022": "*",  # bullet
        "\u2026": "...",# ellipsis
        "\u2713": "OK", # checkmark
        "\u2717": "X",  # ballot X
        "\u2715": "X",  # multiplication X
        "\u00e9": "e",  # é
    }
    for src, dst in replacements.items():
        text = text.replace(src, dst)
    # Drop anything still outside Latin-1
    return text.encode("latin-1", errors="replace").decode("latin-1")


class PhantomAuditPDF(FPDF):
    """Custom FPDF subclass with header/footer."""

    def __init__(self, contract_hash: str):
        super().__init__()
        self.contract_hash = contract_hash
        self.set_auto_page_break(auto=True, margin=18)

    def header(self):
        # Dark banner
        self.set_fill_color(*BG_DARK)
        self.rect(0, 0, 210, 18, style="F")
        self.set_font("Helvetica", "B", 11)
        self.set_text_color(*ACCENT)
        self.set_xy(10, 4)
        self.cell(0, 10, "PhantomAudit  |  Smart Contract Security Report", align="L")
        self.set_font("Helvetica", "", 7)
        self.set_text_color(*GRAY)
        self.set_xy(10, 11)
        self.cell(0, 5, f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}", align="L")
        self.ln(8)

    def footer(self):
        self.set_y(-14)
        self.set_fill_color(*BG_DARK)
        self.rect(0, self.get_y() - 2, 210, 20, style="F")
        self.set_font("Helvetica", "", 7)
        self.set_text_color(*GRAY)
        self.cell(0, 10,
                  f"Hash: {self.contract_hash[:24]}...   |   Page {self.page_no()}   |   Sepolia Testnet",
                  align="C")

    # ── Helpers ───────────────────────────────────────────────────────────────

    def section_title(self, text: str):
        self.ln(4)
        self.set_fill_color(*ACCENT)
        self.set_text_color(*WHITE)
        self.set_font("Helvetica", "B", 11)
        self.cell(0, 8, f"  {text}", new_x=XPos.LMARGIN, new_y=YPos.NEXT, fill=True)
        self.ln(2)
        self.set_text_color(*WHITE)

    def colored_badge(self, text: str, color: tuple, x: float, y: float, w: float = 28):
        self.set_xy(x, y)
        self.set_fill_color(*color)
        self.set_text_color(*WHITE)
        self.set_font("Helvetica", "B", 8)
        self.cell(w, 6, text, align="C", fill=True)

    def body_text(self, text: str, indent: int = 10):
        self.set_font("Helvetica", "", 9)
        self.set_text_color(*GRAY)
        self.set_x(indent)
        self.multi_cell(0, 5, text)

    def key_value(self, key: str, value: str, key_color=ACCENT, val_color=WHITE):
        self.set_font("Helvetica", "B", 9)
        self.set_text_color(*key_color)
        self.set_x(12)
        self.cell(50, 6, safe(key) + ":")
        self.set_font("Helvetica", "", 9)
        self.set_text_color(*val_color)
        self.cell(0, 6, safe(str(value)), new_x=XPos.LMARGIN, new_y=YPos.NEXT)


# ── Main generator ─────────────────────────────────────────────────────────────

def generate_pdf_report(
    contract_code: str,
    scan_result: dict,
    exploit_stories: list | None = None,
    cert_result: dict | None = None,
) -> bytes:
    """
    Generate a complete PDF audit report.

    Args:
        contract_code:  Raw Solidity source.
        scan_result:    Dict from scan_contract() - vulnerabilities, risk_score, etc.
        exploit_stories: List of {vulnerability, story} dicts.
        cert_result:    Optional blockchain cert result dict.

    Returns:
        Raw bytes of the PDF file.
    """
    contract_hash = "0x" + hashlib.sha256(contract_code.encode()).hexdigest()
    vulns         = scan_result.get("vulnerabilities", [])
    risk_score    = scan_result.get("overall_risk_score", 0)
    is_safe       = scan_result.get("is_safe_to_deploy", False)
    summary       = scan_result.get("executive_summary", "")
    gate          = scan_result.get("decision_gate", {})
    tools_used    = scan_result.get("tools_used", [])

    # Severity counts
    counts: dict[str, int] = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0, "INFO": 0}
    for v in vulns:
        cat = v.get("category", "INFO").upper()
        counts[cat] = counts.get(cat, 0) + 1

    pdf = PhantomAuditPDF(contract_hash)
    pdf.set_margins(10, 22, 10)
    pdf.add_page()

    # ── Page background ───────────────────────────────────────────────────────
    pdf.set_fill_color(*BG_DARK)
    pdf.rect(0, 0, 210, 297, style="F")

    # ── Hero section ──────────────────────────────────────────────────────────
    pdf.set_y(24)
    pdf.set_fill_color(*BG_CARD)
    pdf.rect(8, 22, 194, 46, style="F")

    pdf.set_xy(14, 26)
    pdf.set_font("Helvetica", "B", 20)
    safe_color = GREEN if is_safe else RED
    pdf.set_text_color(*safe_color)
    safe_label = "SAFE TO DEPLOY" if is_safe else "NOT SAFE TO DEPLOY"
    pdf.cell(100, 12, safe_label)

    # Risk score circle (approximated as filled rect)
    pdf.set_fill_color(*safe_color)
    pdf.rect(162, 24, 36, 36, style="F")
    pdf.set_xy(162, 30)
    pdf.set_font("Helvetica", "B", 22)
    pdf.set_text_color(*WHITE)
    pdf.cell(36, 14, str(risk_score), align="C")
    pdf.set_xy(162, 44)
    pdf.set_font("Helvetica", "", 8)
    pdf.cell(36, 8, "RISK SCORE", align="C")

    pdf.set_xy(14, 40)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(*GRAY)
    pdf.multi_cell(140, 5, safe(summary)[:280])

    # Severity badges row
    pdf.set_y(70)
    badge_x = 14
    for sev in ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"]:
        color = SEVERITY_COLORS[sev]
        pdf.set_fill_color(*color)
        pdf.set_text_color(*WHITE)
        pdf.set_xy(badge_x, 70)
        pdf.set_font("Helvetica", "B", 8)
        pdf.cell(30, 7, f"{sev}: {counts[sev]}", align="C", fill=True)
        badge_x += 33

    pdf.ln(14)

    # ── Metadata ──────────────────────────────────────────────────────────────
    pdf.section_title("Audit Metadata")
    pdf.key_value("Contract Hash", contract_hash[:42] + "...")
    pdf.key_value("Scan Timestamp", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"))
    pdf.key_value("Tools Used", ", ".join(tools_used) if tools_used else "Slither")
    pdf.key_value("Total Findings", str(len(vulns)))
    pdf.key_value("Certification Gate", "PASS" if gate.get("can_certify") else "FAIL",
                  val_color=GREEN if gate.get("can_certify") else RED)

    # ── Blockchain certificate ─────────────────────────────────────────────────
    if cert_result and cert_result.get("success"):
        pdf.section_title("Blockchain Certificate")
        tx_hash = cert_result.get("tx_hash", "N/A")
        pdf.key_value("Status", "ISSUED ON SEPOLIA TESTNET", val_color=GREEN)
        if tx_hash:
            pdf.key_value("TX Hash", str(tx_hash)[:42] + "...")
            pdf.key_value("Etherscan", f"sepolia.etherscan.io/tx/{str(tx_hash)[:20]}...")
        pdf.key_value("Contract Address", str(cert_result.get("contract_hash", ""))[:42] + "...")

    # ── Vulnerabilities ────────────────────────────────────────────────────────
    pdf.section_title(f"Findings  ({len(vulns)} total)")

    if not vulns:
        pdf.set_x(12)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(*GREEN)
        pdf.cell(0, 8, "  No vulnerabilities detected.")
        pdf.ln(4)
    else:
        for i, vuln in enumerate(vulns):
            cat   = vuln.get("category", "INFO").upper()
            name  = vuln.get("name", "Unknown")
            desc  = vuln.get("description", "")
            loc   = vuln.get("vulnerable_code", "")
            tool  = vuln.get("tool", "Slither")
            color = SEVERITY_COLORS.get(cat, GRAY)

            # Card background
            card_y = pdf.get_y()
            pdf.set_fill_color(*BG_CARD)
            pdf.rect(10, card_y, 190, 2, style="F")  # top border
            pdf.set_fill_color(*color)
            pdf.rect(10, card_y, 4, 30, style="F")   # left color bar (approx)

            pdf.set_xy(16, card_y + 2)
            pdf.set_font("Helvetica", "B", 10)
            pdf.set_text_color(*color)
            pdf.cell(25, 6, f"[{cat}]")
            pdf.set_text_color(*WHITE)
            pdf.set_font("Helvetica", "B", 10)
            pdf.cell(100, 6, safe(name)[:55])
            pdf.set_font("Helvetica", "", 8)
            pdf.set_text_color(*DARK_GRAY)
            pdf.cell(0, 6, safe(f"via {tool}"), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

            if desc:
                pdf.set_x(16)
                pdf.set_font("Helvetica", "", 8)
                pdf.set_text_color(*GRAY)
                pdf.multi_cell(180, 4, safe(desc)[:300])

            if loc:
                pdf.set_x(16)
                pdf.set_font("Courier", "", 8)
                pdf.set_text_color(*YELLOW)
                pdf.multi_cell(180, 4, safe(f"Code: {str(loc)[:120]}"))

            pdf.ln(4)

    # ── Exploit Stories ────────────────────────────────────────────────────────
    if exploit_stories:
        pdf.add_page()
        # page background
        pdf.set_fill_color(*BG_DARK)
        pdf.rect(0, 0, 210, 297, style="F")

        pdf.section_title("AI-Generated Exploit Narratives  (Groq / Llama 3.3)")
        pdf.set_x(12)
        pdf.set_font("Helvetica", "I", 8)
        pdf.set_text_color(*GRAY)
        pdf.multi_cell(186, 4,
            "The following attack scenarios were generated by Groq AI to explain "
            "how each vulnerability could be exploited by a malicious actor.")
        pdf.ln(3)

        for item in exploit_stories:
            vuln  = item.get("vulnerability", {})
            story = item.get("story", "")
            if not story or story.startswith("["):
                continue

            cat   = vuln.get("category", "HIGH").upper()
            name  = vuln.get("name", "Unknown")
            color = SEVERITY_COLORS.get(cat, ORANGE)

            pdf.set_fill_color(*color)
            pdf.set_text_color(*WHITE)
            pdf.set_font("Helvetica", "B", 10)
            card_y = pdf.get_y()
            pdf.rect(10, card_y, 190, 8, style="F")
            pdf.set_xy(12, card_y + 1)
            pdf.cell(0, 6, safe(f"  [{cat}]  {name}"))
            pdf.ln(10)

            pdf.set_x(12)
            pdf.set_font("Helvetica", "", 8)
            pdf.set_text_color(*GRAY)
            # Truncate very long stories
            story_clean = story.replace("**", "").replace("##", "")
            pdf.multi_cell(186, 4.5, safe(story_clean)[:2000])
            pdf.ln(6)

    # ── Contract Source ────────────────────────────────────────────────────────
    pdf.add_page()
    pdf.set_fill_color(*BG_DARK)
    pdf.rect(0, 0, 210, 297, style="F")

    pdf.section_title("Audited Contract Source")
    pdf.set_x(10)
    pdf.set_fill_color(*BG_CARD)
    pdf.set_font("Courier", "", 7)
    pdf.set_text_color(*GRAY)
    # Print first 100 lines of source
    lines = contract_code.splitlines()[:100]
    for line in lines:
        pdf.set_x(12)
        pdf.cell(0, 3.5, safe(line)[:120], new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    if len(contract_code.splitlines()) > 100:
        pdf.set_text_color(*DARK_GRAY)
        pdf.set_x(12)
        pdf.cell(0, 5, f"... ({len(contract_code.splitlines()) - 100} more lines truncated)")

    # ── Footer disclaimer ──────────────────────────────────────────────────────
    pdf.ln(6)
    pdf.section_title("Disclaimer")
    pdf.set_x(12)
    pdf.set_font("Helvetica", "I", 8)
    pdf.set_text_color(*GRAY)
    pdf.multi_cell(186, 4,
        "This report was generated automatically by PhantomAudit using Slither static "
        "analysis and Groq AI narrative generation. It is intended for informational "
        "purposes only. A passing result does not guarantee the absence of all "
        "vulnerabilities. Always conduct a manual expert review before mainnet deployment.")

    return bytes(pdf.output())
