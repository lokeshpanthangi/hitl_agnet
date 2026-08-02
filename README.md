# HITL Agent

A deep agent that **pauses before critical actions** and waits for a human to
**approve / edit / reject / give feedback** — then resumes exactly where it stopped.

Built on [LangGraph deepagents](https://docs.langchain.com/oss/python/deepagents/human-in-the-loop)
(`interrupt_on` + `when` for per-tool gates) + **FastAPI SSE** + a custom React chat UI
(with LLM thinking stream).

## How it works

```
React UI (5173)  ──SSE──►  FastAPI (8000)  ──►  deepagents graph
     ▲                         │                     │
     │  approve / edit /       │  interrupt()        │  gated tool
     └─ reject / feedback ◄────┴─────────────────────┘
```

| Tool | Default HITL? | Notes |
|------|---------------|-------|
| `search` | Off | mocked |
| `scrape` | Off | real (Scrapling) |
| `create_pdf` | Off | real → `output/` |
| `create_docx` | Off | real → `output/` |
| `send_email` | **On** | mocked; full decisions |
| `delete_file` | **On** | mocked; approve/reject only |

Toggle gates in the UI (⚙). Defaults match the table above.

## Setup

```bash
pip install -r requirements.txt
cp .env.example .env        # add your key from https://ollama.com/settings/keys
cd frontend && npm install
```

## Run

```bash
# terminal 1 — FastAPI (repo root)
uvicorn main:app --reload --port 8000

# terminal 2 — UI
cd frontend && npm run dev   # open http://localhost:5173
```

Try: *"Email bob@acme.com a 1-line summary of LangGraph"* — thinking streams,
then the agent drafts the email, pauses, and shows an approval card.

No frontend? `python -m backend.cli` gives the same loop in the terminal.

Optional Studio: `langgraph dev` still works via `langgraph.json`.

## Check

```bash
python test_hitl.py   # pauses on send_email, approves, asserts the tool ran
```

## Layout

```
main.py                   FastAPI app (uvicorn main:app)
backend/api.py            routes: /health, /chat/stream, /chat/resume
backend/cli.py            terminal HITL loop
backend/agent/graph.py    create_deep_agent(...) + reasoning
backend/agent/tools/      one tool per file
backend/core/hitl.py      interrupt_on + when gates + resume helpers
frontend/src/App.jsx      chat UI + thinking + approval + gate settings
```
