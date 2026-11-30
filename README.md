<p align="center"><img src="frontend/public/unfold-logo.png" width="144" alt="UNFOLD logo"></p>

# UNFOLD

UNFOLD maps the imports in a repository so you can see how its files fit together. Start with a module, open a source file, and follow its dependencies. When you’re planning a change, use the impact view to find the files that depend on it.

[Quick start](#quick-start) · [Explore the sample](#explore-the-sample) · [How it works](#how-it-works) · [Configuration](#configuration)

## Quick start

You’ll need Git, Python 3.11+, Node.js 22.12+ and npm. The bundled sample and architecture graph work without an account or AI key.

Clone the project and start the FastAPI backend in one terminal. These commands use a macOS or Linux shell.

```bash
git clone https://github.com/laksh1711/Unfold.git UNFOLD
cd UNFOLD/backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```

In a second terminal, start the frontend from the repository root.

```bash
cd frontend
npm ci
npm run dev
```

Open [UNFOLD](http://localhost:5173). Vite forwards local API requests to port 8000. You can also inspect the endpoints in the [interactive API docs](http://127.0.0.1:8000/docs).

## Explore the sample

1. Select **Load HelixBoard sample** on the upload page. HelixBoard is a small task manager with a React frontend and a Python API.
2. Open **Overview** to see the modules, then select a module to switch to its **File graph**. The graph becomes available while UNFOLD finishes preparing source previews.
3. Find `backend/routes/tasks.py` and open its source. Follow the import of `services.task_service` to see where the route delegates task handling. Inspect the service’s dependents to see which files a service change could affect.
4. Open the dashboard for likely entry points, detected technologies and highly connected files. With Gemma configured, you can also generate a streaming architecture summary or ask a question about the code.

To explore your own code, upload a ZIP or paste a public GitHub repository URL. GitHub sign-in also lets you select accessible repositories from your account.

## How it works

```mermaid
flowchart LR
    Input["ZIP, GitHub or sample"] --> Scan["Scan and classify files"]
    Scan --> Resolve["Parse and resolve imports"]
    Resolve --> Graph["Build file and module graphs"]
    Graph --> UI["Explore in the browser"]
    Resolve -.-> Context["Selected repository context"]
    Context -.-> AI["Optional Gemma summaries and chat"]
```

The graph represents relationships UNFOLD can infer from source. Python analysis uses the AST to find imports, functions, classes and entry-point guards. JavaScript and TypeScript analysis recognizes ES module imports, re-exports, CommonJS calls and literal dynamic imports. JSON, HTML, CSS, SCSS and Markdown contribute to the repository inventory. Imports whose targets are computed at runtime can be absent from the graph.

| Source | What lives there |
| --- | --- |
| [Frontend](frontend/src) | React and TypeScript views, XYFlow graphs, Dagre layout and the Monaco source viewer |
| [Analyzers](backend/app/analyzers) | File classification, import resolution, graph construction and syllabus generation |
| [API routes](backend/app/routes) | Repository imports, graph queries, file details, impact analysis and sign-in |
| [AI integration](backend/app/ai) | Repository context selection and calls to Google-hosted Gemma |
| [HelixBoard sample](backend/sample-repository) | The project used in the walkthrough |

## Configuration

The defaults support local exploration. See the [backend settings example](backend/.env.example) and [frontend settings example](frontend/.env.example) for available options.

| To enable | Configuration |
| --- | --- |
| AI summaries and chat | Set `GEMINI_API_KEY` in `backend/.env` and restart the backend. AI requests send selected repository context to Google. |
| Persistent repository state | Set `DATABASE_URL` and run `python -m app.migrate` from the backend directory. With the local default, repository metadata lives in memory and resets on restart. Vercel deployments can store source files in private Blob storage. |
| A separately hosted API | Set `VITE_API_BASE_URL` in `frontend/.env` and add the frontend origin to the backend’s `CORS_ORIGINS`. Leave the API base empty for the local proxy or a same-origin deployment. |
| GitHub URL imports | Allow outbound HTTPS to `api.github.com` and `codeload.github.com`. The per-request timeout is configurable with `GITHUB_REQUEST_TIMEOUT_SECONDS`. |

### Optional sign-in

Register the callback for each provider you enable, add the corresponding credentials to `backend/.env`, and restart the backend.

| Provider | Local callback with the Vite proxy | Backend variables |
| --- | --- | --- |
| Google | `http://localhost:5173/api/auth/google/callback` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| GitHub | `http://localhost:5173/api/auth/github/callback` | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |

Signed-in analyses belong to the importing account. Guest imports use a shared guest workspace. GitHub requests the `repo` scope for private repository access, subject to organization policies.

For production, set `APP_ORIGIN` to the public HTTPS frontend origin and update the registered callbacks. If browsers reach the backend on a separate origin, set `OAUTH_API_ORIGIN` to that origin and register its callbacks. Use same-site hosting for session cookies.

## Contributing

When opening a pull request, describe the behavior you changed and how you verified it. Run the backend tests from `backend/` with the virtual environment active, and the frontend checks from `frontend/`.

| Check | Command |
| --- | --- |
| Backend tests | `python -m unittest discover -s tests` |
| Frontend lint | `npm run lint` |
| Frontend production build | `npm run build` |

Roadmap items include additional language analyzers, broader import resolution, function-level relationships, architecture comparisons, exportable reports, and expanded testing and security validation.

## Contributors

| Contributor | Focus |
| --- | --- |
| [Aditya Chaudhari](https://github.com/Adihtya) | Database and data modeling |
| [Devdatta Rane](https://github.com/DevdattaRane) | Backend and analysis engine |
| [Laksh Patil](https://github.com/laksh1711) | Frontend and user experience |

## License

The repository currently has no license file.
