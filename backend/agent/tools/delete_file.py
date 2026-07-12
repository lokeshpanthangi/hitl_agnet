from langchain_core.tools import tool


@tool
def delete_file(path: str) -> str:
    """Delete a file at the given path. CRITICAL/destructive — gated by human approval."""
    # ponytail: mocked — no real deletion. Wire a real fs delete behind the same HITL gate later.
    return f"[MOCK DELETE] removed {path}"
