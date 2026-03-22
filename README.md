# Nexla

Nexla is a React + FastAPI dashboard for public LeRobot datasets.

It reads public dataset information from Hugging Face and renders:

- dataset metadata and links
- file and storage summaries
- feature distributions
- record lookup and record detail context
- video stream previews

## Run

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

## Development

Backend:

```bash
.venv/bin/python main.py
```

Frontend dev server:

```bash
cd frontend
npm run dev
```

The Vite dev server proxies `/api` and `/health` to `http://127.0.0.1:3000`.

## Structure

- `backend/`: FastAPI backend package
- `frontend/`: React + Vite frontend
- `algorithms/`: pure transformation and matching logic
- `docs/`: architecture and project documentation
- `main.py`: root startup entrypoint

More detail: [docs/architecture.md](docs/architecture.md)

## API

- `GET /health`: backend health check
- `GET /api/bootstrap`: frontend bootstrap config
- `GET /api/suggest?query=...`: dataset suggestions
- `GET /api/dataset?dataset=owner/name`: dashboard payload
- `GET /api/videos?dataset=owner/name`: video preview payload
- `GET /api/records?dataset=owner/name`: record index payload
- `GET /api/record?dataset=owner/name&record_key=...`: record detail payload
- `GET /api/operators`: registered operator specs
