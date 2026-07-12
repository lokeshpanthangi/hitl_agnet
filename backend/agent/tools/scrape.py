from langchain_core.tools import tool
from scrapling.fetchers import Fetcher


@tool
def scrape(url: str) -> str:
    """Fetch a web page (via Scrapling) and return its visible text. Read-only."""
    try:
        page = Fetcher.get(url, timeout=30)
    except Exception as e:  # bad URL / network — hand the agent a message, don't crash the run
        return f"Scrape failed for {url}: {e}"
    text = page.get_all_text() or ""
    return text[:5000]  # ponytail: cap to keep context manageable; paginate if full pages needed
