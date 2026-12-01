from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import Any
from typing import Optional

from function_agent import (
    run,
    alxValue,
    bpeEncode,
    cipher,
    decipher,
    gridWalker,
    isBalanced,
    scoreword,
    sortAscending,
    daysToDeadline
)

app = FastAPI(title="Upcode API", description="API for the Upcode hobbyist AI assistant.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# Register available functions
function_map = {
    "alxValue": alxValue,
    "bpeEncode": bpeEncode,
    "cipher": cipher,
    "decipher": decipher,
    "gridWalker": gridWalker,
    "isBalanced": isBalanced,
    "scoreword": scoreword,
    "sortAscending": sortAscending,
    "daysToDeadline": daysToDeadline
}


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    session_id: Optional[str] = Field(default=None, min_length=8, max_length=80)


class FunctionRequest(BaseModel):
    function: str
    arguments: dict[str, Any]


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
    except Exception as error:
        raise HTTPException(
            status_code=502,
            detail="Upcode could not reach the AI service. Please try again."
        ) from error


@app.post("/functions")
def execute_function(request: FunctionRequest):

    selected_function = function_map.get(request.function)

    if selected_function is None:
        raise HTTPException(
            status_code=404,
            detail="Function not found"
        )

    try:
        result = selected_function(**request.arguments)
        return {"function": request.function, "result": result}

    except TypeError as error:
        raise HTTPException(status_code=400, detail=str(error))
