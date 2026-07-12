"""Local CLI to exercise the HITL loop without a frontend.

Run from the repo root:  python -m backend.main
Needs OLLAMA_API_KEY in .env. Type a task; when the agent hits a critical tool it pauses
and asks you to approve / reject / edit.
"""
from langgraph.checkpoint.memory import InMemorySaver

from backend.agent.graph import build_agent
from backend.core.hitl import approve, reject, edit

agent = build_agent(InMemorySaver())
config = {"configurable": {"thread_id": "cli-1"}}


def decide(interrupt_value):
    print("\n[PAUSED — critical action]\n", interrupt_value)
    choice = input("approve / reject / edit ? ").strip().lower()
    if choice == "approve":
        return approve()
    if choice == "edit":
        name = input("tool name: ").strip()
        args = input("new args as k=v,k=v: ").strip()
        parsed = dict(kv.split("=", 1) for kv in args.split(",")) if args else {}
        return edit(name, parsed)
    return reject(input("reason (optional): ").strip())


def main():
    result = agent.invoke({"messages": [("user", input("Task: "))]}, config)
    while "__interrupt__" in result:
        result = agent.invoke(decide(result["__interrupt__"]), config)
    print("\n[DONE]\n", result["messages"][-1].content)


if __name__ == "__main__":
    main()
