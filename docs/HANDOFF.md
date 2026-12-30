# Handoff, December 29, 2026

Everything learned in the claude.ai session that started this project.

## The product

A script goes in. Out comes a set that designers can change quickly and a shop can build.

1. Read the script: places, period, props, and what the action needs.
2. Follow any set description. Where there is none, propose a design that fits the story and period, marked as a suggestion.
3. Show it in 3D: orbit, tilt, zoom, move pieces, pick paint, aim lights.
4. Keep every piece linked to its script line, in both directions.
5. Produce the cut list, plywood layouts, paint, hardware and budget.
6. Later: find suppliers, compare prices, order materials.

Austin's own example of the link: the script says "Bob is hiding in the bushes". If the director changes bushes to tree, the set piece changes. If someone changes the bushes in 3D, a warning asks whether to change the matching script text.

## Decisions

| Decision | Reason |
|---|---|
| Windows first, Mac soon after | Austin asked for an .exe and expects many creative users on Mac. |
| Electron, not Tauri | Tauri was the first pick for its small installer. Mac changed that: Tauri uses WebKit on Mac and Chromium on Windows, so the 3D view would have two engines to support. |
| Internet only while a script is read | Austin's requirement. Everything after the breakdown works offline. |
| Claude or ChatGPT reads the script | Austin's requirement, so the AI layer must be swappable. |
| API keys through a small server of ours, or the user's own key | A key inside an .exe can be extracted. |
| Start with theater, stage 30 x 20 ft | Assumed. Austin was asked "theater, film/TV or both?" and has not answered. |

Suggested but not started: TypeScript, React, Three.js, and SQLite for project files. The code today is plain JavaScript with a hand-written WebGL2 renderer and JSON project files. Three.js earns its place when curves, textures and imported models are needed.

## What exists

| File | Notes |
|---|---|
| `engine/parts.js` | 30 piece types, each built from real lumber sizes and 4x8 sheets. `m:''` is decoration that is shown but never cut. `hide` is a blank that is cut but not shown. |
| `engine/link.js` | `VOC` maps script words to pieces. Longest match wins, so "rocking-chair" is not a "chair". |
| `engine/takeoff.js` | Lumber packed into 8 to 16 ft lengths, plywood nested with 1/8 in saw cuts, paint at 350 sq ft per gallon for two coats. Screws, glue and braces are estimates. |
| `engine/benchmark.js` | Three test plays, answer keys, first drafts and scorer. |
| `engine/exchange.js` | Exports: DXF plan, DXF plywood cuts, GLB, OBJ, CSV, script text, all in one zip. Also reads .fdx, .fountain and .txt. |
| `engine/prompt.js` | The set-drafting prompt. Script lines are numbered and the AI answers with line numbers. |
| `ui/app.js` | Panels, undo, saving to browser storage, WebGL2 renderer with one shadow map per light (six at most), picking and dragging. |

An older single-file version runs at https://claude.ai/artifact/UHkCQYdCn4kwU8UwgNwcZ7 (private to Austin). There, script reading and file saving work through claude.ai. The local copy reaches both through `window.claude`, which does not exist outside claude.ai. Replacing those two calls is the first job of the desktop app: `ask.json(prompt, {signal, modelTier})` in `readScript`, and `dl.save({filename, data})` in `give`.

## Tested and not tested

Tested: all engine tests; every piece at smallest, default and largest size fits stock; plywood never overlaps; both link directions, undo, and lost words; DXF, GLB and zip structure; the page at phone width.

Not tested:
- Exports have never been opened in AutoCAD, Vectorworks, SketchUp, Rhino or Blender.
- Script reading has only run against a simulated answer.
- No carpenter has checked a cut list.
- `npm start` has not been run on Windows.

## Known problems

- First drafts have real flaws, left in on purpose: an armchair overlaps the round table (A Doll's House); the table is not under the tree, the hedge overlaps the roses and runs off the stage (Earnest); the thrones block the archway (Macbeth).
- Scores are 95, 87 and 95. The same AI wrote the drafts and the answer keys, so these are not blind results. A deliberately bad Macbeth draft scored 36.
- `scriptText` uses `DOMParser`, so .fdx import breaks the "no DOM in engine" rule.
- `engine/project.js` and `engine/benchmark.js` import each other. It works, but untangle it.
- When several acts share a room, the "all scenes" list counts the set twice unless pieces are marked as in stock.
- A script is limited to 40,000 characters at a time, about 25 pages.
- Everything is boxes, so foliage and curves look stepped.
- Work saves only in browser storage and in the project file.

## Test plays

| Play | Detail | Script | Production to compare |
|---|---|---|---|
| A Doll's House, Act 1 | Lots | gutenberg.org/ebooks/2542 | Young Vic 2012, digitaltheatre.com/watch/37637502. Four rooms on a revolve, muted Gustavian colors. |
| The Importance of Being Earnest, Act 2 | Some | gutenberg.org/ebooks/844 | National Theatre 2024, ntathome.com/of-being-earnest. Overbright garden, rose bursts, sloped lawn. |
| Macbeth, Act 3 scene 4 | Very little | gutenberg.org/ebooks/1533 | Folger 2008, free on YouTube through folger.edu. Large central gate of vine-like metal rods. |

All three texts are public domain in the US. Production notes come from published reviews, not from watching the videos. Directors often ignore the written set, so score against the script first and the video second.

## Market research

**Which program first: AutoCAD, then Vectorworks.** A DXF file reaches both.
- Eight technical director postings were found; all named both programs, usually as either/or. Examples: Troy University, Seattle University, James Madison University, Bay Street Theater, Mosaic Theater.
- A University of Florida syllabus (2022) calls AutoCAD the standard for many set designers and nearly all technical directors, and Vectorworks the usual choice for lighting designers. arts.ufl.edu/site/assets/files/214209/tpa3208-2f63_fall2022_syllabus.pdf
- An informal poll of UK theater designers put AutoCAD first, Vectorworks close behind, SketchUp popular. theatredesign.org.uk/cad-for-theatre-designers
- Film and TV set designers lean to Rhino, SketchUp and Vectorworks.
- This is a small sample. No large survey was found.

**Prices reported in 2026, per year:** AutoCAD about $1,955 to $2,095, Vectorworks Spotlight $1,530, SketchUp Pro $399.

**Possible first market: schools.** The Educational Theatre Association counted about 26,000 US high schools with theater programs (2018 to 2019 reports). They build sets on small budgets, often without a technical director. This is a hypothesis: interview 5 to 10 teachers and technical directors before building for them.

**Competitors.** Filmustage (filmustage.com) now builds a 3D set for each scene of a script, but to generate video. M Studio does something similar. Dramatify links breakdowns to sets and 3D files. None found produces a buildable cut list. That, plus the live script link, is the edge.

**File formats.** Vectorworks reads DXF, DWG, OBJ, SKP and MVR. SketchUp's help lists GLB support for Pro and Studio, and DXF from Go upward. MVR is an open lighting format: a zip with GeneralSceneDescription.xml plus glTF or 3DS models (github.com/mvrdevelopment/spec). DWG and SKP are proprietary and may need licensed libraries.

**AI sign-in rules, as reported in December 2026.** Anthropic does not let third-party apps sign users in with a Claude subscription; use API keys. OpenAI has a gated "Sign in with ChatGPT" program. Check both policies again before building.

## Work left, in order

Eight workers were briefed on these and stopped before producing anything.

1. **Desktop app.** Electron with context isolation and sandbox, a custom `app://` scheme because ES modules do not load from file://, strict content security policy, blocked navigation. Open, Save, Save As, atomic saves with a backup, recovery copy, unsaved-changes prompt. Windows NSIS installer first; Mac dmg from the same config. Keys in `safeStorage`, main process only.
2. **AI layer.** One `draft({provider, apiKey, relayUrl, prompt, signal})` for Claude and OpenAI, with schema-constrained answers, clear error codes, retry and cancel. Split long scripts at scene headings and keep line numbers. Relay server with license tokens and spending limits.
3. **Script import.** PDF through pdf.js, joining wrapped lines and dropping page numbers. A strict .fdx reader with no DOM.
4. **Shop drawings.** 11x17 PDF: scaled ground plan, one build sheet per piece, cut lists, plywood layouts, and a note that structure is not engineered.
5. **MVR export and import** for lights and scenery. Check whether fixtures need a GDTF file.
6. **DXF import** to show a venue's plan under the set.
7. **Shared sets.** Count a room once when several acts use it.
8. **Blind test.** Give a fresh AI only the output of `draftPrompt()` for each play, then score it.
9. **Suppliers.** Real prices first, ordering later. Nothing is ever bought without a person approving it.

## Open questions for Austin

- Theater, film/TV, or both?
- Own productions, or a product to sell? Budget and deadline?
- Who can test it: a set designer, a technical director, a drama teacher?
