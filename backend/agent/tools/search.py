from langchain_core.tools import tool
from tavily import TavilyClient
import os
from dotenv import load_dotenv

load_dotenv()


@tool
def search(query: str) -> str:
    """Search the web for a query and return short results. Read-only, runs without approval."""
    key = os.environ.get("TAVILY_API_KEY", "")
    if not key:
        return "Search failed: TAVILY_API_KEY is not set in .env"
    client = TavilyClient(api_key=key)
    result = client.search(query, max_results=5)
    hits = result.get("results") or []
    if not hits:
        return f"No results for {query!r}"
    lines = []
    for h in hits:
        title = h.get("title") or "(untitled)"
        url = h.get("url") or ""
        content = (h.get("content") or "").strip()
        lines.append(f"- {title}: {url}\n  {content}")
    return "\n".join(lines)
