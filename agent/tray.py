"""Setup window (tkinter) and system tray icon (pystray)."""
import threading
import tkinter as tk
from tkinter import messagebox, ttk

import pystray
from PIL import Image, ImageDraw

import config
import printer


def icon_image(colour):
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    ImageDraw.Draw(img).ellipse((8, 8, 56, 56), fill=colour)
    return img


def run(agent):
    root = tk.Tk()
    root.title("QR Print Agent")
    root.resizable(False, False)
    frame = ttk.Frame(root, padding=18)
    frame.grid()

    ttk.Label(frame, text="1. Pairing code from your dashboard").grid(sticky="w")
    code = ttk.Entry(frame, width=28)
    code.grid(sticky="we", pady=(4, 4))
    paired = ttk.Label(frame, text="Connected" if config.get_token() else "Not connected")

    def do_pair():
        try:
            name = agent.pair(code.get().strip())
            paired.config(text=f"Connected to {name}")
            code.delete(0, "end")
        except Exception as e:
            messagebox.showerror("Pairing failed", str(e))

    ttk.Button(frame, text="Connect", command=do_pair).grid(sticky="we")
    paired.grid(sticky="w", pady=(4, 14))

    s = config.load()
    choices = {}
    for key, label in (("bw", "2. Black & white printer"), ("color", "3. Colour printer")):
        ttk.Label(frame, text=label).grid(sticky="w")
        box = ttk.Combobox(frame, state="readonly", width=38, values=printer.list_printers())
        box.set(s.get(key, ""))
        box.grid(pady=(4, 12))
        choices[key] = box

    def test():
        if not config.get_token():
            return messagebox.showerror("Not connected", "Enter the pairing code first")
        if not choices["bw"].get():
            return messagebox.showerror("No printer", "Choose a black & white printer first")
        config.save(bw=choices["bw"].get(), color=choices["color"].get())
        try:
            agent.test_print()
            messagebox.showinfo("Test sent", "Check that a test page came out of the printer")
        except Exception as e:
            messagebox.showerror("Test failed", str(e))

    ttk.Button(frame, text="4. Save and test print", command=test).grid(sticky="we")
    ttk.Label(frame, text="Closing this window keeps the agent running in the tray.").grid(pady=(12, 0))

    def show(*_):
        root.after(0, root.deiconify)

    def pause(icon, item):
        agent.paused = not agent.paused

    def quit_app(icon, item):
        agent.running = False
        icon.stop()
        root.after(0, root.destroy)

    icon = pystray.Icon("qrprint", icon_image("#dc2626"), "QR Print Agent", pystray.Menu(
        pystray.MenuItem("Settings / change printer", show, default=True),
        pystray.MenuItem("Pause printing", pause, checked=lambda _: agent.paused),
        pystray.MenuItem("Quit", quit_app)))

    def watch():
        last = None
        import time
        while agent.running:
            state = agent.online and not agent.paused
            if state != last:
                icon.icon = icon_image("#16a34a" if state else "#dc2626")
                last = state
            time.sleep(2)

    root.protocol("WM_DELETE_WINDOW", root.withdraw)
    if config.get_token() and s.get("bw"):
        root.withdraw()
    icon.run_detached()
    threading.Thread(target=watch, daemon=True).start()
    agent.start()
    root.mainloop()
