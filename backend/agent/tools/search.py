from langchain_core.tools import tool


@tool
def search(query: str) -> str:
    """Search the web for a query and return short results. Read-only, runs without approval."""
    # ponytail: mocked — swap for a real search (Tavily/DuckDuckGo) behind the same signature when needed
    return f"[MOCK SEARCH] Top results for {query!r}: 1) Example A  2) Example B  3) Example C"
