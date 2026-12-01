import logging
from typing import Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from function_agent import run

logger = logging.getLogger(__name__)

# Per-client limits for the public chat endpoint.
# SlowAPI uses in-memory storage by default, suitable for a single instance.
# Use shared Redis storage if the backend is scaled across workers or instances.
limiter = Limiter(key_func=get_remote_address)

app = FastAPI(
    title="Upcode API",
    description="API for the Upcode hobbyist AI assistant."
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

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

@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if request.url.path == "/chat":
        response.headers["Cache-Control"] = "no-store"
    return response


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(min_length=1, max_length=4000)
    session_id: Optional[str] = Field(default=None, min_length=8, max_length=80)


@app.get("/")
def home():
    return {"message": "Upcode API is running!"}


@app.post("/chat")
@limiter.limit("10/minute")
@limiter.limit("60/hour")
def chat(request: Request, payload: ChatRequest):
    message = payload.message.strip()
    if not message:
        raise HTTPException(status_code=422, detail="Message cannot be empty.")

    try:
        response = run(message, session_id=payload.session_id)
        return {"response": response}
    except Exception:
        logger.exception("Upcode failed to process a chat request.")
        raise HTTPException(
            status_code=502,
            detail="Upcode could not reach the AI service. Please try again."
        )
