"""App entry point: API routes plus the static frontend from ../web."""
import asyncio
from contextlib import asynccontextmanager
from urllib.parse import quote, urlparse

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import config
from .routers import admin, agent, platform, public, webhooks
from .services import cleanup

config.check()


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(cleanup.loop())
    yield
    task.cancel()


app = FastAPI(title="QR Print", lifespan=lifespan,
              docs_url=None if config.APP_ENV == "production" else "/docs", redoc_url=None,
              openapi_url=None if config.APP_ENV == "production" else "/openapi.json")


@app.middleware("http")
async def same_origin(request: Request, call_next):
    # Cookie-authenticated writes must come from our own pages (CSRF protection).
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD", "OPTIONS") and origin:
        if urlparse(origin).netloc != request.headers.get("host"):
            return JSONResponse({"detail": "Cross-origin request blocked"}, 403)
    resp = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Referrer-Policy"] = "same-origin"
    return resp


@app.get("/s/{slug}")
def qr_landing(slug: str):
    return RedirectResponse(f"/shop.html?slug={quote(slug)}", 302)


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/download/agent.zip")
def download_agent():
    path = config.ROOT / "agent.zip"
    if not path.is_file():
        raise HTTPException(404, "Agent package not found")
    return FileResponse(path, media_type="application/zip", filename="agent.zip")


for r in (public.router, admin.router, agent.router, platform.router, platform.setup_router, webhooks.router):
    app.include_router(r)

app.mount("/", StaticFiles(directory=config.ROOT / "web", html=True), name="web")
