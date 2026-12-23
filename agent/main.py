"""QR Print agent: claims paid jobs from the server and prints them silently."""
import logging
import os
import threading
import time
from logging.handlers import RotatingFileHandler

import requests

import cleanup
import config
import printer

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s",
                    handlers=[RotatingFileHandler(config.HOME / "agent.log", maxBytes=500_000, backupCount=2)])
log = logging.getLogger("agent")


class Unpaired(Exception):
    pass


class Agent:
    def __init__(self):
        self.paused = False
        self.online = False
        self.running = True

    def call(self, method, path, timeout=20, **kw):
        r = requests.request(method, config.SERVER + path, timeout=timeout,
                             headers={"Authorization": f"Bearer {config.get_token()}"}, **kw)
        if r.status_code == 401:
            raise Unpaired()
        return r

    def pair(self, code: str) -> str:
        r = requests.post(config.SERVER + "/agent/pair", json={"code": code}, timeout=20)
        try:
            data = r.json()
        except ValueError:
            body = r.text.strip()
            if len(body) > 300:
                body = body[:300] + "..."
            detail = body or "empty response"
            raise ValueError(f"Server returned a non-JSON response (HTTP {r.status_code}): {detail}")

        if not r.ok:
            detail = data.get("detail") if isinstance(data, dict) else None
            raise ValueError(str(detail or f"Pairing failed (HTTP {r.status_code})"))
        if not isinstance(data, dict) or not data.get("token") or not data.get("shop_name"):
            raise ValueError("Pairing failed: server returned an invalid response")

        config.set_token(data["token"])
        config.save(test_printed=False)
        return data["shop_name"]

    def heartbeat(self):
        s = config.load()
        printers = {} if self.paused else {k: s[k] for k in ("bw", "color") if s.get(k)}
        self.call("POST", "/agent/heartbeat",
                  json={"printers": printers, "test_printed": bool(s.get("test_printed"))}).raise_for_status()

    def test_print(self):
        printer.print_pdf(printer.make_test_page(), config.load()["bw"], 1, "bw")
        config.save(test_printed=True)
        self.heartbeat()

    def report(self, job_id, status):
        # Keep trying to report. The job itself is never printed again by this loop.
        for _ in range(30):
            try:
                r = self.call("POST", f"/agent/jobs/{job_id}/status", json={"status": status})
                if r.ok or r.status_code in (404, 409):
                    return
            except requests.RequestException:
                pass
            time.sleep(5)
        log.error("could not report %s for job %s; the server will move it to review", status, job_id)

    def work_once(self) -> bool:
        r = self.call("POST", "/agent/jobs/claim")
        if r.status_code == 204:
            return False
        r.raise_for_status()
        job = r.json()
        status = "NEEDS_REVIEW"
        try:
            f = self.call("GET", f"/agent/jobs/{job['id']}/file", timeout=90)
            f.raise_for_status()
            path = config.TEMP / f"{job['id']}.pdf"
            path.write_bytes(f.content)
            s = config.load()
            target = s.get("color") if job["mode"] == "color" else s.get("bw")
            if not target:
                raise RuntimeError(f"No {job['mode']} printer selected")
            printer.print_pdf(path, target, job["copies"], job["mode"])
            os.utime(path)  # the 30-minute window starts after printing
            status = "SENT_TO_PRINTER"
        except Exception:
            log.exception("job %s failed", job["id"])
        self.report(job["id"], status)
        return True

    def loop(self):
        cleanup.run()
        next_beat = next_clean = 0.0
        while self.running:
            wait = 3
            try:
                t = time.monotonic()
                if t >= next_clean:
                    cleanup.run()
                    next_clean = t + 60
                if not config.get_token() or not config.load().get("bw"):
                    self.online = False
                else:
                    if t >= next_beat:
                        self.heartbeat()
                        next_beat = t + 20
                    self.online = True
                    if not self.paused and self.work_once():
                        wait = 0
            except Unpaired:
                log.error("this PC was disconnected from the shop; pair it again")
                config.clear_token()
                self.online = False
            except Exception as e:
                log.warning("server unreachable: %s", e)
                self.online, wait = False, 5
            time.sleep(wait)

    def start(self):
        threading.Thread(target=self.loop, daemon=True).start()


if __name__ == "__main__":
    agent = Agent()
    if config.FAKE:
        agent.loop()
    else:
        import tray
        tray.run(agent)
