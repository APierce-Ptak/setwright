# Setwright

Reads a script, drafts a stage set in 3D, and produces the cut list, paint, budget and files other tools can open. (Formerly Setstage: the folder, the settings folder and the page's internal address keep that name, so nothing saved is lost.)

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

## Checks

- `npm test`: engine and desktop unit tests. Run after every change.
- `npm run lint`: ESLint and Prettier, lines of 100 characters or fewer. `npm run format` fixes formatting.
- `npm run e2e`: drives the real desktop app (off-screen) through saving, recovery, security, AI drafting, script links, props, PDFs and every panel.
- A pre-commit hook refuses commits that fail lint or unit tests. Turn it on in a new clone with `git config core.hooksPath .githooks`.
- `bash tools/check-all.sh <folder>`: everything above plus the engine, panel and 3D-view fingerprints compared with baselines in `<folder>`. Use it to prove a rewrite changes nothing.

## What is where

| Path | What it holds |
|---|---|
| `desktop` | The Electron shell: window, page server, files, keys, PDFs, script reading through Claude or ChatGPT. |
| `src/engine` | The set engine: pieces and parts, cut lists, script links, set checks, scoring, plans, build sheets, exports, budget and shop stock, and rough estimates of shop hours and scene change time. No screen code. |
| `src/ui` | The screen: `app.js` starts it; `state.js` holds what it remembers; one file per tab (`script-panel.js`, `set-panel.js`, ...); `panel-events.js`; the 3D view (`view-3d.js`, `controls-3d.js`, `shaders.js`). |
| `test`, `e2e` | Unit tests, and end-to-end tests of the real app. |
| `tools` | Developer tools: safe rename and move across files, dependency maps, deliberate-break testing, fingerprints of engine output, panel HTML and 3D pixels, and a stress test on full-length scripts. Each file says how to run it. |
| `docs/CONTRACT.md` | Units, coordinates, data shapes and rules. Read this before changing code. |
| `docs/HANDOFF.md` | What exists, what was tested and what was not, and the work left. |
