"""Turn an uploaded PDF or TXT file into text chunks."""
import io

from pypdf import PdfReader

MAX_BYTES = 5_000_000
MAX_PAGES = 200
MAX_CHARS = 300_000
CHUNK = 1200  # the embedding model reads only about this much text


def extract(filename: str, data: bytes) -> str:
    """Raises ValueError with a message that is safe to show."""
    if filename.lower().endswith(".txt"):
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise ValueError("Text files must be UTF-8 encoded")
    elif filename.lower().endswith(".pdf") and data.startswith(b"%PDF-"):
        try:
            reader = PdfReader(io.BytesIO(data))
            if len(reader.pages) > MAX_PAGES:
                raise ValueError(f"PDF has more than {MAX_PAGES} pages")
            text = ""
            for page in reader.pages:
                text += (page.extract_text() or "") + "\n\n"
                if len(text) > MAX_CHARS:
                    break
        except ValueError:
            raise
        except Exception:
            raise ValueError("Could not read this PDF")
    else:
        raise ValueError("Only PDF and TXT files are supported")
    text = text.replace("\x00", "").strip()
    if not text:
        raise ValueError("No readable text found (scanned PDFs are not supported)")
    if len(text) > MAX_CHARS:
        raise ValueError("Document is too long; split it into smaller files")
    return text


def chunks(text: str) -> list[str]:
    """Split at paragraph, line or word boundaries."""
    parts = []
    while len(text) > CHUNK:
        cut = max(text.rfind(sep, CHUNK // 2, CHUNK) for sep in ("\n\n", "\n", " "))
        cut = cut if cut > 0 else CHUNK
        parts.append(text[:cut].strip())
        text = text[cut:].strip()
    return [p for p in [*parts, text] if p]
