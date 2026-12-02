# PromptUI

Describe a UI in plain English and get a live, validated React preview plus exportable JSX.

**Stack:** Next.js 14 (App Router), React 18, Groq / Gemini LLM APIs (free tiers), NDJSON streaming.

## How it works
1. **Planner agent** turns the request into a short layout plan.
2. **Generator agent** outputs a JSON description of the UI using only a fixed component library (no HTML, CSS or code from the model).
3. **Validator** checks every component and prop against a schema. If anything is invalid, the errors are sent back to the AI for automatic repair (up to 2 retries).
4. The validated JSON is rendered by real React components in a live preview and can be exported as JSON or deterministic JSX.
5. Refine mode sends the current design back to the AI, so edits are incremental, not full rewrites.

## Why JSON instead of generated code
The model never produces executable code, so there is nothing to sandbox, output is predictable, and the same validator guards the renderer.

## Run locally
```bash
npm install
cp .env.example .env.local   # add GROQ_API_KEY
npm run dev                  # http://localhost:3000
```

## Deploy
Import the repo on Vercel, add `GROQ_API_KEY` (and optionally `GEMINI_API_KEY`) as environment variables, and deploy.

## Ideas to extend
- Auth and a database for saved projects
- Convert to TypeScript and add tests for the validator
- More components and a theme/token system

## Blueprint mode
Type a website URL or describe a site. A **page reader** extracts structure (headings, navigation, CTAs, tech hints) with SSRF protection (public hosts only, no private IPs, capped size and time), an **Analyst** agent summarizes the site, and a **UX Architect** agent outputs a typed blueprint: pages and sections, components (flagged if missing from the library), design tokens, build order and risks. Model output is normalized and validated before display, and each page links straight into the generator.
Limits: only static HTML is read (not JavaScript-rendered content), and some sites block bots.
