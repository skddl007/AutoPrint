"""App entry point: API routes plus optional static frontend from ../frontend/dist."""
import asyncio
from contextlib import asynccontextmanager
from urllib.parse import quote, urlsplit

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse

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


_ALLOWED_ORIGIN_SET = {o.lower() for o in config.ALLOWED_ORIGINS}


@app.middleware("http")
async def same_origin(request: Request, call_next):
    # Cookie-authenticated writes must come from our own frontend origin(s) (CSRF protection).
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD", "OPTIONS") and origin:
        parsed = urlsplit(origin)
        origin_norm = f"{parsed.scheme}://{parsed.netloc}".lower() if parsed.scheme and parsed.netloc else ""
        if parsed.netloc != request.headers.get("host") and origin_norm not in _ALLOWED_ORIGIN_SET:
            return JSONResponse({"detail": "Cross-origin request blocked"}, 403)
    resp = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Referrer-Policy"] = (
        "strict-origin-when-cross-origin" if config.CROSS_ORIGIN_FRONTEND else "same-origin"
    )
    return resp


if config.ALLOWED_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Tracking-Token", "Authorization"],
    )


@app.get("/s/{slug}")
def qr_landing(slug: str):
    return RedirectResponse(config.frontend_url(f"shop.html?slug={quote(slug)}"), 302)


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

_FRONTEND_DIST = (config.ROOT / "frontend" / "dist").resolve()
_SERVE_FRONTEND = config.SERVE_FRONTEND == "true" or (
    config.SERVE_FRONTEND == "auto" and (_FRONTEND_DIST / "index.html").is_file()
)


if _SERVE_FRONTEND:
    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_frontend(full_path: str):
        if full_path.startswith(("public/", "webhooks/", "agent/", "api/")):
            raise HTTPException(404, "Not found")
        if not (_FRONTEND_DIST / "index.html").is_file():
            raise HTTPException(503, "Frontend build not found. Run 'npm run build' in frontend/.")
        if full_path:
            candidate = (_FRONTEND_DIST / full_path).resolve()
            if candidate.is_relative_to(_FRONTEND_DIST) and candidate.is_file():
                return FileResponse(candidate)
        return FileResponse(_FRONTEND_DIST / "index.html")
else:
    @app.get("/", include_in_schema=False)
    def api_root():
        return {"ok": True, "service": "qr-print-api", "frontend_url": config.FRONTEND_URL}
