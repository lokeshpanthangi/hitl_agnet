# Frontend — chat UI for the HITL agent

Vite + React. Talks to FastAPI SSE (`/chat/stream`, `/chat/resume`) — no langgraph-sdk.

- **Left / right chat** — you on the right, agent / tools / HITL on the left
- **Thinking** — collapsible block with pulse icon while reasoning streams
- **Typing loader** — dots while waiting for the first chunk
- **Clearance panel** — approve / edit / reject / feedback for gated tools
- **HITL settings** — per-tool toggles (localStorage → `hitl_gates`)

```bash
npm install
npm run dev        # http://localhost:5173 — needs uvicorn on :8000
```
