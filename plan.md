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
| Model | `anthropic:claude-opus-4-8` | Latest, most capable Claude |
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

### A. Repo + environment
- [ ] `git init`, first commit (this plan)
- [ ] Create GitHub repo, add remote, push
- [ ] `python -m venv .venv` + activate
- [ ] `requirements.txt`: `deepagents`, `langgraph-cli[inmem]`, `langchain`
- [ ] `.env` with `ANTHROPIC_API_KEY=...` (gitignored)
- [ ] `.gitignore`: `.venv/`, `.env`, `__pycache__/`, `node_modules/`

### B. Backend — tools
- [ ] `backend/tools.py`: the 4 mocked tools above, each a `@tool`
- [ ] Each mocked tool returns a clear string (e.g. `f"[MOCK] sent email to {to}"`)

### C. Backend — agent
- [ ] `backend/agent.py`: `create_deep_agent(model, tools, interrupt_on={...})`
- [ ] Set `interrupt_on`: `send_email=True`, `delete_file={"allowed_decisions":["approve","reject"]}`, rest `False`
- [ ] Short system `instructions` describing the assistant

### D. HITL wiring
- [ ] Confirm checkpointer path (server provides it under `langgraph dev`; local runs use `InMemorySaver`)
- [ ] `backend/main.py` local CLI loop: invoke → on interrupt print pending call → read decision → `Command(resume=...)` — sanity check before any UI

### E. Self-check (the ONE runnable check)
- [ ] `test_hitl.py`: assert calling `send_email` produces an interrupt, and each of approve / reject / edit / respond resumes without error

### F. LangGraph server
- [ ] `langgraph.json` pointing at the exported graph in `backend/agent.py`
- [ ] `langgraph dev` runs, graph loads, `/threads` reachable

### G. Frontend — Agent Chat UI
- [ ] Clone `langchain-ai/agent-chat-ui` (or `npx`)
- [ ] Point it at local `langgraph dev` URL + graph id
- [ ] Load page, start a thread

### H. End-to-end — prove every path
- [ ] Prompt that triggers `send_email` → **approve** → runs
- [ ] Same → **edit** args → runs with edited args
- [ ] Same → **reject** + message → agent adapts
- [ ] Same → **respond** (feedback) → agent continues with feedback
- [ ] Prompt that triggers `delete_file` → **reject** → skipped; **approve** → runs
- [ ] Confirm ungated `search` / `read_file` run with **no** pause

### I. Docs
- [ ] `README.md`: what it is, setup, run backend, run UI, how to trigger each HITL path

### Z. Later / YAGNI (do NOT build day 1)
- [ ] Custom React + FastAPI frontend
- [ ] Persistent checkpointer (Sqlite/Postgres)
- [ ] Real tools (real email/file) behind the same gates
- [ ] Subagents with their own `interrupt_on`
- [ ] Auth / multi-user

---

**Skipped now:** all of section Z, plus the custom frontend — Agent Chat UI proves the
loop with zero UI code. Add the custom skin only once the pattern is validated end to end.
