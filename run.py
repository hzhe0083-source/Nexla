# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "fastapi>=0.115,<1.0",
#   "httpx>=0.28,<1.0",
#   "pyarrow>=23,<24",
#   "uvicorn>=0.30,<1.0",
# ]
# ///

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parent
FRONTEND_DIR = REPO_ROOT / "frontend"
FRONTEND_SRC_DIR = FRONTEND_DIR / "src"
FRONTEND_DIST_DIR = FRONTEND_DIR / "dist"
FRONTEND_DIST_INDEX = FRONTEND_DIST_DIR / "index.html"
NODE_MODULES_DIR = FRONTEND_DIR / "node_modules"
PACKAGE_JSON = FRONTEND_DIR / "package.json"
PACKAGE_LOCK = FRONTEND_DIR / "package-lock.json"
NODE_MODULES_LOCK = NODE_MODULES_DIR / ".package-lock.json"
VITE_CONFIG = FRONTEND_DIR / "vite.config.js"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="One-command launcher for Nexla.",
    )
    parser.add_argument(
        "--host",
        default=os.getenv("NEXLA_HOST", "127.0.0.1"),
        help="Host for the FastAPI server. Default: 127.0.0.1",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=int(os.getenv("NEXLA_PORT", "3000")),
        help="Port for the FastAPI server. Default: 3000",
    )
    parser.add_argument(
        "--skip-install",
        action="store_true",
        help="Skip npm dependency installation checks.",
    )
    parser.add_argument(
        "--skip-build",
        action="store_true",
        help="Skip frontend build checks.",
    )
    parser.add_argument(
        "--rebuild",
        action="store_true",
        help="Force a fresh frontend build before starting the backend.",
    )
    return parser.parse_args()


def log(message: str) -> None:
    print(f"[Nexla] {message}", flush=True)


def require_executable(name: str) -> None:
    if shutil.which(name):
        return
    raise SystemExit(
        f"Missing required command: `{name}`. Please install it and run `uv run run.py` again."
    )


def run_command(command: list[str], *, cwd: Path) -> None:
    log(f"Running: {' '.join(command)}")
    try:
        subprocess.run(command, cwd=cwd, check=True)
    except subprocess.CalledProcessError as exc:
        raise SystemExit(exc.returncode) from exc


def path_mtime(path: Path) -> float:
    if not path.exists():
        return 0.0

    if path.is_file():
        return path.stat().st_mtime

    newest = 0.0
    for candidate in path.rglob("*"):
        if candidate.is_file():
            newest = max(newest, candidate.stat().st_mtime)
    return newest


def frontend_dependencies_are_stale() -> bool:
    if not NODE_MODULES_DIR.exists():
        return True
    if NODE_MODULES_LOCK.exists():
        return path_mtime(PACKAGE_LOCK) > path_mtime(NODE_MODULES_LOCK)
    return True


def frontend_build_is_stale() -> bool:
    if not FRONTEND_DIST_INDEX.exists():
        return True

    source_mtime = max(
        path_mtime(FRONTEND_SRC_DIR),
        path_mtime(FRONTEND_DIR / "index.html"),
        path_mtime(PACKAGE_JSON),
        path_mtime(PACKAGE_LOCK),
        path_mtime(VITE_CONFIG),
    )
    dist_mtime = path_mtime(FRONTEND_DIST_DIR)
    return source_mtime > dist_mtime


def ensure_frontend_ready(args: argparse.Namespace) -> None:
    require_executable("npm")

    if not args.skip_install and frontend_dependencies_are_stale():
        log("Installing frontend dependencies...")
        run_command(["npm", "install"], cwd=FRONTEND_DIR)
    elif not args.skip_install:
        log("Frontend dependencies are up to date.")

    if args.skip_build:
        log("Skipping frontend build check.")
        return

    if args.rebuild or frontend_build_is_stale():
        if args.rebuild:
            log("Forcing frontend rebuild...")
        else:
            log("Frontend build is missing or stale. Rebuilding...")
        run_command(["npm", "run", "build"], cwd=FRONTEND_DIR)
    else:
        log("Frontend build is up to date.")


def start_backend(host: str, port: int) -> None:
    from backend.app.main import app
    import uvicorn

    log(f"Starting Nexla at http://{host}:{port}/")
    uvicorn.run(app, host=host, port=port, reload=False)


def main() -> None:
    args = parse_args()
    os.chdir(REPO_ROOT)
    ensure_frontend_ready(args)
    start_backend(args.host, args.port)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        log("Shutting down.")
        sys.exit(0)
