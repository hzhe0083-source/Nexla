# Nexla

Nexla is a React + FastAPI dashboard for public LeRobot datasets.

It reads public dataset information from Hugging Face and renders:

- dataset metadata and links
- file and storage summaries
- feature distributions
- record lookup and record detail context
- video stream previews

## Run

There are two supported ways to run the project:

- one-command local run: `uv run run.py`
- production-like local run: build the frontend first, then let FastAPI serve the built SPA
- development mode: run the backend and Vite dev server separately

### One-Command Run

From the repository root:

```bash
uv run run.py
```

This launcher will:

- install frontend dependencies when needed
- rebuild the frontend when the build output is missing or stale
- start the FastAPI app on `http://127.0.0.1:3000/`

### Production-Like Local Run

Install backend dependencies:

```bash
uv venv .venv
uv pip install --python .venv/bin/python -r requirements.txt
```

Install and build the frontend:

```bash
cd frontend
npm install
npm run build
cd ..
```

Start the app from the repository root:

```bash
.venv/bin/python main.py
```

Open `http://127.0.0.1:3000/`.

### Development Mode

Run the backend in one terminal:

```bash
.venv/bin/python main.py
```

Run the frontend dev server in another terminal:

```bash
cd frontend
npm run dev
```

Open `http://127.0.0.1:5173/`.

The Vite dev server proxies `/api` and `/health` to `http://127.0.0.1:3000`, so both processes need to be running in development mode.

## Structure

- `backend/`: FastAPI backend package
- `frontend/`: React + Vite frontend
- `algorithms/`: pure transformation and matching logic
- `docs/`: architecture and project documentation
- `main.py`: root startup entrypoint

More detail: [docs/architecture.md](docs/architecture.md), [docs/data-flow.md](docs/data-flow.md)

## API

- `GET /health`: backend health check
- `GET /api/bootstrap`: frontend bootstrap config
- `GET /api/suggest?query=...`: dataset suggestions
- `GET /api/dataset?dataset=owner/name`: dashboard payload
- `GET /api/videos?dataset=owner/name`: video preview payload
- `GET /api/records?dataset=owner/name`: record index payload
- `GET /api/record?dataset=owner/name&record_key=...`: record detail payload
- `GET /api/operators`: registered operator specs
