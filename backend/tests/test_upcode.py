import os
import sys
from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Make backend modules importable when pytest is run from the repository root.
BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))
os.environ.setdefault("GEMINI_API_KEY", "test-key")

import api
import function_agent as agent


@pytest.fixture
def client(monkeypatch):
    # Keep API tests independent of live Gemini calls.
    monkeypatch.setattr(api, "run", lambda message, session_id=None: f"Echo: {message}")
    return TestClient(api.app)


def test_health_endpoint(client):
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"message": "Upcode API is running!"}
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"


def test_chat_returns_agent_response(client):
    response = client.post(
        "/chat",
        json={"message": "Hello Upcode", "session_id": "test-session-001"},
    )
    assert response.status_code == 200
    assert response.json() == {"response": "Echo: Hello Upcode"}
    assert response.headers["Cache-Control"] == "no-store"


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"message": ""},
        {"message": "x" * 4001},
        {"message": "Hello", "session_id": "tiny"},
        {"message": "Hello", "unexpected": "field"},
    ],
)
def test_chat_rejects_invalid_payloads(client, payload):
    response = client.post("/chat", json=payload)
    assert response.status_code == 422


def test_chat_converts_agent_failure_to_generic_502(client, monkeypatch):
    def fail(*args, **kwargs):
        raise RuntimeError("private upstream detail")

    monkeypatch.setattr(api, "run", fail)
    response = client.post("/chat", json={"message": "Hello"})
    assert response.status_code == 502
    assert response.json() == {
        "detail": "Upcode could not reach the AI service. Please try again."
    }
    assert "private upstream detail" not in response.text


def test_chat_rate_limit_returns_429(client):
    # Reset the in-memory limiter so this test is deterministic.
    api.limiter._storage.reset()
    statuses = [
        client.post("/chat", json={"message": f"message {index}"}).status_code
        for index in range(11)
    ]
    assert statuses[:10] == [200] * 10
    assert statuses[10] == 429


def test_alx_value_handles_empty_and_unicode_text():
    assert agent.alxValue("")["alx_value"] == 0
    result = agent.alxValue("Aé")
    assert result["ascii_sum"] == ord("A") + ord("é")


def test_bpe_encode_returns_tokens_and_merge_vocabulary():
    tokens, merges = agent.bpeEncode("ababab", 3)
    assert tokens == ["<merge_1>", "<merge_0>"]
    assert merges == {
        "<merge_0>": ("a", "b"),
        "<merge_1>": ("<merge_0>", "<merge_0>"),
    }


def test_bpe_encode_validates_steps():
    with pytest.raises(ValueError):
        agent.bpeEncode("aaaa", 2.5)


def test_decipher_caps_work_at_26_shifts():
    assert len(agent.decipher("abc", 10_000)) == 26
    with pytest.raises(ValueError):
        agent.decipher("abc", 1.5)


def test_cipher_and_decipher_preserve_punctuation():
    encrypted = agent.cipher("Abc XYZ! 123", 2)
    assert encrypted == "Cde ZAB! 123"
    candidates = agent.decipher(encrypted, 2)
    assert candidates[1]["message"] == "Abc XYZ! 123"


def test_grid_walker_ignores_unknown_commands():
    result = agent.gridWalker("UR?DL")
    assert result["final_position"] == (0, 0)
    assert result["manhattan_distance"] == 0
    assert result["unique_positions"] == 4
    assert result["furthest_distance_travelled"] == 2


@pytest.mark.parametrize(
    ("value", "expected"),
    [("{[()]}", True), ("([)]", False), ("(((", False), ("", True)],
)
def test_is_balanced(value, expected):
    assert agent.isBalanced(value) is expected


def test_scoreword_and_sort_ascending():
    assert agent.scoreword("letter") == 3
    assert agent.scoreword("!!!") == 0
    assert agent.sortAscending("cba") == "abc"


def test_days_to_deadline_parses_supported_formats():
    tomorrow = date.today() + timedelta(days=1)
    numeric = tomorrow.strftime("%d/%m/%Y")
    written = tomorrow.strftime("%d %B %Y")
    assert agent.daysToDeadline(numeric)["total_days_remaining"] == 1
    assert agent.daysToDeadline(written)["total_days_remaining"] == 1
    assert "error" in agent.daysToDeadline("not a date")


def test_active_sessions_are_not_evicted(monkeypatch):
    monkeypatch.setattr(agent, "create_chat", lambda: object())
    with agent.session_lock:
        agent.chat_sessions.clear()
        for index in range(agent.MAX_CHAT_SESSIONS):
            agent.chat_sessions[str(index)] = {
                "chat": object(),
                "lock": agent.Lock(),
                "active": 1,
            }

    entry = agent.get_chat_entry("new-active-session")
    assert entry["active"] == 1
    with agent.session_lock:
        assert len(agent.chat_sessions) == agent.MAX_CHAT_SESSIONS + 1
        assert "new-active-session" in agent.chat_sessions
        assert all(
            session["active"] == 1 for session in agent.chat_sessions.values()
        )

    with agent.session_lock:
        entry["active"] -= 1
        agent.trim_chat_sessions()
        assert len(agent.chat_sessions) == agent.MAX_CHAT_SESSIONS
        assert "new-active-session" not in agent.chat_sessions


@pytest.mark.parametrize(
    ("word", "expected"),
    [
        ("Racecar", True),
        ("never odd or even", True),
        ("hello", False),
        ("A", None),
        ("", None),
    ],
)
def test_is_palindrome(word, expected):
    result = agent.isPalindrome(word)
    assert result["is_palindrome"] is expected
    if expected is None:
        assert result["message"] == "Input must be more than one character."
