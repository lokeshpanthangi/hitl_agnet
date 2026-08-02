"""FastAPI entrypoint.

Run from repo root:
  uvicorn main:app --reload --port 8000
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.memory import InMemorySaver

from backend.agent.graph import build_agent
from backend.api import init_agent, router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_agent(build_agent(InMemorySaver()))
    yield


app = FastAPI(title="HITL Agent", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
