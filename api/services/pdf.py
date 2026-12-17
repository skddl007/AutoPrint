"""Validate an upload by its content and return (pdf_bytes, page_count)."""
import io

import img2pdf
from fastapi import HTTPException
from PIL import Image
from pypdf import PdfReader

from .. import config


def normalise(data: bytes) -> tuple[bytes, int]:
    if len(data) > config.MAX_FILE_MB * 1024 * 1024:
        raise HTTPException(413, f"File is larger than {config.MAX_FILE_MB} MB")
    if data.startswith(b"%PDF-"):
        try:
            reader = PdfReader(io.BytesIO(data))
            if reader.is_encrypted:
                raise HTTPException(400, "This PDF is password protected. Remove the password and try again")
            pages = len(reader.pages)
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(400, "This PDF could not be read")
        if not 1 <= pages <= config.MAX_PAGES:
            raise HTTPException(400, f"PDF must have 1 to {config.MAX_PAGES} pages")
        return data, pages
    if data.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff")):
        try:
            img = Image.open(io.BytesIO(data))
            if img.width * img.height > 50_000_000:
                raise HTTPException(400, "Image resolution is too large")
            img = img.convert("RGBA")
            flat = Image.new("RGB", img.size, "white")
            flat.paste(img, mask=img.getchannel("A"))
            buf = io.BytesIO()
            flat.save(buf, "JPEG", quality=92)
            a4 = (img2pdf.mm_to_pt(210), img2pdf.mm_to_pt(297))
            layout = img2pdf.get_layout_fun(a4, auto_orient=True)
            return img2pdf.convert(buf.getvalue(), layout_fun=layout), 1
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(400, "This image could not be read")
    raise HTTPException(400, "Only PDF, JPG or PNG files are supported")
