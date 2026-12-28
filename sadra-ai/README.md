# SADRA AI

A Persian RTL AI chat website. The API key is kept on the server and is never sent to the browser.

## Local run

1. Install Node.js 18 or newer.
2. In this directory run `npm install`.
3. Copy `.env.example` to `.env` and fill in:
   - `AI_API_KEY`: your provider API key
   - `AI_BASE_URL`: provider's OpenAI-compatible API base URL
   - `AI_MODEL`: exact model identifier enabled for your account
4. Run `npm start` and open `http://localhost:3000`.

## Deploy on Render

Create a **Web Service** from this repository:
- Root Directory: `sadra-ai`
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`

Then add the following under Render > Environment:
- `AI_API_KEY`
- `AI_BASE_URL`
- `AI_MODEL`

Save and deploy. Do not put a real key in GitHub files, browser JavaScript, screenshots, or chat messages.

## Provider compatibility

This first version expects an API that supports the OpenAI-compatible `POST /chat/completions` format. Set the base URL and exact model name supplied by your AI provider. A wrong base URL, key, model name, exhausted quota, or disabled billing can prevent responses.

## Included protections

- API key stored only in server environment variables.
- Basic per-IP request limit.
- Request size and message length limits.
- Browser never receives the API key.
- No user conversation database; chat history stays in the current browser session.
