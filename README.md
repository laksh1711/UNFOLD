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
Browser (React + TypeScript + Vite) ── direct private ZIP upload ──► Vercel Blob
                 │ same-origin /api requests                         ▲
                 ▼                                                   │
        FastAPI on Vercel ── PostgreSQL (Neon)         Blob token service
                 │
                 ├─ ZIP extraction ─ Scanner ─ Python/JS analysis ─ Graph builder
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
uvicorn app.main:app --reload --reload-dir app --host 127.0.0.1 --port 8000
```

Restricting reload to `app` prevents Uvicorn from watching `backend/storage`, where uploaded and sample repositories are extracted. Watching that directory can restart the backend as files are copied; because repository metadata is held in memory, the restart makes the new repository appear not found.

Set `GEMINI_API_KEY` in `backend/.env` to enable Gemma summaries and chat. `GEMMA_MODEL` defaults to `gemma-4-26b-a4b-it`.

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). Vite proxies `/api` requests to the local FastAPI server. The API health check is at `http://127.0.0.1:8000/api/health`.

## Deploy a Vercel Preview

The root `vercel.json` defines three services:

- `frontend` builds the Vite application and receives the final `/(.*)` rewrite.
- `backend` runs FastAPI and receives `/api/(.*)`.
- `blob-upload` handles only the `/api/blob-upload` upload-token exchange. The actual ZIP bytes are uploaded directly from the browser to private Vercel Blob storage and do not pass through a Vercel Function request body.

The rewrite keeps the original path, so FastAPI still receives `/api/...`, and the Blob token service receives `/api/blob-upload`. The API and frontend share an origin in a Vercel deployment; leave `VITE_API_BASE_URL` empty. Set `VITE_BLOB_UPLOAD_URL=/api/blob-upload` on the `frontend` service for Preview builds. Do not configure frontend API keys or storage tokens.

For **Preview only**, connect a Neon PostgreSQL database and a private Vercel Blob store. Configure these variables on the relevant services in the Preview environment:

| Variable | Service(s) | Purpose |
|---|---|---|
| `DATABASE_URL` | `backend` | Neon connection string; use the pooled URL for the serverless runtime |
| `DATABASE_POOL_MAX_SIZE` | `backend` | Per-instance PostgreSQL pool ceiling; defaults to `1` |
| `BLOB_READ_WRITE_TOKEN` | `backend`, `blob-upload` | Server-side Vercel Blob access; keep secret and never expose as a `VITE_` variable |
| `MAX_UPLOAD_MB` | `backend`, `blob-upload` | Must match on both services; defaults to `200` |
| `VITE_BLOB_UPLOAD_URL` | `frontend` | Set to `/api/blob-upload` at frontend build time |
| `GEMINI_API_KEY` | `backend` | Optional Google AI Studio key for Gemma summaries/chat |

Set these variables for Preview, not Production, while validating the deployment. `VERCEL`/`VERCEL_ENV` are provided by Vercel and should not be set manually. `CORS_ORIGINS` is for local development; same-origin Vercel API requests do not need a separate frontend origin.

Apply the versioned schema migration to the Preview database before using the app:

```bash
cd backend
python -m app.migrate
```

Run this with `DATABASE_URL` set to the Preview Neon database and the backend dependencies installed. The migration creates `repositories`, `repository_metadata`, `analysis_results`, `repository_files`, `processing_jobs`, and `schema_migrations`. The app deliberately fails health checks on Vercel if the database is not configured or its schema is unavailable; it does not fall back to process-local memory there.

**Preview upload security warning:** This project does not have user authentication. As explicitly chosen for this Preview implementation, the Blob token endpoint is unauthenticated. Anyone able to reach it can request an upload token for an allowed ZIP up to the configured size, potentially consuming Blob storage and incurring cost. Keep Preview access restricted with Vercel Deployment Protection and do not expose this setup as a public production upload service until authentication, authorization, and abuse controls are added.

## Configuration

Backend settings are read from environment variables or `backend/.env`:

| Variable | Default | Description |
|---|---:|---|
| `GEMINI_API_KEY` | empty | Google AI Studio key for hosted Gemma |
| `GEMMA_MODEL` | `gemma-4-26b-a4b-it` | Hosted Gemma model identifier |
| `GEMMA_REQUEST_TIMEOUT_SECONDS` | `60` | Timeout for a Google GenAI request; chat also has a 75-second browser-side timeout |
| `MAX_UPLOAD_MB` | `200` | Maximum compressed ZIP upload and GitHub archive download |
| `MAX_FILES` | `15000` | Maximum included repository files |
| `MAX_FILE_SIZE_MB` | `20` | Maximum individual included text file |
| `MAX_EXTRACTED_MB` | `500` | Maximum total extracted archive size |
| `GITHUB_REQUEST_TIMEOUT_SECONDS` | `120` | GitHub archive connection/read timeout |
| `MAX_CONCURRENT_ANALYSES` | `1` | In-process analysis concurrency limit |
| `STORAGE_DIR` | `backend/storage` locally; `/tmp/unfold-storage` on Vercel | Temporary upload/extraction workspace; Vercel storage is ephemeral |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed browser origins |
| `HOST` / `PORT` | `127.0.0.1` / `8000` | Backend bind address |
| `DATABASE_URL` | empty locally; required on Vercel | PostgreSQL connection string for durable repository metadata and analysis results |
| `DATABASE_POOL_MAX_SIZE` | `1` | Maximum connections in this backend instance's pool |

Application limits are configurable and are not guarantees of the hosting plan. The upload route streams and enforces the compressed-file limit; an ASGI middleware also caps the multipart request body at that limit plus 1 MiB for form overhead. ZIP archives are capped at three entries per `MAX_FILES` (including directory entries), and included source/config files above `MAX_FILE_SIZE_MB` receive HTTP 413. ZIP entries are extracted in bounded chunks with path and total-extracted-size checks. Binary/media files, generated bundles, lockfiles, and common dependency/build/cache directories are excluded. Source contents are read one file at a time for static parsing and fetched from disk only when a file is opened or selected as Gemma context.

On Vercel, successful source files are stored in private Blob shards and repository metadata/analysis are stored in PostgreSQL; extracted working files live only in the function's temporary filesystem. Reanalysis restores the source shards to temporary storage. The regular multipart ZIP endpoint remains available for local development; Vercel's configured frontend uses direct-to-Blob uploads to avoid the function request/response body limit (currently 4.5 MB).

The configured 200 MiB compressed archive, 500 MiB extracted repository, 20 MiB per-file, and 15,000-file limits are application ceilings, **not verified Vercel capacity guarantees**. Vercel Function memory, execution duration, temporary disk, Blob limits, and database connection limits depend on the project plan and runtime configuration. Extraction and analysis still happen in the FastAPI function; a 500 MiB repository may exceed available temporary storage, memory, or execution time. Test against the selected Preview plan and lower the limits if needed. No claim is made that the maximum-size repository currently succeeds on Vercel.

Processing status is persisted in PostgreSQL, but analysis is still run with FastAPI background tasks in the request's function invocation; it is not a durable queue. If Vercel terminates an invocation before analysis finishes, a job can remain in a processing state and will need recovery/retry support. GitHub archive connection/read operations use `GITHUB_REQUEST_TIMEOUT_SECONDS`; no independent end-to-end analysis timeout or automatic interrupted-job recovery is implemented yet.

## Analysis coverage and limitations

- Python imports, symbols, classes, inheritance, and `__main__` guards are parsed with Python's AST.
- JavaScript and TypeScript import/re-export, CommonJS `require`, and literal dynamic imports are discovered with lightweight static parsing. This is not a full language parser.
- Relative imports that resolve to an included repository file become graph edges. External and unresolved dependencies are reported separately.
- GitHub import currently supports public HTTPS repository URLs only. The FastAPI backend downloads GitHub's archive directly and sends it through the same safe ZIP extraction, scanner, analyzer, and graph-building pipeline used for ZIP uploads. Private repositories are not supported; GitHub's unauthenticated API cannot distinguish a nonexistent repository from a private/inaccessible one on a 404 response.
- Scanning includes common source and project-configuration text files; dependency graph parsing focuses on Python, JavaScript, and TypeScript.
- Line counts include non-blank physical lines; comment lines count.
- Runtime call order, reflection, generated code, and dynamic module resolution cannot be proven from these static relationships.
- AI features require network access and a configured Google API key. Only the retrieved context is sent for each request; secret-bearing files are skipped and detected secret patterns are redacted.

## API

The API is served under `/api`. Interactive API documentation is available at `/docs` while the backend is running. Main routes include:

- `POST /api/repositories/upload`, `POST /api/repositories/upload/blob`, and `POST /api/repositories/sample`
- `POST /api/blob-upload` for the Vercel Blob client-token exchange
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
