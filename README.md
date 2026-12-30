# Setstage

Reads a script, drafts a stage set in 3D, and produces the cut list, paint, budget and files other tools can open.

## Try it on Windows

1. Install Node.js 22 or later from nodejs.org.
2. Open this folder in a terminal.
3. Run `npm start`, then open http://localhost:8123 in Chrome or Edge.

Drafting sets from your own script and saving files work only in the desktop app.

## Desktop app

- `npm install` once, then `npm run desktop` to run it.
- `npm run dist:win` builds the Windows installer into `dist/`.
- `npm run period-test` checks how much period detail the AI gets right on the three test plays. See docs/HANDOFF.md, "Period test". Add `-- --practice` for a free dry run.
- To draft sets from a script, open the Script tab, choose Claude or ChatGPT under "AI service", and paste an API key. Claude keys come from platform.claude.com; OpenAI keys come from platform.openai.com. Reading a script is billed to that account.

Run `npm test` to check the engine.

## What is where

| Path | What it holds |
|---|---|
| `desktop` | The Electron shell: window, files, keys, script reading through Claude or ChatGPT. |
| `src/engine` | The set engine: pieces, cut lists, script links, scoring, exports. No screen code. |
| `src/ui/app.js` | The panels and the 3D view. |
| `test` | Engine tests. |
| `docs/CONTRACT.md` | Units, coordinates and data shapes. Read this before changing code. |
| `docs/PLAN.md` | Decisions made and work left. |
