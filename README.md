# HITL Agent

A deep agent that **pauses before critical actions** and waits for a human to
**approve / edit / reject / give feedback** — then resumes exactly where it stopped.

Built on [LangGraph deepagents](https://docs.langchain.com/oss/python/deepagents/human-in-the-loop)
(`interrupt_on` does the pause/resume natively) + a custom React UI with streaming.

## How it works

```
React UI (5173)  ──stream──►  langgraph dev (2024)  ──►  deepagents graph
     ▲                              │                        │
     │  approve / edit /            │  interrupt() pauses    │  critical tool called
     └─ reject / feedback ◄─────────┴────────────────────────┘
```

| Tool | Gated? | Decisions |
|------|--------|-----------|
| `search` | No | runs free (mocked) |
| `scrape` | No | runs free — real web fetch via [Scrapling](https://github.com/D4Vinci/Scrapling) |
| `create_pdf` | No | runs free — real PDF via fpdf2, saved to `output/` |
| `create_docx` | No | runs free — real Word doc via python-docx, saved to `output/` |
| `send_email` | **Yes** | approve / edit / reject / respond (mocked) |
| `delete_file` | **Yes** | approve / reject — destructive, no editing (mocked) |

Only genuinely critical/outbound/destructive actions gate for approval. `search` /
`send_email` / `delete_file` are mocked; `scrape` / `create_pdf` / `create_docx` are real.

## Setup

```bash
pip install -r requirements.txt
cp .env.example .env        # add your key from https://ollama.com/settings/keys
cd frontend && npm install
```

## Run

```bash
# terminal 1 — agent server (repo root)
langgraph dev

# terminal 2 — UI
cd frontend && npm run dev   # open http://localhost:5173
```

Try: *"Email bob@acme.com a 1-line summary of LangGraph"* — the agent drafts the
email, pauses, and shows an approval card. Approve, edit the args, reject with a
reason, or send feedback and watch it redraft.

No frontend? `python -m backend.main` gives the same loop in the terminal.

## Check

```bash
python test_hitl.py   # pauses on send_email, approves, asserts the tool ran
```

## Layout

```
backend/agent/graph.py    create_deep_agent(...) — the whole agent
backend/agent/tools/      one mocked tool per file
backend/core/hitl.py      interrupt_on config + resume helpers
backend/main.py           CLI HITL loop
frontend/src/App.jsx      chat + approval card (useStream hook)
langgraph.json            points langgraph dev at the graph
```
