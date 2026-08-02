# HITL Agent

A chat agent that **works on its own**, then **pauses before tools run** so you can
**approve, edit, reject, or respond** — then continues from the same spot.

Built with **LangGraph deepagents**, **FastAPI**, **Ollama Cloud**, and a **React** UI.

![HITL Agent UI — sidebar gates, empty state, and chat composer](image.png)

---

## What you get

- Chat UI with streaming replies and LLM **thinking** (collapsible)
- **Human-in-the-loop (HITL)** card before gated tools run
- Sidebar toggles — turn HITL **on/off per tool**
- Real tools: web search (Tavily), scrape, PDF/DOCX, email (SMTP)
- One mocked tool left: `delete_file` (safe demo delete)

```
You (browser)  ──SSE──►  FastAPI (:8000)  ──►  Agent + tools
     ▲                        │
     │  approve / edit /      │  pause when a gated tool is called
     └─ reject / respond ◄────┘
```

---

## Download

**Clone**

```bash
git clone <your-repo-url>
cd project_2_HITL_Agent
```

Or download the ZIP from GitHub → **Code → Download ZIP**, then unzip and open the folder.

---

## Requirements

| Thing | Version / note |
|-------|----------------|
| Python | 3.11+ recommended |
| Node.js | 18+ (for the UI) |
| Ollama Cloud key | [ollama.com/settings/keys](https://ollama.com/settings/keys) |
| Tavily key | [app.tavily.com](https://app.tavily.com) (for real search) |
| SMTP (optional) | Only if you want real email sends |

---

## Setup (once)

### 1. Python deps

From the **project root**:

```bash
pip install -r requirements.txt
```

### 2. Environment file

```bash
cp .env.example .env
```

Edit `.env` and fill in at least:

| Variable | Required? | What it is |
|----------|-----------|------------|
| `OLLAMA_API_KEY` | **Yes** | Ollama Cloud API key |
| `OLLAMA_MODEL` | No | Default `gpt-oss:120b` |
| `OLLAMA_REASONING` | No | Thinking level: `low` / `medium` / `high` |
| `TAVILY_API_KEY` | For search | Tavily search API key |
| `SMTP_HOST` | For email | e.g. `smtp.gmail.com` |
| `SMTP_PORT` | For email | `465` (SSL) or `587` (STARTTLS) |
| `SMTP_USER` | For email | Login user |
| `SMTP_PASS` | For email | Password / app password |
| `SMTP_FROM` | For email | From address (often same as user) |

Never commit `.env` — it is gitignored.

### 3. Frontend deps

```bash
cd frontend
npm install
cd ..
```

---

## Run

Open **two terminals** from the project root.

**Terminal 1 — API**

```bash
uvicorn main:app --reload --port 8000
```

**Terminal 2 — UI**

```bash
cd frontend
npm run dev
```

Open **http://localhost:5173**

You should see the chat on the right and a sidebar with **HITL gates** on the left.

---

## How to use

1. Type a task (or pick a suggestion), e.g.  
   *“Search for LangGraph HITL and summarize in a PDF called notes”*
2. Watch **thinking** stream, then tool chips (`calling search`, etc.).
3. When a gated tool is about to run, a **paused** card appears.
4. Choose:
   - **Approve** — run as proposed  
   - **Edit** — change args, then run  
   - **Reject** — block the tool (optional reason)  
   - **Respond** — answer *as* the tool result (advanced; for “ask user” style flows)
5. Use the sidebar toggles to enable/disable HITL per tool.  
   Collapse the sidebar with **«** / reopen with **»**.

Without the UI, you can still exercise HITL in the terminal:

```bash
python -m backend.cli
```

Quick automated check (needs `OLLAMA_API_KEY`):

```bash
python test_hitl.py
```

---

## Tools

| Tool | Real? | Default HITL | Notes |
|------|-------|--------------|-------|
| `search` | Yes (Tavily) | On | Needs `TAVILY_API_KEY` |
| `scrape` | Yes (Scrapling) | On | Fetches page text |
| `create_pdf` | Yes | On | Writes to `output/` |
| `create_docx` | Yes | On | Writes to `output/` |
| `send_email` | Yes (SMTP) | On | Needs SMTP vars in `.env` |
| `delete_file` | Mock | On | Returns a fake delete string |

All six tools support the same HITL decisions when their gate is on.  
Turn a gate **off** in the sidebar → that tool runs without pausing.

---

## Project layout

```
project_2_HITL_Agent/
├── main.py                 # FastAPI app  →  uvicorn main:app
├── backend/
│   ├── api.py              # /health, /chat/stream, /chat/resume (SSE)
│   ├── cli.py              # Terminal HITL loop
│   ├── agent/
│   │   ├── graph.py        # Agent + Ollama model + reasoning
│   │   └── tools/          # One file per tool
│   └── core/
│       └── hitl.py         # Gates + approve / edit / reject / respond
├── frontend/               # React + Vite chat UI
├── output/                 # Generated PDF / DOCX (created at runtime)
├── .env.example            # Copy to .env
├── requirements.txt
└── test_hitl.py            # HITL smoke test
```

---

## API (for reference)

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/health` | Health check |
| `POST` | `/chat/stream` | Start a turn (SSE) |
| `POST` | `/chat/resume` | Resume after HITL (SSE) |

SSE event types: `thinking`, `token`, `tool_call`, `interrupt`, `done`, `error`.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `Could not import module "main"` | Run from the **project root**, not inside `frontend/` |
| `WinError 10013` / port in use | Kill the process on `:8000`, or use `--port 8001` |
| Search fails | Set `TAVILY_API_KEY` in `.env`, restart uvicorn |
| Email says missing env | Fill `SMTP_*` in `.env`, restart uvicorn |
| Gates look wrong after update | Clear browser `localStorage` key `hitl_gates`, refresh |
| No thinking text | Model/reasoning: set `OLLAMA_REASONING=low` (or `medium`/`high`) |

---

## License

Use and modify as you like for learning and demos. Add a formal license file if you publish the repo publicly.
