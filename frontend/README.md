# Frontend — agent execution timeline UI

Vite + React + `@langchain/langgraph-sdk`'s `useStream` hook. No animation library —
CSS-only, so nothing depends on the JS animation clock.

- **Timeline layout** — each turn is a node on a vertical rail (you · agent · tool), not chat bubbles.
- **Formatted replies** — AI markdown rendered with `react-markdown` + `remark-gfm` (headings, lists, code, tables).
- **Clearance panel** — the colored, animated centerpiece: rotating gradient border, console-style
  `$ tool` line, args as code, decision buttons gated by each tool's `allowed_decisions`.
- **Loader** — conic spinner + shimmer label while the agent reasons; blinking caret while streaming.

## Robustness note

Entrance animations transform-only (never opacity). A throttled/hidden browser tab freezes CSS
animations at their first frame, so animating opacity would leave content stuck invisible — sliding
only keeps everything at its visible base regardless of the animation clock.

```bash
npm install
npm run dev        # http://localhost:5173 — needs `langgraph dev` on :2024
```
