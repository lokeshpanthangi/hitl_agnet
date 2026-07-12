import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useStream } from "@langchain/langgraph-sdk/react";

const API_URL = "http://127.0.0.1:2024";

const asText = (content) =>
  typeof content === "string"
    ? content
    : (content ?? []).map((c) => c.text ?? "").join("");

/* ---------- background (kept) ---------- */
function Backdrop() {
  return (
    <div className="backdrop" aria-hidden>
      <div className="grid-dots" />
      <div className="orb orb-a" />
      <div className="orb orb-b" />
    </div>
  );
}

/* ---------- loader ---------- */
function Loader({ label }) {
  return (
    <div className="loader">
      <span className="loader-ring" />
      <span className="loader-text">{label}</span>
    </div>
  );
}

/* ---------- left/right row ---------- */
function Row({ side, avatar, avatarCls, children }) {
  return (
    <div className={`row ${side} in`}>
      <span className={`avatar ${avatarCls}`}>{avatar}</span>
      <div className="bubble-col">{children}</div>
    </div>
  );
}

function AgentText({ text, streaming }) {
  return (
    <div className="md">
      <Markdown remarkPlugins={[remarkGfm]}>{text}</Markdown>
      {streaming && <span className="caret" />}
    </div>
  );
}

function MessageRow({ m, streaming }) {
  const text = asText(m.content);

  if (m.type === "human")
    return (
      <Row side="right" avatar="›" avatarCls="you">
        <div className="bubble you">{text}</div>
      </Row>
    );

  if (m.type === "tool") {
    if (!text) return null;
    return (
      <Row side="left" avatar="⤷" avatarCls="tool">
        <pre className="tool-out">{text}</pre>
      </Row>
    );
  }

  if (m.type === "ai") {
    const calls = m.tool_calls ?? [];
    if (!text && calls.length === 0) return null;
    return (
      <Row side="left" avatar="◆" avatarCls="agent">
        {calls.length > 0 && (
          <div className="calls">
            {calls.map((c, i) => (
              <span className="call" key={i}>
                <span className="call-dot" />
                calling <b>{c.name}</b>
              </span>
            ))}
          </div>
        )}
        {text && (
          <div className="bubble agent">
            <AgentText text={text} streaming={streaming} />
          </div>
        )}
      </Row>
    );
  }
  return null;
}

/* ---------- approval panel ---------- */
const DECISIONS = {
  approve: { label: "Approve", cls: "approve", glyph: "✓" },
  edit: { label: "Edit", cls: "edit", glyph: "✎" },
  reject: { label: "Reject", cls: "reject", glyph: "✕" },
  respond: { label: "Feedback", cls: "respond", glyph: "↩" },
};

function ActionBlock({ req, allowed, decided, onDecide }) {
  const [mode, setMode] = useState(null);
  const [editArgs, setEditArgs] = useState({});
  const [note, setNote] = useState("");
  const args = Object.entries(req.args);

  if (decided) {
    const d = DECISIONS[decided.type];
    return (
      <div className="cmd-block done">
        <div className="cmd-line">
          <span className="prompt">$</span>
          <span className="cmd-name">{req.name}</span>
          <span className={`verdict ${d?.cls}`}>
            {d?.glyph} {d?.label}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="cmd-block">
      <div className="cmd-line">
        <span className="prompt">$</span>
        <span className="cmd-name">{req.name}</span>
      </div>

      {mode === "edit" ? (
        <div className="panel-body">
          {args.map(([k, v]) => (
            <label className="field" key={k}>
              <span>{k}</span>
              <textarea
                rows={String(v).length > 40 ? 3 : 1}
                defaultValue={typeof v === "string" ? v : JSON.stringify(v)}
                onChange={(e) => setEditArgs((a) => ({ ...a, [k]: e.target.value }))}
              />
            </label>
          ))}
          <div className="row-btns">
            <button
              className="mini go"
              onClick={() =>
                onDecide({
                  type: "edit",
                  edited_action: { name: req.name, args: { ...req.args, ...editArgs } },
                })
              }
            >
              Run edited
            </button>
            <button className="mini ghost" onClick={() => setMode(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : mode ? (
        <div className="panel-body">
          <textarea
            autoFocus
            rows={2}
            placeholder={mode === "reject" ? "Reason (optional)…" : "Tell the agent what to do instead…"}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="row-btns">
            <button className="mini go" onClick={() => onDecide({ type: mode, message: note })}>
              Send {DECISIONS[mode].label.toLowerCase()}
            </button>
            <button className="mini ghost" onClick={() => setMode(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="argcode">
            {args.map(([k, v]) => (
              <div className="argline" key={k}>
                <span className="argk">{k}</span>
                <span className="argeq">=</span>
                <span className="argv">{typeof v === "string" ? v : JSON.stringify(v)}</span>
              </div>
            ))}
          </div>
          <div className="decisions">
            {allowed.map((kind) => (
              <button
                key={kind}
                className={`decision ${DECISIONS[kind]?.cls}`}
                onClick={() =>
                  kind === "approve" ? onDecide({ type: "approve" }) : setMode(kind)
                }
              >
                <span className="dglyph">{DECISIONS[kind]?.glyph}</span>
                {DECISIONS[kind]?.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ApprovalPanel({ value, onResume }) {
  const { action_requests = [], review_configs = [] } = value;
  const [decisions, setDecisions] = useState(() => action_requests.map(() => null));

  const allowedFor = (name) =>
    review_configs.find((c) => c.action_name === name)?.allowed_decisions ?? ["approve", "reject"];

  const decide = (i, decision) => {
    const next = decisions.map((d, j) => (j === i ? decision : d));
    setDecisions(next);
    if (next.every(Boolean)) onResume({ decisions: next });
  };

  return (
    <div className="row left in">
      <span className="avatar agent await-avatar">⏸</span>
      <div className="bubble-col">
        <div className="clearance">
          <div className="clearance-inner">
            <div className="scan" />
            <div className="clearance-head">
              <span className="chip-warn">⏸ paused</span>
              <span className="clearance-sub">critical action — your approval needed</span>
            </div>
            {action_requests.map((req, i) => (
              <ActionBlock
                key={i}
                req={req}
                allowed={allowedFor(req.name)}
                decided={decisions[i]}
                onDecide={(d) => decide(i, d)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- empty ---------- */
const SUGGESTIONS = [
  "Email bob@acme.com a one-line summary of LangGraph",
  "Scrape example.com and put its text in a PDF called notes",
  "Search HITL patterns, then delete the file old_notes.txt",
];

function EmptyState({ onPick }) {
  return (
    <div className="empty in">
      <div className="empty-badge">
        <span className="empty-ring" />⏸
      </div>
      <h2>Human in the loop</h2>
      <p>The agent works autonomously — then stops for your approval before anything critical.</p>
      <div className="suggestions">
        {SUGGESTIONS.map((s) => (
          <button key={s} className="suggestion" onClick={() => onPick(s)}>
            <span className="sugg-arrow">›</span>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- app ---------- */
export default function App() {
  const thread = useStream({
    apiUrl: API_URL,
    assistantId: "hitl_agent",
    messagesKey: "messages",
  });
  const [input, setInput] = useState("");
  const [resumedKey, setResumedKey] = useState(null);
  const endRef = useRef(null);

  const interrupt = thread.interrupt;
  const iKey = interrupt ? interrupt.id ?? JSON.stringify(interrupt.value?.action_requests) : null;
  const showCard = !!(iKey && iKey !== resumedKey && interrupt.value?.action_requests);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thread.messages, showCard]);

  const send = () => {
    const text = input.trim();
    if (!text || thread.isLoading) return;
    thread.submit({ messages: [{ type: "human", content: text }] });
    setInput("");
  };

  const resume = (resumeVal) => {
    setResumedKey(iKey);
    thread.submit(undefined, { command: { resume: resumeVal } });
  };

  const msgs = thread.messages;
  const last = msgs[msgs.length - 1];
  const lastAiId = last?.type === "ai" ? last.id ?? "last" : null;
  const streamingText = last?.type === "ai" && asText(last.content);
  const showLoader = thread.isLoading && !showCard && !streamingText;

  const status = showCard ? "await" : thread.isLoading ? "busy" : "idle";
  const statusLabel = { await: "awaiting you", busy: "working", idle: "ready" }[status];

  return (
    <div className="app">
      <Backdrop />

      <header>
        <div className="brand">
          <span className="brand-mark">⏸</span>
          <div className="brand-txt">
            <h1>HITL Agent</h1>
            <span className="brand-sub">asks before it acts</span>
          </div>
        </div>
        <div className={`status ${status}`}>
          <span className="status-dot" />
          {statusLabel}
        </div>
      </header>

      <main>
        {msgs.length === 0 && !thread.isLoading ? (
          <EmptyState onPick={setInput} />
        ) : (
          <div className="chat">
            {msgs.map((m, i) => (
              <MessageRow
                key={m.id ?? i}
                m={m}
                streaming={thread.isLoading && m.id === lastAiId && !showCard}
              />
            ))}

            {showLoader && (
              <div className="row left in">
                <span className="avatar agent">◆</span>
                <div className="bubble-col">
                  <div className="bubble agent">
                    <Loader label="reasoning" />
                  </div>
                </div>
              </div>
            )}

            {showCard && <ApprovalPanel key={iKey} value={interrupt.value} onResume={resume} />}

            {thread.error && (
              <div className="row left in">
                <span className="avatar tool err-avatar">!</span>
                <div className="bubble-col">
                  <pre className="tool-out err">{String(thread.error.message ?? thread.error)}</pre>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </main>

      <footer>
        <div className="composer">
          <span className="composer-prompt">›</span>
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
          <button
            className="send"
            onClick={send}
            disabled={thread.isLoading || !input.trim()}
            aria-label="Send"
          >
            <span>↵</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
