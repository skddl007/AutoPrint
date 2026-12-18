"""Agent settings. The token lives in Windows Credential Manager (via keyring)."""
import json
import os
import sys
from pathlib import Path

# Change this to your domain before building the .exe
DEFAULT_SERVER = "https://autoprint-w8q1.onrender.com/"
SERVER = os.environ.get("PRINT_SERVER", DEFAULT_SERVER).rstrip("/")
FAKE = os.environ.get("PRINT_AGENT_FAKE") == "1"  # for testing without a printer

HOME = Path(os.environ.get("PRINT_AGENT_HOME") or Path(os.environ.get("LOCALAPPDATA", Path.home())) / "QRPrintAgent")
HOME.mkdir(parents=True, exist_ok=True)
TEMP = HOME / "jobs"
TEMP.mkdir(exist_ok=True)
SETTINGS = HOME / "settings.json"
KEEP_SECONDS = 30 * 60


def load() -> dict:
    try:
        return json.loads(SETTINGS.read_text())
    except (OSError, ValueError):
        return {}


def save(**changes):
    data = {**load(), **changes}
    SETTINGS.write_text(json.dumps(data, indent=2))


def get_token():
    if FAKE:
        return load().get("token")
    import keyring
    return keyring.get_password("QRPrintAgent", SERVER)


def set_token(token: str):
    if FAKE:
        save(token=token)
    else:
        import keyring
        keyring.set_password("QRPrintAgent", SERVER, token)


def clear_token():
    if FAKE:
        save(token=None)
    else:
        import keyring
        try:
            keyring.delete_password("QRPrintAgent", SERVER)
        except keyring.errors.PasswordDeleteError:
            pass


def resource(name: str) -> Path:
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    return base / name
