"""Deletes local job files 30 minutes after they were last written."""
import time

import config


def run():
    for f in config.TEMP.glob("*.pdf"):
        try:
            if time.time() - f.stat().st_mtime > config.KEEP_SECONDS:
                f.unlink()
        except OSError:
            pass  # still open in the printer process: next run gets it
