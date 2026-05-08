from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import REPO_ROOT, ensure_dirs
from app.routers import audio, edit, generate, library, projects


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_dirs()
    yield


app = FastAPI(title="11labs Canvas", lifespan=lifespan)

# CORS only matters in dev: vite serves on :5173 and proxies /api to :8000.
# In prod the built SPA is served from this same origin, so CORS is unused.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(projects.router)
app.include_router(library.router)
app.include_router(generate.router)
app.include_router(audio.router)
app.include_router(edit.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


# --- prod: serve the built SPA from the same origin ---
# `frontend/dist` is produced by `npm run build`. If absent (dev), this is a no-op
# and you should run `vite` separately on :5173 (it proxies /api back to :8000).
# Mounted last so all /api routes above take precedence.
_DIST_DIR = REPO_ROOT / "frontend" / "dist"
if _DIST_DIR.is_dir():
    app.mount(
        "/",
        StaticFiles(directory=_DIST_DIR, html=True),
        name="spa",
    )
