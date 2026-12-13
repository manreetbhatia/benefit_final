"""Extract searchable, section-aware chunks from benefit-guide PDFs."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Any

BENEFIT_HEADINGS = {
    "purchase protection": "purchase_protection",
    "purchase security": "purchase_protection",
    "damage and theft": "purchase_protection",
    "damage & theft": "purchase_protection",
    "damage and theft purchase protection": "purchase_protection",
    "damage & theft purchase protection": "purchase_protection",
    "return protection": "return_protection",
    "trip delay insurance": "trip_delay_insurance",
    "trip delay reimbursement": "trip_delay_insurance",
    "trip delay": "trip_delay_insurance",
}

# Headings that end the previous benefit so later pages are not mis-tagged.
STOP_HEADINGS = {
    "extended warranty",
    "additional terms",
    "auto rental coverage",
    "auto rental",
    "baggage delay insurance",
    "lost luggage reimbursement",
    "roadside assistance",
    "travel accident insurance",
    "travel and emergency assistance",
    "trip cancellation and interruption insurance",
    "important information",
}

HEADING_RE = re.compile(
    r"(?im)^\s*("
    r"damage\s*(?:&|and)\s*theft(?:\s+purchase\s+protection)?"
    r"|purchase\s+protection"
    r"|purchase\s+security"
    r"|return\s+protection"
    r"|trip\s+delay(?:\s+(?:insurance|reimbursement))?"
    r"|extended\s+warranty"
    r"|additional\s+terms"
    r"|auto\s+rental(?:\s+coverage)?"
    r"|baggage\s+delay(?:\s+insurance)?"
    r"|lost\s+luggage(?:\s+reimbursement)?"
    r"|roadside\s+assistance"
    r"|travel\s+accident(?:\s+insurance)?"
    r"|travel\s+and\s+emergency(?:\s+assistance)?"
    r"|trip\s+cancellation(?:\s+and\s+interruption(?:\s+insurance)?)?"
    r"|important\s+information"
    r")\s*$"
)


def prepare_text(text: str) -> str:
    """Join benefit titles that PDF extraction split across two lines."""
    cleaned = text.replace("\u00a0", " ")
    cleaned = re.sub(
        r"(?im)^(damage\s*(?:&|and)\s*theft)\s*\n\s*(purchase\s+protection)\s*$",
        r"\1 \2",
        cleaned,
    )
    cleaned = re.sub(
        r"(?im)^(trip\s+delay)\s*\n\s*(insurance|reimbursement)\s*$",
        r"\1 \2",
        cleaned,
    )
    return cleaned


def _label_for(heading: str, fallback: str) -> str:
    key = re.sub(r"\s+", " ", heading.lower().replace("&", "and")).strip()
    if key in STOP_HEADINGS or key.startswith("extended warranty") or key.startswith("additional terms"):
        return "general"
    return BENEFIT_HEADINGS.get(key, fallback)


def split_sections(text: str, default: str = "general") -> list[tuple[str, str]]:
    prepared = prepare_text(text)
    matches = list(HEADING_RE.finditer(prepared))
    if not matches:
        return [(default, prepared.strip())] if prepared.strip() else []

    sections: list[tuple[str, str]] = []
    prefix = prepared[: matches[0].start()].strip()
    if prefix:
        sections.append((default, prefix))
    for index, match in enumerate(matches):
        end = matches[index + 1].start() if index + 1 < len(matches) else len(prepared)
        section_text = prepared[match.end() : end].strip()
        heading = match.group(1)
        label = _label_for(heading, default)
        if section_text:
            sections.append((label, section_text))
        elif label != default:
            # Heading with no body still switches the section for later pages.
            sections.append((label, heading.strip()))
    return sections


def build_chunks(pdf_path: Path, source: dict[str, Any]) -> list[dict[str, Any]]:
    from pypdf import PdfReader

    reader = PdfReader(str(pdf_path))
    chunks: list[dict[str, Any]] = []
    current = "general"
    for page_number, page in enumerate(reader.pages, start=1):
        page_text = page.extract_text() or ""
        parts = split_sections(page_text, default=current)
        if not parts:
            continue
        for section, text in parts:
            chunks.append(
                {
                    "chunk_id": f"{pdf_path.stem}-p{page_number}-{len(chunks)}",
                    "text": text,
                    "issuer": source["issuer"],
                    "card_name": source["card_name"],
                    "benefit_type": section,
                    "document_title": source["document_title"],
                    "source_url": source["url"],
                    "source_status": source.get("source_status", "official_issuer_source"),
                    "filename": pdf_path.name,
                    "page": page_number,
                }
            )
            current = section
    return chunks


def ingest(manifest_path: Path, pdf_dir: Path, output_path: Path) -> None:
    sources = json.loads(manifest_path.read_text(encoding="utf-8"))
    all_chunks: list[dict[str, Any]] = []
    for source in sources:
        pdf_path = pdf_dir / source["filename"]
        if not pdf_path.exists():
            print(f"Skipping missing PDF: {pdf_path}")
            continue
        try:
            chunks = build_chunks(pdf_path, source)
        except Exception as error:
            print(f"Skipping unreadable PDF {pdf_path.name}: {error}")
            continue
        all_chunks.extend(chunks)
        print(f"  {pdf_path.name}: {len(chunks)} chunks")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(all_chunks, indent=2), encoding="utf-8")
    print(f"Wrote {len(all_chunks)} chunks to {output_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, default=Path("sources.json"))
    parser.add_argument("--pdf-dir", type=Path, default=Path("data/policy_pdfs"))
    parser.add_argument("--output", type=Path, default=Path("data/chunks.json"))
    args = parser.parse_args()
    ingest(args.manifest, args.pdf_dir, args.output)
