# Setwright

Setwright reads a play or screenplay and drafts a stage set in 3D. Every set piece and prop is linked to the line of the script that calls for it, so when the script changes, you see which pieces are affected. From the set, it produces a cut list, a paint list, a rough budget, ground plans, build sheets and files that CAD programs can open.

It is for set designers, scene shops, technical directors and drama teachers.

> **Early preview.** Setwright is a work in progress. Expect rough edges, and check everything it produces before you build. Prices, shop hours and scene-change times are estimates, and Setwright does not check whether anything is structurally safe.

## Download

1. Open the [Releases page](../../releases) and download `Setwright Setup <version>.exe` (Windows).
2. Run it. The installer is not code-signed yet, so Windows may say "Windows protected your PC". Choose **More info**, then **Run anyway**.

There is no Mac build yet.

## Try it with Macbeth

Setwright comes with all of Macbeth (from Project Gutenberg, public domain). On the Script tab, open **Try a demo: Macbeth**:

- **The banquet scene** or **The whole play**: Claude reads the script and drafts a set for each scene. Sign in with Claude first (see below).
- **Open it already drafted, without AI**: free, no sign-in. Each of the 28 scenes has a first set made from the set pieces and props the script names. Shakespeare's metaphors sometimes fool it ("the travelling lamp" is the sun), so treat it as a starting point.

## What it does

- **Reads a script.** Paste it in, or open a PDF, Final Draft (.fdx), Fountain or text file.
- **Drafts the set.** "Find set pieces in the script" places the pieces the script names, without AI. With an AI service connected, Setwright drafts a fuller set for each scene, including period details. AI suggestions are marked as suggestions.
- **Links the script to the set.** Each piece and prop shows the line that calls for it. If you edit or revise the script, the links follow it, and anything that loses its line is flagged.
- **Checks the set.** It flags overlapping pieces, blocked doorways, pieces off the stage and poor sightlines from the audience.
- **Plans the build.** You get a cut list, plywood layouts, a paint list, a budget against your own prices, build sheets, your shop's stock, and a rough estimate of shop hours with your crew.
- **Runs the show.** Shift plots between scenes, props tracking, props tables for backstage, a scene breakdown and rehearsal tape-out measurements.
- **Exports.** Ground plans and build sheets as PDF (11 × 17), DXF for AutoCAD and Vectorworks, OBJ and glTF 3D models, and CSV for spreadsheets.

## Using AI

AI drafting is optional.

- **Sign in with Claude** (Script tab, "AI service"): Anthropic's sign-in opens in your web browser, Setwright carries on by itself when you approve, and there is no key to copy. It uses your Anthropic developer account (Claude Console, platform.claude.com), which is billed separately from a Claude Pro subscription; Max and Team plans include monthly API credits for it. The sign-in is kept in Setwright's own settings folder and **Sign out** removes it. Setwright uses Anthropic's own sign-in tool, `ant` (Apache-2.0), which ships inside the installer.
- **Or use an API key** from Anthropic (platform.claude.com) or OpenAI (platform.openai.com). The key is encrypted on your computer and is only sent to that service.

When you read a script, its text goes to the AI service you chose, and the cost is billed to your account there.

## Your data

Projects are saved as files on your computer. Setwright has no server and no account of its own. Nothing is sent anywhere unless you use an AI service.

## Build from source

You need Node.js 22 or later.

```
npm install
npm run desktop       # run the desktop app
npm run dist:win      # build the Windows installer into dist/ (fetches the sign-in tool first)
npm start             # browser preview at http://localhost:8123 (no saving files, no AI)
```

### Checks

- `npm test` runs the unit tests.
- `npm run lint` runs ESLint and Prettier (lines of 100 characters or fewer); `npm run format` fixes formatting.
- `npm run e2e` drives the real desktop app off-screen. Set `E2E_VISIBLE=1` to watch it.
- `bash tools/check-all.sh <folder>` runs all of the above and compares the engine's output, the panels and the 3D views with saved baselines in `<folder>`.
- `git config core.hooksPath .githooks` turns on a pre-commit hook that refuses commits failing lint or unit tests.

### What is where

| Path | What it holds |
|---|---|
| `desktop/` | The Electron app: window, files, encrypted keys, PDF printing, and script reading through Claude or ChatGPT. |
| `src/engine/` | The set engine: pieces and their parts, cut lists, script links, set checks, plans, build sheets, exports, budget, stock and estimates. No screen code. |
| `src/ui/` | The screen: one file per tab, the 3D view, and the app's state. |
| `test/`, `e2e/` | Unit tests, and end-to-end tests of the real app. |
| `tools/` | Developer tools, including `play-to-project.mjs`, which turns a plain-text play into a project. Each file says how to run it. |
| `src/demos/` | The Macbeth demo: its script and the set drafted without AI. |
| `docs/CONTRACT.md` | Units, coordinates, data shapes and rules. Read it before changing code. |
| `docs/HANDOFF.md` | What exists, what was tested, and the work left. |

## License

Copyright 2026 APierce-Ptak. All rights reserved. You may view and download this code, but you may not copy, change or distribute it without permission. See [LICENSE](LICENSE).
