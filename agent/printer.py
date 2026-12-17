"""Lists Windows printers and prints PDFs silently through SumatraPDF."""
import subprocess
from pathlib import Path

import config


def list_printers() -> list[str]:
    if config.FAKE:
        return ["Fake BW", "Fake Colour"]
    import win32print
    flags = win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS
    return [p[2] for p in win32print.EnumPrinters(flags)]


def print_pdf(path: Path, printer: str, copies: int, mode: str):
    if config.FAKE:
        with open(config.HOME / "printed.log", "a") as f:
            f.write(f"{printer}|{copies}|{mode}|{path.read_bytes()[:5].decode()}\n")
        return
    exe = config.resource("vendor/SumatraPDF.exe")
    if not exe.exists():
        raise RuntimeError(f"SumatraPDF.exe not found at {exe}")
    colour = "color" if mode == "color" else "monochrome"
    subprocess.run(
        [str(exe), "-print-to", printer, "-print-settings", f"{int(copies)}x,{colour},paper=A4,fit", "-silent", str(path)],
        check=True, timeout=240, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))


def make_test_page() -> Path:
    stream = b"BT /F1 24 Tf 72 760 Td (QR Print test page: your printer is connected.) Tj ET"
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
            b"<< /Length %d >>\nstream\n%s\nendstream" % (len(stream), stream),
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    out, offsets = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n%s\nendobj\n" % (i, o)
    xref = len(out)
    out += b"xref\n0 6\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % x for x in offsets)
    out += b"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % xref
    path = config.TEMP / "test-page.pdf"
    path.write_bytes(out)
    return path
