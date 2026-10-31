# Unfold

Unfold turns a source repository into an interactive architecture map. Upload a ZIP archive or import a public GitHub repository to inspect its file tree, statically detected imports, likely entry points, module overview, and repository-specific learning roadmap. Ask hosted Gemma questions about the repository when an API key is configured.

## Features

- ZIP upload and public GitHub repository import with configurable archive, file, and extraction limits; includes a bundled HelixBoard demo.
- Python AST analysis and JavaScript/TypeScript import discovery.
- File-level dependency graph and directory-level overview.
- Search, category filters, node details, impact analysis, and read-only source explorer.
- Repository dashboard and an onboarding roadmap derived from analyzed files.
- Optional Gemma summaries and repository-aware streaming chat.

## Architecture

```text
Browser (React + TypeScript + Vite)
             │ /api requests
             ▼
FastAPI ─ ZIP extraction ─ Scanner ─ Python/JS analysis ─ Graph builder
   │
   └─ Relevant, secret-filtered context ─ Google hosted Gemma API (optional)
```

Static analysis determines file metadata and import relationships. AI explanations are generated from selected repository context; they do not establish runtime execution order. When AI is used, relevant repository snippets and metadata are sent to Google's hosted Gemma API. Unfold does not run Gemma locally.

## Requirements

- Node.js and npm for the frontend.
- Python 3.11 or newer for the backend.
- A Google AI Studio API key is optional; upload, static analysis, and graph exploration work without it.

## Run locally

In one terminal, create and activate a Python environment, then install the backend dependencies:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Set `GEMINI_API_KEY` in `backend/.env` to enable Gemma summaries and chat. `GEMMA_MODEL` defaults to `gemma-4-26b-a4b-it`.

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). Vite proxies `/api` requests to the local FastAPI server. The API health check is at `http://127.0.0.1:8000/api/health`.

## Configuration

Backend settings are read from environment variables or `backend/.env`:

| Variable | Default | Description |
|---|---:|---|
| `GEMINI_API_KEY` | empty | Google AI Studio key for hosted Gemma |
| `GEMMA_MODEL` | `gemma-4-26b-a4b-it` | Hosted Gemma model identifier |
| `MAX_UPLOAD_MB` | `50` | Maximum compressed ZIP upload |
| `MAX_FILES` | `5000` | Maximum analyzed repository files |
| `MAX_FILE_SIZE_MB` | `2` | Maximum individual extracted file size |
| `MAX_EXTRACTED_MB` | `500` | Maximum total extracted archive size |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed browser origins |
| `HOST` / `PORT` | `127.0.0.1` / `8000` | Backend bind address |

Uploaded repositories and in-memory analysis state are session-local and temporary. Deleting a repository removes its extracted files. This MVP does not provide durable storage or authentication.

## Analysis coverage and limitations

- Python imports, symbols, classes, inheritance, and `__main__` guards are parsed with Python's AST.
- JavaScript and TypeScript import/re-export, CommonJS `require`, and literal dynamic imports are discovered with lightweight static parsing. This is not a full language parser.
- Relative imports that resolve to an included repository file become graph edges. External and unresolved dependencies are reported separately.
- GitHub import currently supports public HTTPS repository URLs only. The backend downloads GitHub's archive and sends it through the same safe ZIP extraction, scanner, analyzer, and graph-building pipeline used for ZIP uploads. Private repositories are not supported.
- Supported repository files include Python, JavaScript/TypeScript, JSON, CSS/SCSS, HTML, and Markdown. Dependency analysis focuses on Python, JavaScript, and TypeScript.
- Line counts include non-blank physical lines; comment lines count.
- Runtime call order, reflection, generated code, and dynamic module resolution cannot be proven from these static relationships.
- AI features require network access and a configured Google API key. Only the retrieved context is sent for each request; secret-bearing files are skipped and detected secret patterns are redacted.

## API

The API is served under `/api`. Interactive API documentation is available at `/docs` while the backend is running. Main routes include:

- `POST /api/repositories/upload` and `POST /api/repositories/sample`
- `POST /api/repositories/import-github` with `{"url":"https://github.com/owner/repository"}`
- `GET /api/repositories` and `DELETE /api/repositories/{repository_id}`
- `GET /api/repositories/{repository_id}/analysis`
- `GET /api/repositories/{repository_id}/graph?mode=files|overview`
- `GET /api/repositories/{repository_id}/files`
- `POST /api/repositories/{repository_id}/chat`
- `POST /api/repositories/{repository_id}/impact`

## Development checks

```bash
cd frontend && npm run build
cd backend && .venv/bin/python -m compileall -q app
```

## Contributing

Keep static facts distinct from AI-generated interpretation, avoid fabricated graph edges, and preserve Unfold's graph-first dark interface. Please include focused validation for analyzer, upload, or UI behavior changes.

## License

No license has been selected yet. Add a license before redistributing this project.
