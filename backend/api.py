"""Chat / HITL API routes (SSE). Mounted by root main.py."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from langchain_core.messages import AIMessageChunk, ToolMessage
from langgraph.types import Command
from pydantic import BaseModel, Field

from backend.core.hitl import DEFAULT_GATES

router = APIRouter()
agent = None

OUT_DIR = Path("output").resolve()
_FILE_NAME_RE = re.compile(r"([\w.-]+\.(?:pdf|docx))", re.IGNORECASE)


def init_agent(built) -> None:
    global agent
    agent = built


class ChatRequest(BaseModel):
    thread_id: str
    message: str
    hitl_gates: dict[str, bool] = Field(default_factory=lambda: dict(DEFAULT_GATES))


class ResumeRequest(BaseModel):
    thread_id: str
    decisions: list[dict[str, Any]]
    hitl_gates: dict[str, bool] = Field(default_factory=lambda: dict(DEFAULT_GATES))


def _sse(payload: dict) -> str:
    return f"data: {json.dumps(payload, default=str)}\n\n"


def _config(thread_id: str, hitl_gates: dict[str, bool]) -> dict:
    return {"configurable": {"thread_id": thread_id, "hitl_gates": hitl_gates}}


def _text_of(content: Any) -> str:
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
            elif isinstance(block, dict) and block.get("type") == "text":
                parts.append(block.get("text") or "")
            elif hasattr(block, "text"):
                parts.append(getattr(block, "text") or "")
        return "".join(parts)
    return str(content)


def _reasoning_of(msg: Any) -> str:
    kwargs = getattr(msg, "additional_kwargs", None) or {}
    for key in ("reasoning_content", "thinking"):
        val = kwargs.get(key)
        if val:
            return val if isinstance(val, str) else str(val)
    content = getattr(msg, "content", None)
    if isinstance(content, list):
        parts = []
        for block in content:
            if isinstance(block, dict) and block.get("type") in ("reasoning", "thinking"):
                parts.append(block.get("thinking") or block.get("text") or "")
        return "".join(parts)
    return ""


def _interrupt_payload(config: dict) -> dict | None:
    snap = agent.get_state(config)
    for task in snap.tasks or ():
        for intr in getattr(task, "interrupts", ()) or ():
            value = getattr(intr, "value", intr)
            if isinstance(value, dict) and value.get("action_requests") is not None:
                return value
            if hasattr(value, "get") and value.get("action_requests") is not None:
                return dict(value)
    values = snap.values or {}
    if "__interrupt__" in values:
        raw = values["__interrupt__"]
        first = raw[0] if isinstance(raw, (list, tuple)) and raw else raw
        value = getattr(first, "value", first)
        return value if isinstance(value, dict) else {"action_requests": [], "review_configs": []}
    return None


def _file_event_from_tool(name: str, text: str) -> dict | None:
    if name not in ("create_pdf", "create_docx") and "Created PDF" not in (text or "") and "Created Word" not in (text or ""):
        return None
    m = _FILE_NAME_RE.search(text or "")
    if not m:
        return None
    return {"type": "file", "name": m.group(1)}


async def _event_stream(run_input: Any, config: dict):
    prev_reasoning = ""
    try:
        async for item in agent.astream(
            run_input,
            config=config,
            stream_mode=["messages", "updates"],
        ):
            if isinstance(item, tuple) and len(item) == 2:
                mode, data = item
            else:
                mode, data = "updates", item

            if mode == "messages":
                msg, _meta = data if isinstance(data, tuple) else (data, {})
                if isinstance(msg, AIMessageChunk) or getattr(msg, "type", None) == "AIMessageChunk":
                    reason = _reasoning_of(msg)
                    if reason and reason != prev_reasoning:
                        delta = reason[len(prev_reasoning) :] if reason.startswith(prev_reasoning) else reason
                        prev_reasoning = reason
                        if delta:
                            yield _sse({"type": "thinking", "text": delta})
                    text = _text_of(getattr(msg, "content", None))
                    if text:
                        yield _sse({"type": "token", "text": text})
                    for call in getattr(msg, "tool_calls", None) or []:
                        name = call.get("name") if isinstance(call, dict) else getattr(call, "name", None)
                        if name:
                            yield _sse({"type": "tool_call", "name": name})
                elif isinstance(msg, ToolMessage) or getattr(msg, "type", None) == "tool":
                    tool_name = getattr(msg, "name", None) or ""
                    tool_text = _text_of(getattr(msg, "content", None))
                    yield _sse({"type": "tool", "name": tool_name, "text": tool_text})
                    file_ev = _file_event_from_tool(tool_name, tool_text)
                    if file_ev:
                        yield _sse(file_ev)

            elif mode == "updates" and isinstance(data, dict):
                for node_out in data.values():
                    if not isinstance(node_out, dict):
                        continue
                    for msg in node_out.get("messages") or []:
                        if isinstance(msg, ToolMessage) or getattr(msg, "type", None) == "tool":
                            tool_name = getattr(msg, "name", None) or ""
                            tool_text = _text_of(getattr(msg, "content", None))
                            yield _sse({"type": "tool", "name": tool_name, "text": tool_text})
                            file_ev = _file_event_from_tool(tool_name, tool_text)
                            if file_ev:
                                yield _sse(file_ev)

        interrupt = _interrupt_payload(config)
        if interrupt:
            yield _sse({"type": "interrupt", "value": interrupt})
        yield _sse({"type": "done"})
    except Exception as e:
        yield _sse({"type": "error", "message": str(e)})


@router.get("/health")
def health():
    return {"ok": True}


@router.get("/files/{filename}")
def download_file(filename: str):
    """Serve a generated PDF/DOCX from output/ (basename only — no path traversal)."""
    safe = Path(filename).name
    if safe != filename or not _FILE_NAME_RE.fullmatch(safe):
        raise HTTPException(status_code=400, detail="Invalid filename")
    OUT_DIR.mkdir(exist_ok=True)
    path = (OUT_DIR / safe).resolve()
    if not str(path).startswith(str(OUT_DIR)) or not path.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    media = "application/pdf" if safe.lower().endswith(".pdf") else (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    return FileResponse(path, media_type=media, filename=safe)


@router.post("/chat/stream")
async def chat_stream(body: ChatRequest):
    config = _config(body.thread_id, body.hitl_gates)
    run_input = {"messages": [("user", body.message)]}
    return StreamingResponse(
        _event_stream(run_input, config),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/chat/resume")
async def chat_resume(body: ResumeRequest):
    config = _config(body.thread_id, body.hitl_gates)
    run_input = Command(resume={"decisions": body.decisions})
    return StreamingResponse(
        _event_stream(run_input, config),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
