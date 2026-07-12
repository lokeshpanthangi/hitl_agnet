"""HITL config + resume helpers.

deepagents' `interrupt_on` IS the human-in-the-loop mechanism. This module holds its
config in one place, plus tiny helpers that build the `Command(resume=...)` payloads so
callers (CLI, API) don't repeat the decision schema.

Tools NOT listed in INTERRUPT_ON run without pausing (e.g. `search`, deepagents' built-in
`read_file`). Listed tools pause and wait for a human decision.
"""
from langgraph.types import Command

INTERRUPT_ON = {
    "send_email": True,  # full: approve / edit / reject / respond
    "delete_file": {"allowed_decisions": ["approve", "reject"]},  # destructive: no editing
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
