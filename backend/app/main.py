from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .api.router import api_router
from .core.config import APP_TITLE
from .operators.registry import build_operator_registry

REPO_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST_DIR = REPO_ROOT / "frontend" / "dist"
FRONTEND_ASSETS_DIR = FRONTEND_DIST_DIR / "assets"
FRONTEND_INDEX_PATH = FRONTEND_DIST_DIR / "index.html"


def create_app() -> FastAPI:
    app = FastAPI(title=APP_TITLE)
    app.state.operator_registry = build_operator_registry()

    app.include_router(api_router, prefix="/api")

    if FRONTEND_ASSETS_DIR.exists():
        app.mount(
            "/assets",
            StaticFiles(directory=FRONTEND_ASSETS_DIR),
            name="assets",
        )

    @app.get("/health")
    def healthcheck() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith("api"):
            raise HTTPException(status_code=404, detail="API route not found")
        if not FRONTEND_INDEX_PATH.exists():
            raise HTTPException(
                status_code=503,
                detail="Frontend build not found. Run `npm install` and `npm run build` in `frontend/`.",
            )
        return FileResponse(FRONTEND_INDEX_PATH)

    return app


app = create_app()
