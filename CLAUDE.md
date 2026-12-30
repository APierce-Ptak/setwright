# Setstage

Desktop app for set designers, scene shops and producers. It reads a script, drafts a stage set in 3D, and produces the cut list, paint, budget and files for other tools.

Read `docs/HANDOFF.md` before planning work. Read `docs/CONTRACT.md` before changing code.

## Commands

- `npm start`: preview at http://localhost:8123
- `npm test`: engine tests. Run after every change.
- `npm run lint`: ESLint and Prettier. Must pass before every commit.
- `npm run e2e`: drives the real desktop app. Run before merging a branch.

## Engineering standards

Code is written for the people who will read and change it, not for the AI writing it. Act as a senior engineering partner: apply these by default, without being asked.

- **Names say what things are.** `project`, `sceneIndex`, `selectedPieceId`, not `P`, `si`, `sel`. Single letters only for short loop counters and math.
- **One job per function**, short enough to read on one screen. If a description needs "and", split it.
- **Abstract and reuse.** When the same logic appears twice, make it one named function. Keep shared state in one clearly named place, changed through a few functions.
- **Readable layout.** Lines of 100 characters or fewer (Prettier enforces this). A comment at the top of every file and above every non-obvious function, saying what it is for and why.
- **Never copy a bad existing style to stay consistent.** Fix it, or flag it to Austin the first time it is seen.
- **Say problems up front**, inherited or new, with the cost and a proposed fix. Do not leave them only in a notes file.
- **Small steps.** Change one thing, run lint and tests, commit. Work on a branch; merge to `main` only when lint, unit tests and e2e pass.
- **Work out expected results before writing them into a test.**
- **Ask Austin about product decisions**, not about whether to do the job properly.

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
