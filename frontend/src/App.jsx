import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const API_URL = "http://127.0.0.1:8000";
const GATES_KEY = "hitl_gates";

const DEFAULT_GATES = {
  search: false,
  scrape: false,
  send_email: true,
  delete_file: true,
  create_pdf: false,
  create_docx: false,
};

const TOOL_LABELS = {
  search: "Search",
  scrape: "Scrape",
  send_email: "Send email",
  delete_file: "Delete file",
  create_pdf: "Create PDF",
  create_docx: "Create Word doc",
};

function loadGates() {
  try {
    const raw = localStorage.getItem(GATES_KEY);
    if (!raw) return { ...DEFAULT_GATES };
    return { ...DEFAULT_GATES, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_GATES };
  }
}

function newThreadId() {
  return crypto.randomUUID?.() ?? `t-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Read SSE `data:` lines from a fetch Response. */
async function readSse(res, onEvent) {
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split("\n\n");
    buf = parts.pop() ?? "";
    for (const part of parts) {
      const line = part.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      try {
        onEvent(JSON.parse(line.slice(6)));
      } catch {
        /* skip bad chunk */
      }
    }
  }
}

/* ---------- chrome ---------- */
function Backdrop() {
  return (
    <div className="backdrop" aria-hidden>
      <div className="grid-dots" />
      <div className="orb orb-a" />
      <div className="orb orb-b" />
    </div>
  );
}

function TypingLoader({ label = "Working" }) {
  return (
    <div className="typing">
      <span className="typing-dots" aria-hidden>
        <i />
        <i />
        <i />
      </span>
      <span className="typing-label">{label}…</span>
    </div>
  );
}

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

function ThinkingBlock({ text, live, collapsed, onToggle }) {
  if (!text) return null;
  return (
    <div className={`thinking ${live ? "live" : ""} ${collapsed ? "collapsed" : ""}`}>
      <button type="button" className="thinking-head" onClick={onToggle}>
        <span className={`thinking-icon ${live ? "pulse" : ""}`}>✦</span>
        <span className="thinking-title">{live ? "Thinking" : "Thought"}</span>
        <span className="thinking-chevron">{collapsed ? "▸" : "▾"}</span>
      </button>
      {!collapsed && (
        <pre className="thinking-body">
          {text}
          {live && <span className="caret" />}
        </pre>
      )}
    </div>
  );
}

function MessageRow({ m }) {
  if (m.type === "human") {
    return (
      <Row side="right" avatar="›" avatarCls="you">
        <div className="bubble you">{m.content}</div>
      </Row>
    );
  }

  if (m.type === "tool") {
    if (!m.content) return null;
    return (
      <Row side="left" avatar="⤷" avatarCls="tool">
        {m.name && (
          <div className="calls">
            <span className="call">
              <span className="call-dot" />
              {m.name}
            </span>
          </div>
        )}
        <pre className="tool-out">{m.content}</pre>
      </Row>
    );
  }

  if (m.type === "ai") {
    const hasThink = !!m.thinking;
    const hasText = !!m.content;
    const hasCalls = (m.tool_calls?.length ?? 0) > 0;
    if (!hasThink && !hasText && !hasCalls) return null;
    return (
      <Row side="left" avatar="◆" avatarCls="agent">
        {hasThink && (
          <ThinkingBlock
            text={m.thinking}
            live={!!m.thinkingLive}
            collapsed={!!m.thinkingCollapsed}
            onToggle={m.onToggleThink}
          />
        )}
        {hasCalls && (
          <div className="calls">
            {m.tool_calls.map((c, i) => (
              <span className="call" key={i}>
                <span className="call-dot" />
                calling <b>{c.name}</b>
              </span>
            ))}
          </div>
        )}
        {hasText && (
          <div className="bubble agent">
            <AgentText text={m.content} streaming={!!m.streaming} />
          </div>
        )}
      </Row>
    );
  }

  if (m.type === "error") {
    return (
      <Row side="left" avatar="!" avatarCls="tool err-avatar">
        <pre className="tool-out err">{m.content}</pre>
      </Row>
    );
  }

  return null;
}

/* ---------- approval ---------- */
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
  const args = Object.entries(req.args ?? {});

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

/* ---------- empty + settings ---------- */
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

function HitlSettings({ gates, onChange, open, onClose }) {
  if (!open) return null;
  return (
    <div className="settings-backdrop" onClick={onClose}>
      <div
        className="settings-panel in"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="HITL settings"
      >
        <div className="settings-head">
          <div>
            <h3>HITL gates</h3>
            <p>Pause for approval before each tool runs</p>
          </div>
          <button className="settings-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <ul className="gate-list">
          {Object.keys(DEFAULT_GATES).map((name) => (
            <li key={name} className="gate-row">
              <div className="gate-meta">
                <span className="gate-name">{TOOL_LABELS[name] ?? name}</span>
                <span className="gate-id">{name}</span>
              </div>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={!!gates[name]}
                  onChange={(e) => onChange({ ...gates, [name]: e.target.checked })}
                />
                <span className="toggle-track" />
              </label>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ---------- app ---------- */
export default function App() {
  const [threadId] = useState(newThreadId);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [interrupt, setInterrupt] = useState(null);
  const [error, setError] = useState(null);
  const [gates, setGates] = useState(loadGates);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const endRef = useRef(null);
  const aiIdRef = useRef(null);

  const setGatesPersist = (next) => {
    setGates(next);
    localStorage.setItem(GATES_KEY, JSON.stringify(next));
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, interrupt, loading]);

  const patchAi = (id, fn) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? fn(m) : m)));
  };

  const ensureAi = () => {
    if (aiIdRef.current) return aiIdRef.current;
    const id = `ai-${Date.now()}`;
    aiIdRef.current = id;
    setMessages((prev) => [
      ...prev,
      {
        id,
        type: "ai",
        content: "",
        thinking: "",
        thinkingLive: false,
        thinkingCollapsed: false,
        tool_calls: [],
        streaming: true,
      },
    ]);
    return id;
  };

  const handleEvent = (ev) => {
    if (ev.type === "thinking") {
      const id = ensureAi();
      patchAi(id, (m) => ({
        ...m,
        thinking: (m.thinking || "") + (ev.text || ""),
        thinkingLive: true,
        thinkingCollapsed: false,
      }));
      return;
    }
    if (ev.type === "token") {
      const id = ensureAi();
      patchAi(id, (m) => ({
        ...m,
        content: (m.content || "") + (ev.text || ""),
        thinkingLive: false,
        thinkingCollapsed: m.thinking ? true : m.thinkingCollapsed,
        streaming: true,
      }));
      return;
    }
    if (ev.type === "tool_call") {
      const id = ensureAi();
      patchAi(id, (m) => {
        const calls = m.tool_calls || [];
        if (calls.some((c) => c.name === ev.name)) return { ...m, thinkingLive: false };
        return { ...m, tool_calls: [...calls, { name: ev.name }], thinkingLive: false };
      });
      return;
    }
    if (ev.type === "tool") {
      setMessages((prev) => [
        ...prev,
        {
          id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "tool",
          name: ev.name,
          content: ev.text || "",
        },
      ]);
      aiIdRef.current = null; // next AI tokens start a new bubble after tools
      return;
    }
    if (ev.type === "interrupt") {
      setInterrupt(ev.value);
      return;
    }
    if (ev.type === "error") {
      setError(ev.message || "Unknown error");
      return;
    }
    if (ev.type === "done") {
      if (aiIdRef.current) {
        const id = aiIdRef.current;
        patchAi(id, (m) => ({
          ...m,
          streaming: false,
          thinkingLive: false,
          thinkingCollapsed: m.thinking ? true : m.thinkingCollapsed,
        }));
      }
    }
  };

  const runStream = async (url, body) => {
    setLoading(true);
    setError(null);
    setInterrupt(null);
    aiIdRef.current = null;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      await readSse(res, handleEvent);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setLoading(false);
      if (aiIdRef.current) {
        const id = aiIdRef.current;
        patchAi(id, (m) => ({ ...m, streaming: false, thinkingLive: false }));
      }
    }
  };

  const send = () => {
    const text = input.trim();
    if (!text || loading) return;
    setMessages((prev) => [...prev, { id: `h-${Date.now()}`, type: "human", content: text }]);
    setInput("");
    runStream(`${API_URL}/chat/stream`, {
      thread_id: threadId,
      message: text,
      hitl_gates: gates,
    });
  };

  const resume = (resumeVal) => {
    setInterrupt(null);
    runStream(`${API_URL}/chat/resume`, {
      thread_id: threadId,
      decisions: resumeVal.decisions,
      hitl_gates: gates,
    });
  };

  const displayMessages = messages.map((m) => {
    if (m.type !== "ai") return m;
    return {
      ...m,
      onToggleThink: () =>
        patchAi(m.id, (x) => ({ ...x, thinkingCollapsed: !x.thinkingCollapsed })),
    };
  });

  const lastAi = [...messages].reverse().find((m) => m.type === "ai");
  const hasStreamContent =
    lastAi && (lastAi.content || lastAi.thinking || (lastAi.tool_calls?.length ?? 0) > 0);
  const showLoader = loading && !interrupt && !hasStreamContent;

  const status = interrupt ? "await" : loading ? "busy" : "idle";
  const statusLabel = { await: "awaiting you", busy: "working", idle: "ready" }[status];
  const gatedCount = Object.values(gates).filter(Boolean).length;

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
        <div className="header-actions">
          <button
            className={`settings-btn ${settingsOpen ? "open" : ""}`}
            onClick={() => setSettingsOpen(true)}
            aria-label="HITL settings"
            title="HITL settings"
          >
            <span className="settings-glyph">⚙</span>
            <span className="settings-count">{gatedCount}</span>
          </button>
          <div className={`status ${status}`}>
            <span className="status-dot" />
            {statusLabel}
          </div>
        </div>
      </header>

      <HitlSettings
        gates={gates}
        onChange={setGatesPersist}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />

      <main>
        {messages.length === 0 && !loading ? (
          <EmptyState onPick={setInput} />
        ) : (
          <div className="chat">
            {displayMessages.map((m) => (
              <MessageRow key={m.id} m={m} />
            ))}

            {showLoader && (
              <Row side="left" avatar="◆" avatarCls="agent">
                <div className="bubble agent">
                  <TypingLoader label="Working" />
                </div>
              </Row>
            )}

            {interrupt && (
              <ApprovalPanel
                key={JSON.stringify(interrupt.action_requests)}
                value={interrupt}
                onResume={resume}
              />
            )}

            {error && (
              <Row side="left" avatar="!" avatarCls="tool err-avatar">
                <pre className="tool-out err">{error}</pre>
              </Row>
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
            disabled={loading || !input.trim()}
            aria-label="Send"
          >
            <span>↵</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
