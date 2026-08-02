"""HITL config + resume helpers.

deepagents' `interrupt_on` IS the human-in-the-loop mechanism. This module holds its
config in one place, plus tiny helpers that build the `Command(resume=...)` payloads so
callers (CLI, API) don't repeat the decision schema.

All custom tools are listed in INTERRUPT_ON. Each has a `when` predicate that reads
`configurable.hitl_gates` from the run config (UI toggles). Missing config → DEFAULT_GATES.
"""
from langgraph.config import get_config
from langgraph.types import Command

TOOL_NAMES = ("search", "scrape", "send_email", "delete_file", "create_pdf", "create_docx")

DEFAULT_GATES = {
    "search": False,
    "scrape": False,
    "send_email": True,
    "delete_file": True,
    "create_pdf": False,
    "create_docx": False,
}

_FULL = ["approve", "edit", "reject", "respond"]
_DESTRUCTIVE = ["approve", "reject"]


def _gate(tool_name: str):
    def when(_req) -> bool:
        try:
            cfg = get_config().get("configurable", {}) or {}
        except RuntimeError:
            cfg = {}
        gates = cfg.get("hitl_gates") or DEFAULT_GATES
        return bool(gates.get(tool_name, DEFAULT_GATES.get(tool_name, False)))

    return when


INTERRUPT_ON = {
    name: {
        "allowed_decisions": _DESTRUCTIVE if name == "delete_file" else _FULL,
        "when": _gate(name),
    }
    for name in TOOL_NAMES
}


def approve() -> Command:
    return Command(resume={"decisions": [{"type": "approve"}]})


def reject(message: str = "") -> Command:
    return Command(resume={"decisions": [{"type": "reject", "message": message}]})


def edit(tool_name: str, args: dict) -> Command:
    return Command(resume={"decisions": [{"type": "edit",
                                          "edited_action": {"name": tool_name, "args": args}}]})


def respond(message: str) -> Command:
    return Command(resume={"decisions": [{"type": "respond", "message": message}]})
