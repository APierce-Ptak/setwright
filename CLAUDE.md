# Setstage

Desktop app for set designers, scene shops and producers. It reads a script, drafts a stage set in 3D, and produces the cut list, paint, budget and files for other tools.

Read `docs/HANDOFF.md` before planning work. Read `docs/CONTRACT.md` before changing code.

## Commands

- `npm start`: preview at http://localhost:8123
- `npm test`: engine tests. Run after every change.

## Rules

- `src/engine` never touches the DOM. `src/ui` holds all screen code.
- Units are inches. x is right as the audience sees it, y is up, z is toward the audience.
- `parts(piece)` is the single source of truth. The 3D view, cut list and exports all read it. Never keep a second copy of dimensions.
- Code does the arithmetic, never the AI. The AI only drafts pieces and links them to script lines.
- Every project, opened or AI-written, goes through `clean()`. Treat scripts, imported files and AI answers as hostile data. Escape them before they reach HTML.
- Every piece links to a script line. Changes go both ways, and changing the script from the set always asks first.
- Never present placeholder prices as real. Never claim the tool verifies structural strength.
- API keys never reach the page and never ship inside the app.
- Do not change the benchmark answer key or first drafts to raise a score.

## The owner

Austin directs the product and is not writing the code day to day. Explain choices in plain words, say why, and say what was not tested. Ask before starting multiple workers.
