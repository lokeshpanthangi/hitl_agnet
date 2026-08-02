"""The Deep Agent. deepagents builds the LangGraph graph; we supply model + tools + HITL."""
import os

from dotenv import load_dotenv
from langchain_ollama import ChatOllama
from deepagents import create_deep_agent

from backend.agent.tools import (
    search,
    scrape,
    send_email,
    delete_file,
    create_pdf,
    create_docx,
)
from backend.core.hitl import INTERRUPT_ON

load_dotenv()

SYSTEM_PROMPT = (
    "You are a task assistant. Use your tools to help the user. "
    "Searching, scraping web pages, reading files, and creating PDF or Word documents are "
    "safe and run freely. Sending email and deleting files are critical actions — they will "
    "pause for human approval, so call them when the task needs them and let the human decide."
)


def _reasoning():
    raw = os.environ.get("OLLAMA_REASONING", "low").strip().lower()
    if raw in ("true", "1", "yes"):
        return True
    if raw in ("false", "0", "no"):
        return False
    return raw  # low | medium | high for gpt-oss


def build_agent(checkpointer=None):
    model = ChatOllama(
        model=os.environ.get("OLLAMA_MODEL", "gpt-oss:120b"),
        base_url="https://ollama.com",  # Ollama Cloud; native /api path keeps tool-calling intact
        client_kwargs={"headers": {"Authorization": f"Bearer {os.environ.get('OLLAMA_API_KEY', '')}"}},
        temperature=0,
        reasoning=_reasoning(),
    )
    return create_deep_agent(
        model=model,
        tools=[search, scrape, send_email, delete_file, create_pdf, create_docx],
        system_prompt=SYSTEM_PROMPT,
        interrupt_on=INTERRUPT_ON,
        checkpointer=checkpointer,
    )


# Exported for `langgraph dev` — the server injects its own persistence, so no checkpointer here.
agent = build_agent()
