"""Smallest check that fails if the HITL gate breaks.

Hits Ollama Cloud (needs OLLAMA_API_KEY in .env). Run:  python test_hitl.py
"""
from langgraph.checkpoint.memory import InMemorySaver

from backend.agent.graph import build_agent
from backend.core.hitl import approve


def main():
    agent = build_agent(InMemorySaver())
    cfg = {"configurable": {"thread_id": "test"}}

    r = agent.invoke(
        {"messages": [("user", "Delete the file notes/old_draft.txt")]}, cfg
    )
    assert "__interrupt__" in r, "critical tool did NOT pause"
    payload = r["__interrupt__"][0].value
    # delete_file is mocked, so approving it below has no side effects (send_email is real SMTP)
    assert payload["action_requests"][0]["name"] == "delete_file"
    assert "approve" in payload["review_configs"][0]["allowed_decisions"]

    r2 = agent.invoke(approve(), cfg)
    assert "__interrupt__" not in r2, "approve did not resume"
    assert any("[MOCK DELETE]" in str(m.content) for m in r2["messages"]), "tool never ran"
    print("HITL OK: paused, approved, resumed, tool ran")


if __name__ == "__main__":
    main()
