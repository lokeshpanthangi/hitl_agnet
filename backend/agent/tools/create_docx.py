from pathlib import Path

from docx import Document
from langchain_core.tools import tool

OUT = Path("output")


@tool
def create_docx(filename: str, title: str, body: str) -> str:
    """Create a Word (.docx) document with a title and body text. Saves to output/ and returns the path."""
    OUT.mkdir(exist_ok=True)
    doc = Document()
    doc.add_heading(title, level=1)
    for para in body.split("\n\n"):
        doc.add_paragraph(para)
    name = filename if filename.endswith(".docx") else f"{filename}.docx"
    path = OUT / name
    doc.save(str(path))
    return f"Created Word doc: {path}"
