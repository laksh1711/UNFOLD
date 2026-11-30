
<div align="center">

<img src="https://capsule-render.vercel.app/api?type=venom&height=240&text=UNFOLD&fontSize=90&fontColor=A78BFA&stroke=60A5FA&strokeWidth=1&animation=fadeIn&desc=Understand%20the%20code.%20See%20the%20connections.&descSize=17&descColor=9294A3&descAlignY=76&color=0:090A0D,100:191A22" width="100%" alt="UNFOLD"/>

<br/>

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=17&duration=3000&pause=1000&color=A78BFA&center=true&vCenter=true&width=650&lines=Explore+the+architecture.;Visualize+the+dependencies.;Understand+the+codebase.;Unfold+the+complexity." alt="UNFOLD typing animation"/>

<br/>

<img src="https://img.shields.io/badge/PROJECT-UNFOLD-A78BFA?style=for-the-badge&labelColor=101116" />
<img src="https://img.shields.io/badge/PYTHON-3.11+-60A5FA?style=for-the-badge&logo=python&logoColor=white&labelColor=101116" />
<img src="https://img.shields.io/badge/REACT-19-67E8F9?style=for-the-badge&logo=react&logoColor=black&labelColor=101116" />
<img src="https://img.shields.io/badge/FASTAPI-API-34D399?style=for-the-badge&logo=fastapi&logoColor=white&labelColor=101116" />

<h3>TURN COMPLEX CODEBASES INTO CLEAR ARCHITECTURE.</h3>

<p>
<b>UNFOLD</b> is an interactive code intelligence platform that transforms unfamiliar repositories into visual architecture maps.
Explore dependencies, understand project structure, and investigate code relationships — all in one place.
</p>

<br/>

<a href="#-features">
<img src="https://img.shields.io/badge/EXPLORE_FEATURES-A78BFA?style=for-the-badge&labelColor=101116"/>
</a>
&nbsp;
<a href="#-getting-started">
<img src="https://img.shields.io/badge/GET_STARTED-60A5FA?style=for-the-badge&labelColor=101116"/>
</a>

<br/><br/>
<p align="center">
  <sub>UNFOLD — Repository intelligence and interactive architecture visualization.</sub>
</p>

</div>

---

<div align="center">

## THE IDEA

### Code is complex. Understanding it shouldn't be.

</div>

A new developer entering an unfamiliar repository often faces hundreds of files, hidden dependencies, interconnected modules, and undocumented architecture.

Understanding how everything fits together takes time.

**UNFOLD changes the way developers explore codebases.**

Instead of manually navigating file after file, UNFOLD analyzes the repository and creates an interactive representation of its structure and relationships.

<br/>

<div align="center">

| TRADITIONAL APPROACH | WITH UNFOLD |
|:---:|:---:|
| Manually explore files | Visual architecture exploration |
| Search imports individually | Discover dependency relationships |
| Guess the impact of changes | Inspect import-based impact |
| Read everything manually | AI-assisted code explanations |

</div>

---

<h2 align="center">✦ FEATURES</h2>

<div align="center">

### <img src="https://img.shields.io/badge/01-REPOSITORY_INTELLIGENCE-A78BFA?style=flat-square&labelColor=14151B"/>

<p>Turn an unfamiliar repository into structured information.</p>

</div>

- ZIP-based repository upload.
- Import public repositories from GitHub URLs.
- Automated file scanning and classification.
- Programming language and framework detection.
- Entry-point identification.
- Repository statistics and analysis overview.

<br/>

<div align="center">

### <img src="https://img.shields.io/badge/02-INTERACTIVE_ARCHITECTURE_GRAPH-60A5FA?style=flat-square&labelColor=14151B"/>

<p>See how different parts of your codebase connect.</p>

</div>

- File-level dependency visualization.
- Directory-level architecture overview.
- Interactive graph nodes.
- File category filters.
- Node details and dependency exploration.

</p>
<br/>

<div align="center">

### <img src="https://img.shields.io/badge/03-DEPENDENCY_&_IMPACT_ANALYSIS-67E8F9?style=flat-square&labelColor=14151B"/>

<p>Explore the relationships behind your source code.</p>

</div>

- Discover internal imports.
- Inspect direct dependencies.
- Identify direct dependents.
- Explore indirect dependents.
- Investigate potential change impact.

<br/>

<div align="center">

### <img src="https://img.shields.io/badge/04-AI_POWERED_CODE_UNDERSTANDING-34D399?style=flat-square&labelColor=14151B"/>

<p>Ask questions. Understand selected code. Explore architecture.</p>

</div>

Powered by an optional Google-hosted Gemma integration.

- Repository architecture summaries.
- Individual file explanations.
- Repository-aware conversational assistance.
- AI-assisted impact explanations.

<br/>

<div align="center">

### <img src="https://img.shields.io/badge/05-SOURCE_CODE_EXPLORER-FBBF24?style=flat-square&labelColor=14151B"/>

<p>Explore source files directly inside UNFOLD.</p>

</div>

- Read-only source exploration.
- File information and related context.
- Integrated code viewing experience.

<br/>

<div align="center">

### <img src="https://img.shields.io/badge/06-REPOSITORY_DASHBOARD-FB7185?style=flat-square&labelColor=14151B"/>

<p>Get a structured overview of your project.</p>

</div>

- Repository statistics.
- Language distribution.
- Framework and library information.
- Detected entry points.
- Graph statistics and analysis status.

---

<h2 align="center">✦ SYSTEM ARCHITECTURE</h2>

<div align="center">

### Behind the intelligence of UNFOLD.

<p>
A layered architecture connecting repository ingestion, static code analysis, dependency mapping, temporary data management, AI intelligence, and interactive visualization.
</p>

<img src="https://img.shields.io/badge/01-PRESENTATION-A78BFA?style=for-the-badge&labelColor=14151B"/>
<img src="https://img.shields.io/badge/02-APPLICATION-60A5FA?style=for-the-badge&labelColor=14151B"/>
<img src="https://img.shields.io/badge/03-ANALYSIS-67E8F9?style=for-the-badge&labelColor=14151B"/>
<img src="https://img.shields.io/badge/04-DATA-34D399?style=for-the-badge&labelColor=14151B"/>
<img src="https://img.shields.io/badge/05-AI-FBBF24?style=for-the-badge&labelColor=14151B"/>

</div>

### Architecture Overview

```mermaid
flowchart TB

    USER(["DEVELOPER"])

    subgraph FRONTEND["01  PRESENTATION LAYER"]
        direction TB
        UI["React + TypeScript"]

        subgraph VIEWS["USER INTERFACE"]
            direction LR
            DASH["Repository Dashboard"]
            GRAPH["Architecture Graph"]
            EXPLORER["Source Explorer"]
            CHAT["AI Chat Interface"]
        end

        UI --> DASH
        UI --> GRAPH
        UI --> EXPLORER
        UI --> CHAT
    end

    subgraph BACKEND["02  APPLICATION LAYER"]
        direction LR
        API["FastAPI REST API"]
        ROUTES["Repository & AI Routes"]
        SERVICES["Application Services"]

        API --> ROUTES
        ROUTES --> SERVICES
    end

    subgraph ENGINE["03  STATIC ANALYSIS ENGINE"]
        direction TB

        SCANNER["File Scanner & Classifier"]

        subgraph PARSERS["LANGUAGE ANALYZERS"]
            direction LR
            PY["Python AST Parser"]
            JS["JavaScript / TypeScript Parser"]
        end

        RESOLVER["Import Resolution"]
        BUILDER["Dependency Graph Builder"]
        RESULTS["Repository Analysis Results"]

        SCANNER --> PY
        SCANNER --> JS
        PY --> RESOLVER
        JS --> RESOLVER
        RESOLVER --> BUILDER
        BUILDER --> RESULTS
    end

    subgraph DATA["04  DATA LAYER"]
        direction LR
        FILES[("Extracted Repository Files")]
        STORE[("In-Memory Repository Store")]
        METADATA[("Graph & Repository Metadata")]

        FILES --> METADATA
        METADATA --> STORE
    end

    subgraph AI["05  OPTIONAL AI INTELLIGENCE"]
        direction LR
        CONTEXT["Relevant Code Context"]
        GEMMA["Google Hosted Gemma"]
        OUTPUT["Summaries · Chat · Explanations"]

        CONTEXT --> GEMMA
        GEMMA --> OUTPUT
    end

    USER --> UI
    UI <-->|"HTTP / JSON / SSE"| API
    SERVICES --> SCANNER
    SERVICES --> FILES
    RESULTS --> METADATA
    STORE --> API

    RESULTS -.->|"Selected code context"| CONTEXT
    OUTPUT -.->|"AI responses"| API

    classDef user fill:#191A22,stroke:#A78BFA,color:#E8E9F0,stroke-width:2px
    classDef frontend fill:#191A22,stroke:#A78BFA,color:#E8E9F0,stroke-width:1.5px
    classDef backend fill:#191A22,stroke:#60A5FA,color:#E8E9F0,stroke-width:1.5px
    classDef analysis fill:#191A22,stroke:#67E8F9,color:#E8E9F0,stroke-width:1.5px
    classDef data fill:#191A22,stroke:#34D399,color:#E8E9F0,stroke-width:1.5px
    classDef ai fill:#191A22,stroke:#FBBF24,color:#E8E9F0,stroke-width:1.5px

    class USER user
    class UI,DASH,GRAPH,EXPLORER,CHAT frontend
    class API,ROUTES,SERVICES backend
    class SCANNER,PY,JS,RESOLVER,BUILDER,RESULTS analysis
    class FILES,STORE,METADATA data
    class CONTEXT,GEMMA,OUTPUT ai

    style FRONTEND fill:#14151B,stroke:#A78BFA,color:#E8E9F0
    style BACKEND fill:#14151B,stroke:#60A5FA,color:#E8E9F0
    style ENGINE fill:#14151B,stroke:#67E8F9,color:#E8E9F0
    style DATA fill:#14151B,stroke:#34D399,color:#E8E9F0
    style AI fill:#14151B,stroke:#FBBF24,color:#E8E9F0
    style VIEWS fill:#101116,stroke:#292A35,color:#E8E9F0
    style PARSERS fill:#101116,stroke:#292A35,color:#E8E9F0
```

### Architecture Layers

<table>
  <tr>
    <td width="50%" valign="top">
      <h3><img src="https://img.shields.io/badge/01-PRESENTATION-A78BFA?style=flat-square" alt="01 Presentation" /></h3>
      <strong>React 19 + TypeScript + Vite</strong>
      <ul>
        <li>Repository dashboard and project overview</li>
        <li>Interactive architecture and dependency graph</li>
        <li>Source code explorer with syntax highlighting</li>
        <li>AI chat and explanation interface</li>
        <li>Repository analysis visualization</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3><img src="https://img.shields.io/badge/02-APPLICATION-60A5FA?style=flat-square" alt="02 Application" /></h3>
      <strong>Python + FastAPI</strong>
      <ul>
        <li>REST API endpoints and request validation</li>
        <li>Repository upload and lifecycle management</li>
        <li>Static analysis orchestration</li>
        <li>Graph and dependency data delivery</li>
        <li>Optional AI request coordination</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3><img src="https://img.shields.io/badge/03-ANALYSIS-67E8F9?style=flat-square" alt="03 Analysis" /></h3>
      <strong>Python Static Analysis Engine</strong>
      <ul>
        <li>Repository file scanning and filtering</li>
        <li>Python AST-based code parsing</li>
        <li>JavaScript and TypeScript import discovery</li>
        <li>Internal dependency resolution</li>
        <li>File-level relationship extraction</li>
        <li>Architecture graph construction</li>
        <li>Static dependency impact analysis</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3><img src="https://img.shields.io/badge/04-DATA-34D399?style=flat-square" alt="04 Data" /></h3>
      <strong>Repository Data Management</strong>
      <ul>
        <li>Extracted repository files</li>
        <li>Parsed code structures and metadata</li>
        <li>Dependency and graph representations</li>
        <li>Repository analysis results</li>
        <li>Temporary in-memory repository storage</li>
      </ul>
      <sub>Repository state is maintained in memory and is not persistent across backend restarts.</sub>
    </td>
  </tr>
</table>

<div align="center">

<h3><img src="https://img.shields.io/badge/05-OPTIONAL_AI_INTELLIGENCE-FBBF24?style=flat-square" alt="05 Optional AI Intelligence" /></h3>

<table>
  <tr>
    <td align="center">
      <strong>Relevant Repository Context</strong>
      <br />
      <sub>Selected code, analysis results and contextual information</sub>
    </td>
    <td align="center">→</td>
    <td align="center">
      <strong>Google Gen AI SDK</strong>
      <br />
      <sub>AI integration and model requests</sub>
    </td>
    <td align="center">→</td>
    <td align="center">
      <strong>Google-hosted Gemma</strong>
      <br />
      <sub>Hosted model inference</sub>
    </td>
  </tr>
</table>

**AI Capabilities**
<br /><br />

<img src="https://img.shields.io/badge/01-Repository_Summaries-FBBF24?style=flat-square" alt="Repository Summaries" />
<img src="https://img.shields.io/badge/02-Code_Explanations-FBBF24?style=flat-square" alt="Code Explanations" />
<img src="https://img.shields.io/badge/03-Conversational_AI-FBBF24?style=flat-square" alt="Conversational AI" />
<img src="https://img.shields.io/badge/04-Impact_Explanations-FBBF24?style=flat-square" alt="Impact Explanations" />

<br /><br />
<sub>AI processing is optional and operates through Google's hosted Gemma model using the Google Gen AI SDK. It complements the static analysis engine rather than replacing it.</sub>

</div>

### Data Flow

| Step | Processing Stage | Result |
|:---:|---|---|
| 01 | Repository Upload | ZIP archive received |
| 02 | Extraction & Scanning | Supported source files identified |
| 03 | Static Code Analysis | Parsed code structures and symbols |
| 04 | Dependency Resolution | Internal import relationships |
| 05 | Graph Construction | Repository architecture graph |
| 06 | API Delivery | Structured repository analysis |
| 07 | Graph Visualization | Interactive architecture map |
| 08 | Optional AI Processing | Context-aware natural-language explanations |

<div align="center">
  <img src="https://img.shields.io/badge/CORE_ENGINE-STATIC_ANALYSIS-A78BFA?style=for-the-badge&labelColor=14151B" alt="Core Engine: Static Analysis" />
  <img src="https://img.shields.io/badge/ARCHITECTURE-DEPENDENCY_GRAPH-60A5FA?style=for-the-badge&labelColor=14151B" alt="Architecture: Dependency Graph" />
  <img src="https://img.shields.io/badge/AI-GOOGLE_HOSTED_GEMMA-FBBF24?style=for-the-badge&labelColor=14151B" alt="AI: Google-hosted Gemma" />

  <br /><br />

  <sub>Core processing is driven by static code analysis. Optional AI requests use relevant repository context and Google's hosted Gemma model. Solid arrows represent the primary processing flow; optional AI processing is a separate, supplementary path.</sub>
</div>

<sub>Solid connections represent the primary processing flow. Dashed connections represent optional AI processing.</sub>
</div>

---

<h2 align="center">✦ TECHNOLOGY STACK</h2>

<div align="center">

### FRONTEND

<img src="https://skillicons.dev/icons?i=react,ts,vite,css" alt="Frontend technologies"/>

<br/><br/>

<img src="https://img.shields.io/badge/React_19-UI_Framework-60A5FA?style=flat-square&labelColor=14151B"/>
<img src="https://img.shields.io/badge/TypeScript-Type_Safety-60A5FA?style=flat-square&labelColor=14151B"/>
<img src="https://img.shields.io/badge/XYFlow-Graph_Visualization-A78BFA?style=flat-square&labelColor=14151B"/>
<img src="https://img.shields.io/badge/Dagre-Graph_Layout-A78BFA?style=flat-square&labelColor=14151B"/>
<img src="https://img.shields.io/badge/Zustand-State_Management-67E8F9?style=flat-square&labelColor=14151B"/>
<img src="https://img.shields.io/badge/Monaco-Code_Editor-67E8F9?style=flat-square&labelColor=14151B"/>
<img src="https://img.shields.io/badge/Framer_Motion-Animations-DB2777?style=flat-square&labelColor=14151B"/>

<br/><br/>

### BACKEND & ANALYSIS

<img src="https://skillicons.dev/icons?i=python,fastapi" alt="Backend technologies"/>

<br/><br/>

<img src="https://img.shields.io/badge/FastAPI-REST_API-34D399?style=flat-square&labelColor=14151B"/>
<img src="https://img.shields.io/badge/Python_AST-Static_Analysis-60A5FA?style=flat-square&labelColor=14151B"/>
<img src="https://img.shields.io/badge/Pydantic-Validation-A78BFA?style=flat-square&labelColor=14151B"/>
<img src="https://img.shields.io/badge/Uvicorn-ASGI_Server-34D399?style=flat-square&labelColor=14151B"/>

<br/><br/>

### AI INTEGRATION

<img src="https://img.shields.io/badge/Google_Gen_AI-SDK-FBBF24?style=flat-square&labelColor=14151B"/>
<img src="https://img.shields.io/badge/Gemma-Hosted_AI_Model-FBBF24?style=flat-square&labelColor=14151B"/>

</div>

---

<h2 align="center">✦ PROJECT STRUCTURE</h2>

```text
UNFOLD/
│
├── backend/
│   ├── app/
│   │   ├── ai/
│   │   │   ├── context.py
│   │   │   └── gemma.py
│   │   │
│   │   ├── analyzers/
│   │   │   ├── classifier.py
│   │   │   ├── graph_builder.py
│   │   │   ├── js_parser.py
│   │   │   ├── python_parser.py
│   │   │   ├── scanner.py
│   │   │   └── syllabus.py
│   │   │
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   │
│   │   ├── config.py
│   │   ├── main.py
│   │   └── store.py
│   │
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── store/
│   │   ├── App.tsx
│   │   └── main.tsx
│   │
│   └── package.json
│
├── sample-repository/
│
└── README.md
```

---

<h2 align="center">✦ GETTING STARTED</h2>

### Prerequisites

- Python 3.11+
- Node.js and npm
- Git

### 01 — Clone the repository

```bash
git clone https://github.com/DevdattaRane/UNFOLD.git
cd UNFOLD
```

### 02 — Configure the backend

```bash
cd backend

cp .env.example .env
python3 -m venv .venv
source .venv/bin/activate

pip install -r requirements.txt
```

### 03 — Configure environment variables

The backend reads `backend/.env`. The settings in `backend/.env.example` include the GitHub request timeout and local host, port, and CORS defaults. `GEMINI_API_KEY` is optional for static analysis and GitHub imports; it is only required for hosted AI functionality.

```env
GEMINI_API_KEY=your_google_ai_api_key
```

For local development, leave `DATABASE_URL` empty to use in-memory repository state and local source files.

### Google and GitHub sign-in

Register a Google OAuth web client and a GitHub OAuth App. With the default Vite proxy, register the following callback URLs.

| Provider | Local callback | Backend settings |
|---|---|---|
| Google | `http://localhost:5173/api/auth/google/callback` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| GitHub | `http://localhost:5173/api/auth/github/callback` | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |

Put the credentials in `backend/.env` and restart the backend. In production set `APP_ORIGIN` to the public HTTPS frontend origin and update both registered callbacks. If the browser accesses the backend separately, set `OAUTH_API_ORIGIN` to its public origin and register the callbacks there. Use same-site hosting for session cookies. For PostgreSQL deployments, run `python -m app.migrate` from the backend directory before starting the new version.

Signing in with GitHub loads accessible repositories and stars into the dashboard. Select a repository to analyze its default branch and open the architecture graph. The GitHub OAuth App requests the `repo` scope for private repository access. Organization policies can limit which repositories appear. Google users can upload ZIPs and import public repositories. Signed-in analyses belong to the importing account. Guest analyses use the shared guest workspace, which also contains pre-login imports.

### 04 — Start the backend

From the `backend/` directory:

```bash
uvicorn app.main:app --reload
```

Backend:

```text
http://127.0.0.1:8000
```

API documentation:

```text
http://127.0.0.1:8000/docs
```

### 05 — Start the frontend

Open another terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open the Vite development URL, usually:

```text
http://localhost:5173
```

Leave `VITE_API_BASE_URL` empty for the local Vite proxy, which forwards `/api` requests to `http://127.0.0.1:8000`. If the backend runs on a different host or port, set `VITE_API_BASE_URL` in `frontend/.env` to that backend's base URL and include the frontend origin in backend `CORS_ORIGINS`. In a same-origin deployment, the default empty API base uses the deployed `/api` routes.

GitHub imports run from the backend and require outbound HTTPS/DNS access to `api.github.com` and `codeload.github.com`; no GitHub token is needed for public repositories. The backend's default per-request timeout is 120 seconds (`GITHUB_REQUEST_TIMEOUT_SECONDS`). Python's standard URL client honors `HTTPS_PROXY`, `HTTP_PROXY`, and `NO_PROXY` when supplied by the local environment. The importer does not automatically retry failed requests.

<div align="center">

<img src="https://img.shields.io/badge/READY-EXPLORE_YOUR_CODEBASE-A78BFA?style=for-the-badge&labelColor=14151B"/>

</div>

---

<h2 align="center">✦ ANALYSIS CAPABILITIES</h2>

| Language / Format | Capability |
|:---|:---|
| Python | AST-based structural analysis |
| JavaScript | Static import discovery |
| TypeScript | Static import discovery |
| JSON | File classification |
| HTML | File classification |
| CSS / SCSS | File classification |
| Markdown | File classification |

### Python Analysis

The Python analyzer uses the built-in `ast` module to identify imports, functions, asynchronous functions, classes, inheritance expressions, constants, and `__main__` guards.

### JavaScript / TypeScript Analysis

The lightweight parser discovers supported ES module imports, re-exports, CommonJS `require` calls, and literal dynamic imports.

**UNFOLD performs static analysis.** It does not execute repository source code or guarantee resolution of dynamic runtime dependencies.

---

<h2 align="center">✦ IMPORTANT LIMITATIONS</h2>

| Area | Current Status |
|:---|:---|
| Repository input | ZIP upload, public GitHub URLs, and bundled sample |
| Runtime call graph | Not implemented |
| Dynamic module resolution | Limited |
| Persistence | Local mode uses in-memory metadata; deployments can use PostgreSQL and private Vercel Blob storage |
| Authentication | Google and GitHub OAuth with account-scoped repository access |
| AI integration | Optional hosted Google service |
| Dependency analysis | Primarily Python and JS/TS |

AI features may send selected repository context to Google's hosted AI service. Do not submit confidential code unless authorized.

---

<h2 align="center">✦ ROADMAP</h2>

- [x] Google and GitHub sign-in.
- [ ] Additional language analyzers.
- [ ] More advanced dependency resolution.
- [ ] Function-level relationship analysis.
- [ ] Architecture comparison between versions.
- [ ] Exportable architecture reports.
- [ ] Expanded testing and security validation.

---

---

<h2 align="center">✦ CONTRIBUTING</h2>

Contributions, suggestions, and improvements are welcome.

```bash
git checkout -b feature/your-feature-name
git add .
git commit -m "feat: describe your changes"
git push origin feature/your-feature-name
```

Open a pull request with a clear explanation of your changes.

---

<h2 align="center">✦ LICENSE</h2>

No license has currently been selected for this repository. Usage and redistribution permissions should not be assumed until a license is added.

---

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:090A0D,50:191A22,100:292A35&height=140&section=footer" width="100%" alt="UNFOLD footer"/>

<h2>UNFOLD</h2>

<h3>Understand the code. See the connections.</h3>

<p>Built with curiosity. Designed for clarity. Engineered for developers.</p>

<br/>

<a href="https://github.com/Adihtya/UNFOLD">
<img src="https://img.shields.io/badge/EXPLORE_UNFOLD-GITHUB-A78BFA?style=for-the-badge&logo=github&logoColor=white&labelColor=101116"/>
</a>

<br/><br/>

<sub>© UNFOLD — Making complex codebases easier to understand.</sub>

</div>
<!-- ================= UNFOLD CONTRIBUTORS ================= -->

<div align="center">

<h2>✦ THE PEOPLE BEHIND UNFOLD</h2>

<p><i>Three minds. One vision. Countless connections.</i></p>

<br/>

<table align="center" width="100%">
  <tr>
    <!-- ADITYA CHAUDHARI -->
    <td align="center" width="33%">
      <a href="https://github.com/Adihtya">
        <img src="https://avatars.githubusercontent.com/Adihtya" width="120" height="120" alt="Aditya Chaudhari"/>
      </a>
      <br/><br/>
      <a href="https://github.com/Adihtya">
        <strong>ADITYA CHAUDHARI</strong>
      </a>
      <br/><br/>
      <img src="https://img.shields.io/badge/DATABASE-DATA_MODELING-A78BFA?style=flat-square&labelColor=101116" alt="Database and Data Modeling"/>
      <br/><br/>
      <a href="https://github.com/Adihtya">
        <img src="https://img.shields.io/badge/GITHUB-PROFILE-A78BFA?style=for-the-badge&logo=github&logoColor=white&labelColor=101116" alt="Aditya GitHub"/>
      </a>
    </td>
    <!-- DEVDATTA RANE -->
<td align="center" width="33%">
  <a href="https://github.com/DevdattaRane">
    <img src="https://avatars.githubusercontent.com/DevdattaRane" width="120" height="120" alt="Devdatta Rane"/>
  </a>
  <br/><br/>
  <a href="https://github.com/DevdattaRane">
    <strong>DEVDATTA RANE</strong>
  </a>
  <br/><br/>
  <img src="https://img.shields.io/badge/BACKEND-ANALYSIS_ENGINE-60A5FA?style=flat-square&labelColor=101116" alt="Backend and Analysis Engine"/>
  <br/><br/>
  <a href="https://github.com/DevdattaRane">
    <img src="https://img.shields.io/badge/GITHUB-PROFILE-60A5FA?style=for-the-badge&logo=github&logoColor=white&labelColor=101116" alt="Devdatta GitHub"/>
  </a>
</td>

<!-- LAKSH PATIL -->
<td align="center" width="33%">
  <a href="https://github.com/laksh1711">
    <img src="https://avatars.githubusercontent.com/laksh1711" width="120" height="120" alt="Laksh Patil"/>
  </a>
  <br/><br/>
  <a href="https://github.com/laksh1711">
    <strong>LAKSH PATIL</strong>
  </a>
  <br/><br/>
  <img src="https://img.shields.io/badge/FRONTEND-UI_UX-67E8F9?style=flat-square&labelColor=101116" alt="Frontend and UI/UX"/>
  <br/><br/>
  <a href="https://github.com/laksh1711">
    <img src="https://img.shields.io/badge/GITHUB-PROFILE-67E8F9?style=for-the-badge&logo=github&logoColor=white&labelColor=101116" alt="Laksh GitHub"/>
  </a>
</td>

  </tr>
</table>

<br/>

<img src="https://img.shields.io/badge/3_CONTRIBUTORS-1_SHARED_VISION-A78BFA?style=for-the-badge&labelColor=101116" alt="3 Contributors"/>

<br/><br/>

<h3>BUILT TOGETHER. UNFOLDED TO THE WORLD.</h3>

<p><i>Every connection matters. Every contribution unfolds something new.</i></p>

<br/>

<a href="https://github.com/Adihtya/UNFOLD">
  <img src="https://img.shields.io/badge/EXPLORE_UNFOLD-A78BFA?style=for-the-badge&logo=github&logoColor=white&labelColor=101116" alt="Explore UNFOLD"/>
</a>

</div>

<!-- ================= END CONTRIBUTORS ================= -->
