import { useEffect, useRef, useState } from "react";
import { useStream } from "@langchain/langgraph-sdk/react";

const API_URL = "http://127.0.0.1:2024";

const TOOL_ICONS = { send_email: "✉️", delete_file: "🗑️", search: "🔍", write_todos: "📝" };

function ArgRows({ args }) {
  return (
    <table className="args">
      <tbody>
        {Object.entries(args).map(([k, v]) => (
          <tr key={k}>
            <td className="arg-key">{k}</td>
            <td className="arg-val">{typeof v === "string" ? v : JSON.stringify(v)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ApprovalCard({ interrupt, onResume, busy }) {
  const { action_requests = [], review_configs = [] } = interrupt;
  const [decisions, setDecisions] = useState(action_requests.map(() => null));
  const [mode, setMode] = useState(null); // {i, kind: "edit"|"reject"|"respond"}
  const [editArgs, setEditArgs] = useState({});
  const [note, setNote] = useState("");

  const allowed = (name) =>
    review_configs.find((c) => c.action_name === name)?.allowed_decisions ??
    ["approve", "reject"];

  const decide = (i, decision) => {
    const next = decisions.map((d, j) => (j === i ? decision : d));
    setDecisions(next);
    setMode(null);
    setNote("");
    if (next.every(Boolean)) onResume({ decisions: next });
  };

  return (
    <div className="card interrupt">
      <div className="card-head">
        <span className="pulse-dot" />
        Agent paused — approval required
      </div>
      {action_requests.map((req, i) => (
        <div key={i} className="action">
          <div className="action-name">
            <span>{TOOL_ICONS[req.name] ?? "⚙️"}</span> {req.name}
          </div>
          {mode?.i === i && mode.kind === "edit" ? (
            <div className="edit-form">
              {Object.entries(req.args).map(([k, v]) => (
                <label key={k}>
                  <span>{k}</span>
                  <textarea
                    rows={k === "body" ? 3 : 1}
                    defaultValue={typeof v === "string" ? v : JSON.stringify(v)}
                    onChange={(e) => setEditArgs((a) => ({ ...a, [k]: e.target.value }))}
                  />
                </label>
              ))}
              <div className="btns">
                <button
                  className="btn approve"
                  onClick={() =>
                    decide(i, {
                      type: "edit",
                      edited_action: { name: req.name, args: { ...req.args, ...editArgs } },
                    })
                  }
                >
                  Run edited
                </button>
                <button className="btn ghost" onClick={() => setMode(null)}>Cancel</button>
              </div>
            </div>
          ) : mode?.i === i ? (
            <div className="edit-form">
              <textarea
                rows={2}
                autoFocus
                placeholder={mode.kind === "reject" ? "Why reject? (optional)" : "Tell the agent what to do instead…"}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="btns">
                <button
                  className={`btn ${mode.kind === "reject" ? "reject" : "respond"}`}
                  onClick={() => decide(i, { type: mode.kind, message: note })}
                >
                  Send {mode.kind}
                </button>
                <button className="btn ghost" onClick={() => setMode(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <>
              <ArgRows args={req.args} />
              <div className="btns">
                {decisions[i] ? (
                  <span className="decided">✓ {decisions[i].type}</span>
                ) : (
                  allowed(req.name).map((kind) => (
                    <button
                      key={kind}
                      disabled={busy}
                      className={`btn ${kind}`}
                      onClick={() =>
                        kind === "approve"
                          ? decide(i, { type: "approve" })
                          : setMode({ i, kind })
                      }
                    >
                      {kind === "respond" ? "feedback" : kind}
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function Message({ m }) {
  const text =
    typeof m.content === "string"
      ? m.content
      : (m.content ?? []).map((c) => c.text ?? "").join("");
  if (m.type === "human") return <div className="msg human">{text}</div>;
  if (m.type === "tool")
    return text ? <div className="msg tool">↳ {text.slice(0, 300)}</div> : null;
  if (m.type === "ai") {
    const calls = m.tool_calls ?? [];
    if (!text && calls.length === 0) return null;
    return (
      <div className="msg ai">
        {calls.map((c, i) => (
          <span key={i} className="chip">
            {TOOL_ICONS[c.name] ?? "⚙️"} {c.name}
          </span>
        ))}
        {text && <div className="ai-text">{text}</div>}
      </div>
    );
  }
  return null;
}

export default function App() {
  const thread = useStream({
    apiUrl: API_URL,
    assistantId: "hitl_agent",
    messagesKey: "messages",
  });
  const [input, setInput] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thread.messages, thread.interrupt]);

  const send = () => {
    if (!input.trim() || thread.isLoading) return;
    thread.submit({ messages: [{ type: "human", content: input }] });
    setInput("");
  };

  return (
    <div className="app">
      <header>
        <div className="logo">⏸</div>
        <div>
          <h1>HITL Agent</h1>
          <p>Deep agent that asks before acting</p>
        </div>
        <span className={`status ${thread.isLoading ? "live" : ""}`}>
          {thread.interrupt ? "awaiting you" : thread.isLoading ? "thinking…" : "idle"}
        </span>
      </header>

      <main>
        {thread.messages.length === 0 && !thread.isLoading && (
          <div className="empty">
            <p>Try:</p>
            {[
              "Email bob@acme.com a 1-line summary of LangGraph",
              "Search for HITL patterns, then delete the file old_notes.txt",
            ].map((s) => (
              <button key={s} className="suggestion" onClick={() => setInput(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {thread.messages.map((m, i) => (
          <Message key={m.id ?? i} m={m} />
        ))}
        {thread.interrupt?.value?.action_requests && (
          <ApprovalCard
            key={JSON.stringify(thread.interrupt.value.action_requests)}
            interrupt={thread.interrupt.value}
            busy={thread.isLoading}
            onResume={(resume) => thread.submit(undefined, { command: { resume } })}
          />
        )}
        {thread.error && <div className="msg error">⚠ {String(thread.error.message ?? thread.error)}</div>}
        <div ref={endRef} />
      </main>

      <footer>
        <textarea
          rows={1}
          placeholder="Give the agent a task…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button className="btn send" onClick={send} disabled={thread.isLoading || !input.trim()}>
          ➤
        </button>
      </footer>
    </div>
  );
}
