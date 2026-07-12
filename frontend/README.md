# Frontend — custom React UI

Vite + React + `@langchain/langgraph-sdk`'s `useStream` hook. The hook handles
streaming, thread state, and interrupts; [App.jsx](src/App.jsx) is the whole UI —
chat, streaming messages, and the approval card (approve / edit / reject / feedback,
buttons driven by each tool's `allowed_decisions`).

```bash
npm install
npm run dev        # http://localhost:5173 — needs `langgraph dev` running on :2024
```
