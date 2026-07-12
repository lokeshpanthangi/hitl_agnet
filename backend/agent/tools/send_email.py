from langchain_core.tools import tool


@tool
def send_email(to: str, subject: str, body: str) -> str:
    """Send an email to a recipient. CRITICAL — gated by human approval before it runs."""
    # ponytail: mocked — no real send. Wire SMTP / an email API behind the same HITL gate later.
    return f"[MOCK EMAIL] sent to {to} | subject: {subject!r} | body: {body!r}"
