"""
Refined PhantomAudit PDF — Professional Web3 Audit Style
"""

from __future__ import annotations
import hashlib
from datetime import datetime, timezone
from fpdf import FPDF, XPos, YPos


# ── Refined Color Palette (Subtle + Professional) ────────────────────────────
BG_DARK   = (18,  25,  38)    # softer dark blue
BG_CARD   = (28,  36,  52)    # subtle card
ACCENT    = (79,  110, 247)   # refined indigo
GREEN     = (34, 197, 94)
RED       = (239, 68, 68)
ORANGE    = (245, 158, 11)
YELLOW    = (234, 179, 8)
BLUE      = (96, 165, 250)
WHITE     = (240, 245, 255)
GRAY      = (148, 163, 184)
MUTED     = (100, 116, 139)

SEVERITY_COLORS = {
    "CRITICAL": RED,
    "HIGH": ORANGE,
    "MEDIUM": YELLOW,
    "LOW": BLUE,
    "INFO": GRAY,
}


def safe(text: str) -> str:
    return text.encode("latin-1", errors="replace").decode("latin-1")


class PhantomAuditPDF(FPDF):

    def __init__(self, contract_hash: str):
        super().__init__()
        self.contract_hash = contract_hash
        self.set_auto_page_break(auto=True, margin=18)

    def header(self):
        self.set_fill_color(*BG_DARK)
        self.rect(0, 0, 210, 16, style="F")

        self.set_font("Helvetica", "B", 11)
        self.set_text_color(*ACCENT)
        self.set_xy(10, 4)
        self.cell(0, 6, "PhantomAudit")

        self.set_font("Helvetica", "", 8)
        self.set_text_color(*GRAY)
        self.set_xy(10, 9)
        self.cell(0, 5, datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"))

    def footer(self):
        self.set_y(-12)
        self.set_font("Helvetica", "", 7)
        self.set_text_color(*MUTED)
        self.cell(
            0, 6,
            f"{self.contract_hash[:18]}...  |  Page {self.page_no()}",
            align="C"
        )

    def section_title(self, text: str):
        self.ln(6)
        self.set_font("Helvetica", "B", 11)
        self.set_text_color(*WHITE)
        self.set_x(10)
        self.cell(0, 6, text)
        self.ln(2)

        # thin divider
        self.set_draw_color(*ACCENT)
        self.set_line_width(0.4)
        self.line(10, self.get_y(), 200, self.get_y())
        self.ln(4)

    def body_text(self, text: str):
        self.set_font("Helvetica", "", 9)
        self.set_text_color(*GRAY)
        self.set_x(10)
        self.multi_cell(0, 5, safe(text))

    def key_value(self, key: str, value: str):
        self.set_font("Helvetica", "B", 9)
        self.set_text_color(*ACCENT)
        self.set_x(12)
        self.cell(55, 5, key)

        self.set_font("Helvetica", "", 9)
        self.set_text_color(*WHITE)
        self.cell(0, 5, safe(value), new_x=XPos.LMARGIN, new_y=YPos.NEXT)


def generate_pdf_report(contract_code, scan_result, exploit_stories=None, cert_result=None):

    contract_hash = "0x" + hashlib.sha256(contract_code.encode()).hexdigest()
    vulns = scan_result.get("vulnerabilities", [])
    risk_score = scan_result.get("overall_risk_score", 0)
    is_safe = scan_result.get("is_safe_to_deploy", False)
    summary = scan_result.get("executive_summary", "")

    counts = {"CRITICAL":0,"HIGH":0,"MEDIUM":0,"LOW":0,"INFO":0}
    for v in vulns:
        counts[v.get("category","INFO").upper()] += 1

    pdf = PhantomAuditPDF(contract_hash)
    pdf.set_margins(10, 20, 10)
    pdf.add_page()

    # background
    pdf.set_fill_color(*BG_DARK)
    pdf.rect(0, 0, 210, 297, style="F")

    # ── HERO (Minimal Clean) ─────────────────────────
    pdf.set_y(24)

    status_color = GREEN if is_safe else RED
    status_text = "SAFE TO DEPLOY" if is_safe else "NOT SAFE"

    pdf.set_font("Helvetica", "B", 18)
    pdf.set_text_color(*status_color)
    pdf.cell(0, 10, status_text)

    pdf.ln(8)

    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(*GRAY)
    pdf.multi_cell(0, 5, safe(summary)[:250])

    pdf.ln(6)

    # Risk score
    pdf.set_font("Helvetica", "B", 12)
    pdf.set_text_color(*WHITE)
    pdf.cell(0, 6, f"Risk Score: {risk_score}")

    pdf.ln(6)

    # Severity row
    pdf.set_font("Helvetica", "", 9)
    for sev in counts:
        pdf.set_text_color(*SEVERITY_COLORS[sev])
        pdf.cell(35, 6, f"{sev}: {counts[sev]}")
    pdf.ln(10)

    # ── Metadata ─────────────────────────────────────
    pdf.section_title("Audit Metadata")
    pdf.key_value("Contract Hash", contract_hash[:42]+"...")
    pdf.key_value("Timestamp", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"))
    pdf.key_value("Findings", str(len(vulns)))

    # ── Findings ─────────────────────────────────────
    pdf.section_title("Findings")

    if not vulns:
        pdf.set_text_color(*GREEN)
        pdf.cell(0, 6, "No vulnerabilities found.")
    else:
        for v in vulns:
            cat = v.get("category","INFO").upper()
            color = SEVERITY_COLORS.get(cat, GRAY)

            pdf.set_font("Helvetica", "B", 10)
            pdf.set_text_color(*color)
            pdf.cell(0, 6, f"[{cat}] {v.get('name','')}")

            pdf.ln(5)

            pdf.set_font("Helvetica", "", 9)
            pdf.set_text_color(*GRAY)
            pdf.multi_cell(0, 4, safe(v.get("description",""))[:250])

            pdf.ln(4)

    # ── Exploit Stories ──────────────────────────────
    if exploit_stories:
        pdf.add_page()
        pdf.set_fill_color(*BG_DARK)
        pdf.rect(0, 0, 210, 297, style="F")

        pdf.section_title("Exploit Scenarios")

        for item in exploit_stories:
            pdf.set_font("Helvetica", "B", 10)
            pdf.set_text_color(*ORANGE)
            pdf.cell(0, 6, item.get("vulnerability", {}).get("name",""))

            pdf.ln(4)

            pdf.set_font("Helvetica", "", 9)
            pdf.set_text_color(*GRAY)
            pdf.multi_cell(0, 4, safe(item.get("story",""))[:1500])

            pdf.ln(6)

    # ── Source ───────────────────────────────────────
    pdf.add_page()
    pdf.set_fill_color(*BG_DARK)
    pdf.rect(0, 0, 210, 297, style="F")

    pdf.section_title("Contract Source")

    pdf.set_font("Courier", "", 7)
    pdf.set_text_color(*GRAY)

    for line in contract_code.splitlines()[:80]:
        pdf.multi_cell(0, 3, safe(line)[:100])

    return bytes(pdf.output())