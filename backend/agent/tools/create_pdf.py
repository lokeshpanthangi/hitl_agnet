from pathlib import Path

from fpdf import FPDF
from langchain_core.tools import tool

OUT = Path("output")


def _latin1(s: str) -> str:
    # ponytail: core PDF fonts are latin-1 only; replace unsupported chars instead of crashing.
    # Upgrade path: embed a Unicode TTF (add_font) if non-latin output matters.
    return s.encode("latin-1", "replace").decode("latin-1")


@tool
def create_pdf(filename: str, title: str, body: str) -> str:
    """Create a PDF document with a title and body text. Saves to output/ and returns the path."""
    OUT.mkdir(exist_ok=True)
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 16)
    pdf.multi_cell(0, 10, _latin1(title))
    pdf.ln(4)
    pdf.set_font("Helvetica", size=12)
    pdf.multi_cell(0, 7, _latin1(body))
    name = filename if filename.endswith(".pdf") else f"{filename}.pdf"
    path = OUT / name
    pdf.output(str(path))
    return f"Created PDF: {path}"
