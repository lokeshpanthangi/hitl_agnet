# Deep Agent + HITL — Build Plan

Agent runs autonomously, but **pauses before any critical action** and waits for a
human to approve / edit / reject / give feedback. Then resumes. Built on LangGraph
`deepagents` — the pause/resume machinery is native (`interrupt_on`), not hand-rolled.

## Locked decisions

| Thing | Choice | Why |
|-------|--------|-----|
| Domain | Demo / learning (mocked tools) | Exercise every HITL path with zero real-world risk |
| Agent lib | `deepagents.create_deep_agent` | Planning + virtual FS + subagents + native HITL, batteries included |
| HITL | `approve / edit / reject / respond` | Library's built-in `allowed_decisions` — no custom protocol |
| Model | **Ollama Cloud** via `ChatOllama` (`base_url="https://ollama.com"` + Bearer key) | No local GPU; frontier tool-calling. Default `gpt-oss:120b`. Use `/api` path, **not** `/v1` (breaks tool calls) |
| Frontend (v1) | LangGraph **Agent Chat UI** | Renders interrupts natively → zero UI code to prove the loop |
| Frontend (later) | Custom React + FastAPI | Only once the pattern is clear and Agent Chat UI is outgrown |
| Checkpointer | `InMemorySaver` (dev) | Mandatory for HITL; swap to Sqlite/Postgres for persistence later |

## Architecture

```
Agent Chat UI (React)  ──HTTP/stream──►  langgraph dev server  ──►  deepagents graph
        ▲                                        │                       │
        │  approve / edit / reject / respond     │  interrupt() pauses   │ critical tool called
        └────────── interrupt card ◄─────────────┴───────────────────────┘
```

Critical tool called → `interrupt_on` fires → server persists state, pauses → UI shows
the pending call with buttons → human decides → `Command(resume={"decisions":[...]})` → resume.

## Tools (demo — all side effects MOCKED, return a string)

| Tool | Gated? | Decisions | Purpose |
|------|--------|-----------|---------|
| `search(query)` | No | — | Fake search results. Read-only, runs free |
| `read_file(path)` | No | — | Virtual FS read. Read-only |
| `send_email(to, subject, body)` | Yes | approve / edit / reject / respond | Full HITL path |
| `delete_file(path)` | Yes | approve / reject | Destructive, no editing |

---

## Checklist — A to Z

### A. Repo + environment  (no venv — global install, Ollama Cloud)
- [x] `git init`, first commit (this plan)
- [x] Create GitHub repo, add remote, push
- [ ] Prereq: Ollama Cloud API key from ollama.com/settings/keys → `.env` as `OLLAMA_API_KEY`
- [ ] Global install: `pip install deepagents "langgraph-cli[inmem]" langchain langchain-ollama python-dotenv`
- [ ] `requirements.txt`: freeze the exact versions installed
- [ ] `.env` (gitignored): `OLLAMA_API_KEY=...` + `OLLAMA_MODEL=gpt-oss:120b`; commit `.env.example` template
- [ ] `.gitignore`: `.env`, `__pycache__/`, `node_modules/`

### B. Backend — tools  (`backend/agent/tools/`, one file each)
- [x] `search.py`, `send_email.py`, `delete_file.py` — mocked `@tool`s (read_file = deepagents built-in)
- [x] Each returns a clear `[MOCK ...]` string

### C. Backend — agent  (`backend/agent/graph.py`)
- [x] `build_agent()` → `create_deep_agent(model, tools, system_prompt, interrupt_on, checkpointer)`
- [x] `interrupt_on` in `core/hitl.py`: `send_email=True`, `delete_file` approve/reject; rest run free
- [x] `system_prompt` describing safe vs critical tools
- [x] `agent = build_agent()` exported for `langgraph dev`
- [x] Smoke test: builds offline → `CompiledStateGraph`

### D. HITL wiring
- [x] Checkpointer path: `langgraph dev` injects its own; `main.py` uses `InMemorySaver`
- [x] `backend/main.py` CLI loop: invoke → on `__interrupt__` show action → decide → `Command(resume=...)`
- [ ] Confirm live interrupt payload shape + `respond` schema on first run with a real key

### E. Self-check (the ONE runnable check)
- [x] `test_hitl.py`: pause on `send_email` → approve → resume → tool ran (green vs live cloud)

### F. LangGraph server
- [x] `langgraph.json` → `backend/agent/graph.py:agent` as `hitl_agent`
- [x] `langgraph dev` runs on :2024, graph loads, health ok

### G. Frontend — custom React UI  (upgraded from Agent Chat UI plan)
- [x] Vite + React + `useStream` hook (`@langchain/langgraph-sdk` + `@langchain/core` peer dep)
- [x] `App.jsx`: chat, streaming, approval card driven by `allowed_decisions`
- [x] Dark theme, tool chips, edit form, reject/feedback notes

### H. End-to-end — prove every path (all verified live in the UI)
- [x] `send_email` → **approve** → ran
- [x] `send_email` → **edit** subject → ran with edited args
- [x] `delete_file` → **reject** + reason → agent adapted, file kept
- [x] `send_email` → **respond** (feedback) → agent redrafted honoring it, paused again
- [x] `delete_file` card shows only approve/reject (allowed_decisions respected)
- [x] Streaming confirmed (text grows incrementally in DOM)

### I. Docs
- [x] Root `README.md` + `frontend/README.md`

### Z. Later / YAGNI
- [x] ~~Custom React frontend~~ — built (useStream, no FastAPI needed; `langgraph dev` is the API)
- [ ] Persistent checkpointer (Sqlite/Postgres)
- [ ] Real tools (real email/file) behind the same gates
- [ ] Subagents with their own `interrupt_on`
- [ ] Auth / multi-user
