import logging
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from function_agent import run

logger = logging.getLogger(__name__)

app = FastAPI(
    title="Upcode API",
    description="API for the Upcode hobbyist AI assistant."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://ckkoranteng16-spec.github.io",
        "http://localhost:5500",
        "http://127.0.0.1:5500",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    session_id: Optional[str] = Field(default=None, min_length=8, max_length=80)


@app.get("/")
def home():
    return {"message": "Upcode API is running!"}


@app.post("/chat")
def chat(request: ChatRequest):
    message = request.message.strip()
    if not message:
        raise HTTPException(status_code=422, detail="Message cannot be empty.")

    try:
        response = run(message, session_id=request.session_id)
        return {"response": response}
    except Exception:
        logger.exception("Upcode failed to process a chat request.")
        raise HTTPException(
            status_code=502,
            detail="Upcode could not reach the AI service. Please try again."
        )
