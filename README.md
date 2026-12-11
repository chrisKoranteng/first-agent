# Upcode

Upcode is a hobbyist-built AI assistant created by Chris. It uses Google's Gemini API and function calling to connect natural-language requests with a collection of Python utilities.

## What it does

- Answers general questions through the Gemini model.
- Selects and runs relevant Python functions when a request calls for them.
- Exposes the assistant through a FastAPI backend.
- Provides a responsive web chat interface that can be installed as a Progressive Web App (PWA).

## Project structure

```text
first-agent/
├── docs/
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── sw.js
│   ├── icons/
│   └── profile.png and social icons
└── backend/
    ├── api.py
    ├── app.py
    ├── function_agent.py
    ├── requirements.txt
    ├── requirements-dev.txt
    └── tests/
        └── test_upcode.py
```

## Available Python tools

1. `alxValue()` — calculates a character-code sum and certification status.
2. `bpeEncode()` — demonstrates simplified Byte Pair Encoding and returns a token list plus its merge vocabulary.
3. `cipher()` — applies a letter-shifting cipher.
4. `decipher()` — generates possible decoded messages for a range of shifts.
5. `gridWalker()` — analyses movement through a two-dimensional grid.
6. `isBalanced()` — checks whether brackets are correctly balanced.
7. `scoreword()` — calculates a score based on word length and repeated letters.
8. `sortAscending()` — sorts characters by Unicode value.
9. `daysToDeadline()` — calculates the time remaining until a date.
10. `isPalindrome()` — checks whether a word or phrase reads the same forwards and backwards, ignoring spaces and letter case.

These are small demonstration utilities, not a claim that Upcode is a general-purpose coding or execution environment.

## Technology

- Python
- Google Gemini API and Google Gen AI SDK
- FastAPI and Pydantic
- SlowAPI for API rate limiting
- Gradio (optional interface)
- HTML, CSS and JavaScript
- GitHub Pages and a service worker for the PWA

## Run locally

### 1. Clone the repository

```bash
git clone https://github.com/chrisKoranteng/first-agent.git
cd first-agent
```

### 2. Create a virtual environment and install dependencies

```bash
python -m venv .venv
```

Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

Install the backend dependencies:

```bash
pip install -r backend/requirements.txt
```

### 3. Configure Gemini

Copy `backend/.env.example` to `backend/.env` and replace the placeholder with your own Gemini API key:

```env
GEMINI_API_KEY=your_api_key_here
```

The backend loads this file from its own directory, or reads `GEMINI_API_KEY` injected by the hosting environment. In production, set `GEMINI_API_KEY` in the EthioDeploy service's Environment Variables/Secrets settings and do not upload a `.env` file. Keep the key out of frontend JavaScript, Git commits, screenshots, logs, and error messages. If a key has ever been exposed, revoke it in Google AI Studio and create a replacement before updating the hosting secret.

### 4. Start the API

```bash
cd backend
uvicorn api:app --reload
```

The API runs locally at `http://127.0.0.1:8000`. Interactive API documentation is available at `http://127.0.0.1:8000/docs`.

## Automated tests

The backend includes regression tests for API validation, generic error responses, rate limiting, chat-session eviction, and the Python utility functions.

Run them from the repository root after installing the backend requirements:

```bash
pip install -r backend/requirements-dev.txt
pytest backend/tests
```

The API tests mock the Gemini call, so they do not send requests to Google's service or require a billable API call. The test suite checks application behavior locally; it does not replace a hosted deployment test or a professional security review.

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | API health check |
| POST | `/chat` | Send a message to Upcode |

Example request to `POST /chat`:

```json
{
  "message": "Check whether these brackets are balanced: {[()]}"
}
```

The API rejects unexpected request fields, adds browser security headers, and marks chat responses as non-cacheable. The API accepts messages up to 4,000 characters. Python tools are invoked internally by the Gemini agent; they are not exposed through a separate public execution endpoint.

## Rate limiting

The public `POST /chat` endpoint is limited per client IP to **10 requests per minute** and **60 requests per hour**. Requests that exceed either limit receive HTTP `429 Too Many Requests`. The health-check endpoint is not subject to this chat limit.

SlowAPI currently uses in-memory storage. This is suitable for a single backend instance, but counters reset when the process restarts and are not shared between multiple workers or instances. A scaled deployment should use shared storage such as Redis. Correct client-IP detection also depends on the hosting proxy forwarding client information safely.

## AI-assisted hardening

The security and reliability hardening of this project was carried out with AI assistance. This included reviewing and improving request validation, CORS configuration, error handling, API rate limiting, response security headers, secret-handling guidance, bounded utility execution, and other backend/frontend safeguards. The project owner directed the changes and remains responsible for reviewing, testing, and maintaining the implementation. AI assistance does not imply that the application has undergone a professional security audit.

## Deployment

- Frontend: [GitHub Pages](https://chrisKoranteng.github.io/first-agent/)
- Source code: [GitHub repository](https://github.com/chrisKoranteng/first-agent)
- Backend: hosted separately and accessed by the frontend through the `/chat` API endpoint.

The frontend and backend are deployed independently. Changes under `docs/` require a frontend deployment; changes under `backend/` require a backend redeployment.

Chat history is isolated by browser session and kept in backend memory. It is cleared when the backend restarts, and the in-memory session cache is bounded to 100 sessions. Turns within one session are processed sequentially.

## Notes

Upcode is an ongoing learning project. The PWA shell can be opened after installation, but sending messages requires an internet connection and an available backend. Rate limiting helps reduce accidental or excessive API usage, but it is not a substitute for authentication, abuse monitoring, or hosting-level protections. Do not submit passwords, API keys, or other sensitive information.
