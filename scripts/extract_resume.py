from pathlib import Path
from pypdf import PdfReader

pdf_path = Path("resume.pdf")
out_path = Path("resume.raw.txt")

reader = PdfReader(str(pdf_path))
pages = []

for i, page in enumerate(reader.pages, start=1):
    text = page.extract_text() or ""
    pages.append(f"\n\n--- PAGE {i} ---\n\n{text}")

content = "".join(pages).strip()
out_path.write_text(content, encoding="utf-8")

print(f"Extracted {len(reader.pages)} page(s), {len(content)} characters -> {out_path}")
