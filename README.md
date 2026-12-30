# Setstage

Reads a script, drafts a stage set in 3D, and produces the cut list, paint, budget and files other tools can open.

## Try it on Windows

1. Install Node.js 22 or later from nodejs.org.
2. Open this folder in a terminal.
3. Run `npm start`, then open http://localhost:8123 in Chrome or Edge.

Drafting sets from your own script does not work here yet. Saving files works only in the desktop app.

## Desktop app

- `npm install` once, then `npm run desktop` to run it.
- `npm run dist:win` builds the Windows installer into `dist/`.

Run `npm test` to check the engine.

## What is where

| Path | What it holds |
|---|---|
| `desktop` | The Electron shell: window, files, keys. |
| `src/engine` | The set engine: pieces, cut lists, script links, scoring, exports. No screen code. |
| `src/ui/app.js` | The panels and the 3D view. |
| `test` | Engine tests. |
| `docs/CONTRACT.md` | Units, coordinates and data shapes. Read this before changing code. |
| `docs/PLAN.md` | Decisions made and work left. |
