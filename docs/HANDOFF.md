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
- `npm start` has not been run on Windows. The desktop app has (see below), and `npm run e2e` covers saving, opening, the close prompt and crash recovery.

## Known problems

- First drafts have real flaws, left in on purpose: an armchair overlaps the round table (A Doll's House); the table is not under the tree, the hedge overlaps the roses and runs off the stage (Earnest); the thrones block the archway (Macbeth).
- Scores are 95, 87 and 95. The same AI wrote the drafts and the answer keys, so these are not blind results. A deliberately bad Macbeth draft scored 36.
- A script is limited to 250,000 characters in the desktop app (a full-length play, read in parts) and 40,000, about 25 pages, in a browser (`LONGEST_SCRIPT` in `src/ui/reading.js`).
- Everything is boxes, so foliage and curves look stepped.
- In a browser, work saves only in browser storage. The desktop app saves real files.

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

**Setplot**, named by Austin as the big competitor: free and theater-focused, with scaled ground plans, scenery libraries, custom pieces, 3D viewing, sightline checks, set changes, lighting placement, sharing and plan exports. It overlaps heavily with the 3D and plan side. Checked December 29 from setplot.app's feature pages: it does NOT read scripts, link pieces or props to script text, produce cut lists, materials lists, budgets or paint quantities, or offer any period reference. Its "inventory" counts pieces once across sets. It is web-only. Free tier (3 productions); $29 per production once; Pro $9 a month; organizations $299 a year ($199 education). What it has that we lack: stage forms (thrust, in the round, traverse) and seating banks; sightline checks (sampled seats, fixed eye height, hidden floor shaded red); set changes with an automatic shift plot and suggested crew; lighting bars, fixture types, patch and DMX addresses; multiple venues per production; sharing links, roles and version history; 12 exports including scaled PDF plans at 1:25 to 1:200 with a title block, CSV paperwork and MVR.

**Vectorworks Spotlight**, checked the same day from vectorworks.net: professional CAD with scenic modeling, textures, scenic build drawings, lighting plots and paperwork, worksheets, rendering, project sharing, GDTF and MVR. No script reading, no automatic set generation, no period libraries. Prices are not shown on the site.

So the edge holds: script reading, the live script link, buildable cut lists and budgets, and (once built) period accuracy.

**File formats.** Vectorworks reads DXF, DWG, OBJ, SKP and MVR. SketchUp's help lists GLB support for Pro and Studio, and DXF from Go upward. MVR is an open lighting format: a zip with GeneralSceneDescription.xml plus glTF or 3DS models (github.com/mvrdevelopment/spec). DWG and SKP are proprietary and may need licensed libraries.

**AI sign-in rules, as reported in December 2026.** Anthropic does not let third-party apps sign users in with a Claude subscription; use API keys. OpenAI has a gated "Sign in with ChatGPT" program. Check both policies again before building.

## Work left, in order

Eight workers were briefed on these and stopped before producing anything.

1. **Desktop app. Mostly done, December 29.** See "Desktop app status" below. Original brief: Electron with context isolation and sandbox, a custom `app://` scheme because ES modules do not load from file://, strict content security policy, blocked navigation. Open, Save, Save As, atomic saves with a backup, recovery copy, unsaved-changes prompt. Windows NSIS installer first; Mac dmg from the same config. Keys in `safeStorage`, main process only.
2. **AI layer. Mostly done, December 29.** See "Script reading status" below. Original brief: One `draft({provider, apiKey, relayUrl, prompt, signal})` for Claude and OpenAI, with schema-constrained answers, clear error codes, retry and cancel. Split long scripts at scene headings and keep line numbers. Relay server with license tokens and spending limits.
3. **Script import. Done December 29** (see "Script import" below). Original brief: PDF through pdf.js, joining wrapped lines and dropping page numbers. A strict .fdx reader with no DOM.
4. **Shop drawings. Ground plans and build sheets done December 29.** 11x17 PDF: scaled ground plan, one build sheet per piece, cut lists, plywood layouts, and a note that structure is not engineered.
5. **MVR export and import** for lights and scenery. Check whether fixtures need a GDTF file.
6. **DXF import** to show a venue's plan under the set.
7. **Shared sets. Done December 29** (see "Scene changes" below). Original brief: Count a room once when several acts use it.
8. **Blind test.** Give a fresh AI only the output of `draftPrompt()` for each play, then score it.
9. **Suppliers.** Real prices first, ordering later. Nothing is ever bought without a person approving it.

## Desktop app status (December 29)

Run it with `npm run desktop`. Build the Windows installer with `npm run dist:win`; it lands in `dist/`.

| File | What it does |
|---|---|
| `desktop/main.mjs` | Window, menu, `app://setstage/` file server, security settings, Open/Save/Save As, unsaved-changes prompt, recovery copy. |
| `desktop/preload.cjs` | `window.setstage`, the page's only way to reach the computer. |
| `desktop/files.mjs` | Atomic save with `.bak` backup, size-limited reads, safe file names. Tested in `test/desktop.test.js`. |
| `desktop/keys.mjs` | API keys encrypted with `safeStorage`. The page can set, check and clear a key; only the main process can read one. |

How saving works: the page sends its project JSON to the main process after every change. The main process compares it with the last saved copy to decide whether there are unsaved changes, writes a recovery copy 1.5 seconds after a change, and asks Save / Don't save / Cancel on close. Save writes to a temporary file, then swaps it in, keeping the previous version as `name.json.bak`.

Security: context isolation, sandbox, no Node in the page, content security policy, all navigation and pop-ups blocked (https links open in the normal browser), every browser permission denied except clipboard writing, every request that is not `app://` cancelled. Electron fuses turn off run-as-Node and require the packaged app files.

Checked on Windows 10 with a scripted launch: the page and 3D view load, the bridge is there, `require` and `process` are not, a fetch to the internet is blocked, `app://setstage/%2e%2e/package.json` returns 404, the title shows unsaved changes. The installer builds and the packaged app starts.

Not done or not checked:
- Clicking through Open, Save, Save As, the close prompt and recovery by hand. Only the file helpers are tested automatically.
- Running the installer itself (only the unpacked app was started).
- Mac build. It needs a Mac to build and test.
- Code signing. Without it, Windows SmartScreen warns on install. Needs a certificate (about $200 to $400 a year).
- App icon. The default Electron icon is used.
- Key entry screen. `desktop/keys.mjs` is ready, but there is no screen for it until the AI layer (item 2).
- Script reading still says "not available in this copy". That is item 2.
- The Google font is blocked by the security policy, so the app uses the system font. Ship the font file inside the app if the look matters.
- Opening a project while there are unsaved changes does not ask first. Undo brings the old set back.
- `npm audit` reports issues inside electron-builder's own packages (tar, minimatch). They are build tools and do not ship in the app.

## Script reading status (December 29)

Austin's stated focus: automatic set generation, linking props and set items to script words, and period accuracy (wallpaper, wood, fixtures, paint, build style). Rank work by these.

How it works: the user picks Claude or ChatGPT on the Script tab and pastes their own API key, which `desktop/keys.mjs` encrypts. The page sends only script lines to the main process. `desktop/ai.mjs` builds the prompt, adds the key, and calls the service through its official SDK. Answers must match `draftSchema()` in `src/engine/prompt.js`. The page still runs every answer through `ingest()` and `clean()`.

- Models: Claude Opus 5.6 (`claude-opus-5-6`, effort high, server-side refusal fallback on) and OpenAI `gpt-6.3-astra`. Both are constants in `desktop/ai.mjs`.
- Long scripts, up to 250,000 characters (about a full play), are split at scene headings into parts of about 30,000 characters. The parts are read one after another with their real line numbers, and the page shows "Reading part 2 of 5".
- Errors become codes (no_key, bad_key, rate_limited, busy, network, refused, too_long, bad_request, bad_answer, canceled), and the page shows a plain message for each. The SDKs retry rate limits and overloads. A schema failure is retried once.
- Stop cancels the request in the main process.

Tested: `test/ai.test.js` runs both providers against a local stand-in server. It covers the request contents, every error code, the schema retry, Stop, and the split into parts. `test/prompt.test.js` covers the schema and the splitting. In the real app, a fake key was saved encrypted (the plain key is not in the file), and a real request to Claude came back as "Claude did not accept the key."

Not tested:
- A real draft with a valid key, for either service. Answer quality, speed and cost are unknown. Expect roughly $0.10 to $0.50 per 25 pages on Opus 5.6, but that is an estimate.
- The OpenAI request format against the real service. The model name comes from OpenAI's model list (December 2026); the structured-output format comes from memory of their API.
- Whether a part that cuts mid-scene (a script with no headings) gives sensible scenes.
- Opus 5.6 requires 30-day data retention on the Anthropic account. Scripts are kept by Anthropic for up to 30 days. Tell users who care about unpublished scripts.

Next steps toward Austin's focus: a sourced period style library that the AI picks from instead of inventing colors, hand props linked to script lines with a props list, then Three.js for wallpaper, wood grain and moldings.

## Set checker (December 29)

`src/engine/check.js` checks any scene and the Set tab lists the results; clicking one selects the piece. Fix: pieces that overlap, block a door or archway, or run off the stage (the same rules as the benchmark, which now calls these functions). Check: pieces hidden from the audience, and pieces with no script line.

Sightlines sample 20 seats (five across, four rows, a raked house with the stage 30 in up) and aim at entrances (actor body and head height), at seated actors' heads, and at the tops of other script-named pieces. A piece is flagged when 40% or more of the views are blocked. Like Setplot's, it is a guide: no balcony and no heads in front.

On the first drafts it finds exactly the known flaws, plus one fair catch: the stove hides the small table in A Doll's House. The sample project passes clean. After an AI draft, the message says how many problems need fixing. The checker also flags pieces raised off the floor with nothing under them (a 3 in margin lets walls stand on a platform's edge).

**Repair loop (`src/engine/repair.js`).** After a desktop draft, each scene with must-fix problems gets up to 2 repair rounds. The page sends the scene. The main process runs the checker, builds the prompt and asks for moves only: `{moves:[{id,x,z,rot,w,d}]}`, no adding or removing pieces, so links hold. The page applies the moves, clamped to size limits and the stage. Code settles moved pieces on the platform under them or on the floor. A round is kept only if `badness` drops (must-fix problems count 10, sightline notes 1). Stop cancels. Any other repair failure keeps the draft unrepaired. Each round is one more AI request.

Tested with unit tests, and end to end in the real app against a local stand-in Claude (`SETSTAGE_AI_BASE_URL`, which developer builds honor only for http://127.0.0.1 and the packaged app ignores). A flawed Macbeth draft came back repaired: "Drafted, and 2 problems fixed automatically." Not tested with a real AI: whether real repairs make good design choices, not just legal ones.

Shape helpers `foot` and `hit` moved to `src/engine/geom.js`, so `exchange.js` no longer imports the benchmark.

## End-to-end tests (December 29)

`npm run e2e` drives the real desktop app in Electron, one scenario per `e2e/*.test.mjs`, each with a throwaway profile and automatic dialog answers (`e2e/harness.mjs`). Any unexpected dialog or page error fails the scenario. A scenario can print `E2E NEXT <profile>` and exit to be relaunched with the same profile, which is how a crash is simulated. About 30 seconds for all six:
- **files:** Save (dialog), Save again (no dialog, `.bak` kept), Save As, close with Cancel, Open, close with Save (writes the latest, leaves no recovery copy).
- **recovery:** a change, then a crash; on relaunch the restore offer appears and the work comes back unsaved.
- **security:** no Node in the page, internet blocked, no files outside src/, CSP sent, pop-ups and navigation blocked, keys not readable.
- **ai:** draft and repair against a stand-in Claude.
- **props:** find, follow a script edit, rename with the ask-first dialog, undo.
- **pdf:** a PDF script opens; ground plans save as a 3-page PDF.

**Bug found by these tests and fixed:** crash recovery never worked. At startup the page reports its project as "no unsaved changes", and the main process deleted the recovery copy before offering it. The copy is now kept until the offer has been answered.

Run `npm test` after every change and `npm run e2e` before a release. The e2e run needs a display (it opens hidden windows) and does not run in the packaged app.

## Scene changes (December 29)

`src/engine/shift.js`. Two pieces in different scenes are the same physical piece when type and size match (to 1/2 in) and the name or both paints match. Pairing picks the closest matches first, each piece once.
- **Build once:** with "All scenes together", `buildOnce()` marks pieces built for an earlier scene as owned, so `takeoff()` counts them once. `takeoff()` itself is unchanged. Two acts in the same parlor went from $4,899 (counted twice) to $2,574 (once). The Build tab says how many were counted once, and why.
- **Shift plot:** for each change of scene, strikes, then moves and turns, then sets, with positions in the actor's stage directions (SL is x > 0, US is z < 0) measured from center. Shown in the Build tab with "All scenes together", and saved as CSV.
- The ground plan's grid labels now use SL and SR too (they said L and R from the audience's view, which was wrong for theater).
- Not done: suggested crew numbers, shift timing, fly cues, wagons, the same piece repainted between scenes.

## Script import (December 29)

- **Final Draft** (`src/engine/script.js`): a strict, DOM-free XML reader. It refuses document type declarations, unknown entities, mismatched or unclosed tags, two roots, and text outside the root. It caps size (20 MB), elements (500,000) and depth (64). The output is the same as before: scene headings in capitals, "NAME: speech" with parentheticals. `exchange.js` re-exports `scriptText` for older imports. The engine no longer uses the DOM anywhere.
- **PDF** (desktop app only): `desktop/pdf.mjs` uses pdf.js (`pdfjs-dist`, a runtime dependency) in the main process. Font evaluation is off (CVE-2024-4367), there is no font loading and no XFA, and it reads at most 400 pages. `pdfLayout()` in `script.js` rebuilds lines from text positions: lines grouped by height, wrapped lines joined (line spacing measured across the whole script), page numbers, "(CONTINUED)" and "(MORE)" dropped, running headers and footers (repeated on 60% or more of pages, 3 or more pages) dropped, scene headings set apart, all-caps character cues merged with the speech below as "NAME: speech", and "NAME (CONT'D)" carrying the same speech on. A PDF with no text (a scan) gives a plain message.
- Tested on a screenplay-style PDF printed by Electron (`test/fixtures/script.pdf`), also from inside the packaged app's bundle.
- Not tested: real published scripts in PDF (Samuel French, Dramatists, Final Draft exports), two-column layouts, scanned PDFs with OCR text, non-English scripts. Stage plays that put the name inline ("NORA. Here is the key.") are kept as written.

## Ground plans (December 29)

`src/engine/plan.js` draws one 11 x 17 sheet per scene as SVG in inches. It uses the largest standard US scale that fits (1/4" = 1'-0" for the default 30 x 20 ft stage), and shows the stage outline, centerline, a 2 ft grid labelled in feet from center, footprints from `foot()` (walls solid, platforms gray with their top height, rugs dashed), numbered tags, a key (size and script line), a scale bar, and a title block saying the drawing is not engineered. `ground-plan.svg` and `props-list.csv` are now in the production package. In the desktop app, the Build tab's "Save ground plans" prints every scene to one PDF. The main process cleans the project, draws the sheets itself, and prints in a hidden window with scripts off.

**Build sheets** (`src/engine/sheets.js`): one 11 x 17 sheet per piece that needs building (not bought, not in stock, not reused from an earlier scene). Each has three views in third-angle projection (top above front, right side to the right) drawn from `parts()` at the largest standard scale that fits (3" down to 1/8" = 1'-0"), with overall dimensions, the piece's own cut list, paint swatches, its script line, and a title block. Pieces people sit, stand or lean on (`LOAD`, raised pieces, tall walls) say "have a technical director check it". Desktop: "Save build sheets" prints them to one PDF (the main process's `print:pdf` handles both kinds). The production package has `build-sheets.html` to print from a browser.

Not done: door swings, section views, part-by-part dimensions and joinery, hidden lines, sightline lines on the plan, venue plans underneath (item 6). No carpenter has checked a sheet.

## Props (December 29)

Hand props are things actors carry or use. Each scene has `props: [{id, name, line, word, also, who, preset, notes, owned, src, why, off}]`, cleaned by `cleanProps` in `src/engine/props.js`. Props have no parts and stay off the cut list.

- Found two ways: the offline word list `PROP_VOC` ("Find props in the script" on the Props tab), and the AI draft, whose answer format now includes props, including props the script only implies, with a reason. A word inside a longer set-piece name ("basket chairs", "book-case") is left to the set. A longer prop name beats a shorter piece word ("Christmas tree" is a prop, not a tree).
- One prop per name per scene, linked to its first line; later lines go in `also`. `who` comes from "NAME: line" or "NAME does something".
- Two-way link: editing a line renames a linked prop to the new word ("letter" to "telegram") or flags it. Renaming a prop away from its script word asks before changing the script, with a/an fixed. Removing a prop the script still names asks first; the script is never changed then.
- Script tab: prop words have a dotted underline, set pieces a solid one. The props list saves as CSV for all scenes, with formula-safe cells.
- Not done: props in the 3D view, props on the budget, a preset table, and props that move between scenes.

## Period test (December 29)

Question it answers: how much period detail can the AI get right from a script alone, and so how much a period style library is needed.

- `npm run period-test` asks the AI for a "period brief" of each test play (setting, walls, wallpaper, wood, lighting, paint, furniture, build). It runs each play 3 times by default and scores every answer. Options: `-- --runs 5`, `-- --provider openai`, `-- --practice` (made-up answers, free, not added to the history).
- It uses the key saved in the app (it reads the app's settings folder) and never prints it.
- Output: `bench/period/<date>-<provider>/report.html` (scores, misses, every brief), `review.csv` (one row per detail with blank Verdict and Notes columns for a set designer), `results.json`. Each real run adds a line to `bench/period/history.csv`.
- Code: prompt, schema, answer key and scorer in `src/engine/period.js`. Report in `desktop/period-report.mjs`. Runner in `desktop/period-test.mjs`. Tests in `test/period.test.js`.
- Scoring: 10 or 11 checks per play. Context (year, country, class), period facts (light sources, anachronisms), script use (stove, basket chairs, stools, real line numbers), and specificity (three or more paint colors with a stated basis, no vague filler). "Must not mention" checks ignore denials ("no electric light") and fail when the AI said nothing.

Rules for the improve-and-rerun loop:
1. Run, read the misses in report.html, change `periodPrompt`, raise `PERIOD_PROMPT_VERSION`, rerun. Compare in history.csv.
2. Never change `PERIOD_KEY` to raise a score (CLAUDE.md). A key change needs Austin's approval and a new `PERIOD_KEY_VERSION`.
3. The key was drafted by Claude and not checked by a designer. Get one to look over the key and a review.csv.
4. Three famous plays are easy, because the AI knows them by title. Tuning the prompt on them risks overfitting. Add an unseen script (a new one, or one with the title removed) before trusting a gain.

## Open questions for Austin

- Theater, film/TV, or both?
- Own productions, or a product to sell? Budget and deadline?
- Who can test it: a set designer, a technical director, a drama teacher?

## Cleanup (December 30)

The whole codebase was rewritten for people to read, on branch `cleanup/readable-code`, then merged. Standards are in CLAUDE.md; tools are in `tools/` (README, "Checks").
- `src/ui/app.js` (1,929 dense lines) became 20 files by job; the engine and desktop code got descriptive names, small functions and comments. No line over 100 characters (ESLint enforces it).
- Proof nothing changed: fingerprints of 358 engine outputs, 234 panel states and 84 3D views were identical before and after every step (`tools/check-all.sh`), plus unit and e2e tests. Each check was shown to catch a deliberate break (`tools/mutate.mjs`).
- Duplicated rules made one: the technical-director warning, CSV formula protection, longest-match, scene headings, AI request handling.
- Bugs fixed: "Remove from set only" saved script edits made in the dialog; a test opened example.com in the user's browser; tests popped up on screen.
- New e2e: the script-to-set links (bushes to tree), props removal and words, build approval, arrow keys, the message Undo button.

Fixed on December 30 (branch `fix/script-reading`, each with a test that fails without it):
- Props' handler in stage-play formats (cue lines, "NAME.", "Enter ..."): 2 of 124 found on five full plays, now 123 of 124.
- Props come from stage directions; in dialogue only when named as a thing ("the key"). Macbeth 21 props to 17, the false ones gone. Grammatical figures of speech still pass (Hamlet's kettle): the AI draft handles meaning.
- An elision apostrophe (murd'ring, o'er) no longer splits a word. Scene headings must start with a capital. Prop finding 3x faster.
- An unreadable saved project is kept and reported; the test plays refuse to open if the project cannot be put aside; Remove key reports failure; full browser storage is reported once. (e2e `storage` covers the first two.)
- `.gitattributes` had a byte-order mark that disabled its LF rule.

Also fixed (branch `fix/remaining`): pasted scripts with wrapped paragraphs are read a paragraph per line (A Doll's House 3,828 fragments to 1,321 lines); a failed desktop recovery copy is reported once; the build-list CSV guards tab and line-break cells; the flaky links e2e test now waits for results (`waitFor` in the harness). The product is renamed **Setwright**; the settings folder, `app://setstage` and `setbuilder.*` keys keep the old name so nothing saved is lost.

Not tested: pressing Stop in the middle of an AI request; a packaged build finding the old settings folder; the Remove-key, full-storage and recovery-failure messages. One more e2e run failed once without showing which scenario (ten reruns passed); run `npm run e2e` and read any ✖ line.

Decided: the product will be named **Setwright** (rename after these fixes; keep the existing user-data folder and `setbuilder.*` storage keys). Exports still say "Set builder". Feature ideas ranked in the session: scene breakdown, props that travel, script revisions.

## Scene breakdown (December 30)

`src/engine/breakdown.js`: one row per scene with its script lines, characters (from the speech reader in props.js: cues, "NAME.", "NAME:", "Enter ...", action lines), set pieces, props with who handles them, and pieces not linked to the script. Saved from the Props tab for every scene, and as `scene-breakdown.csv` in each production package. Not done: a breakdown view on screen, costume quick-change warnings, entrances by side.

## Props tracking (December 30)

`src/engine/props-tracking.js`: each prop followed from scene to scene by name: who uses it, new, carried from the scene before, or back from an earlier scene after skipping some, where it starts (its preset, or where it was carried from), and whether to strike or reset it after the scene. Saved from the Props tab for the whole show. The sheet's Preset side column reads the preset text: "SL" or "stage left" means stage left, "SR" or "stage right" means stage right, any other preset means on stage, and an empty one means not placed. Carried props have no side.

## Sign in with Claude (December 31)

Script tab, "AI service", when Claude is chosen: **Sign in with Claude** opens Anthropic's sign-in in the person's own web browser, with no key to copy, and Setwright carries on by itself when they approve. `desktop/claude-signin.mjs` runs Anthropic's own sign-in tool, `ant` (Apache-2.0), as `ant auth login --no-browser --callback-port <free port>`: the tool prints the sign-in address and waits for the browser to come back to that port on this computer, and Setwright opens the address in the browser. `ANTHROPIC_CONFIG_DIR` is Setwright's settings folder (`<userData>/anthropic`), so the tool never touches other Anthropic tools on the computer, Claude Code included, and the proxy and credential variables are removed from its environment. AI requests then use `{ profile: 'default' }` (the Anthropic library reads the same folder); a saved key wins over a sign-in. While signing in, the tab offers "Open the sign-in page again" and Cancel; it gives up after 10 minutes. Sign out runs `ant auth logout` (revokes), and removes the sign-in locally if Anthropic cannot be reached. The sign-in is a Claude Console (API) account, billed separately from a Claude Pro plan; the screen says so.

A pop-up window inside the app was tried first and dropped: Google refuses to sign anyone in inside a window embedded in an app, so "Continue with Google" stopped on a white page (Austin hit this on December 31).

`desktop/signin-rules.mjs` checks the address before it is opened (https, or this computer for the test stand-in; unit tested). `e2e/signin.test.mjs` runs the whole flow against a stand-in for the tool (`e2e/fake-ant.mjs`, chosen by `SETWRIGHT_ANT`), playing the browser's part. `tools/fetch-ant.mjs` downloads ant 2.24.0 and checks it against a pinned checksum into `vendor/ant` (not in git); `npm run dist:win` runs it, and the installer ships it. Checked with the real tool up to the address it opens (platform.claude.com, coming back to localhost). A full sign-in with a real account, and reading a script through it, were tried by a person (see the release notes).

## Setwright inside claude.ai (December 31)

For demos with no API credits: the page in `src/` runs as a claude.ai artifact (https://claude.ai/artifact/153HH8z2fq29hdddyu2ex3, owner-only until Austin shares it from claude.ai). It declares the `sample` capability, so reading a script asks Claude on the **viewer's own Claude plan** (claude.ai asks for consent the first time), and `downloads` for saving files. No Console account or key is involved. That is Anthropic's allowed way for an app to use a person's Claude subscription; the desktop app cannot, and must not try to reuse a subscription's login. In a browser one read holds about 25 pages, so the demo offers the banquet scene, not the whole play. To update it, republish the files in `src/` (same slug) with the artifacts tools. Not yet checked by a person on claude.ai when written.

## Demos (December 31)

Script tab, **Try a demo: Macbeth**: the banquet scene or the whole play goes into the script box and is read at once if the app can read scripts (a sign-in or a key), otherwise the app says to sign in. "Open it already drafted, without AI" opens the offline project after asking. The files are `src/demos/macbeth-script.json` (the whole play and each scene, written by `tools/play-to-project.mjs --scripts`) and `src/demos/macbeth.setwright.json`.

## Find set pieces without the AI (December 31)

`src/engine/find-pieces.js`: the Set tab's "Find set pieces in the script" button. Every set-piece word in the script (the same `SCRIPT_WORDS` list the script view underlines) becomes a piece linked to the line and word that first names it: all words in stage directions, and words in dialogue only when spoken as a thing ("The table's full", "on a stool", but not "the window of my soul"). This is the props finder's rule, now one shared function, `namedThings` in `props.js`. A piece found in dialogue says "Spoken in the script" in its reason, so the designer can check it is really on stage. There is one piece per type per scene, and types the scene already has are skipped. Pieces are placed by simple rules: walls, doors, windows and fireplaces in a row along the back; plants, fences and columns down the upstage sides; a rug at center; and the rest in rows across the middle. On the three test plays nothing overlaps and nothing leaves the stage. It finds 14 pieces in A Doll's House, 5 in Earnest and 3 in Macbeth. Macbeth's directions name only a door, and the table and stool come from dialogue. It is one change, so one Undo removes them all. Not done: counts ("two chairs" gives one chair), a second piece of the same type (A Doll's House has three doors), and placement that reads "at the back, to the right".

## Candle stands (December 31)

A lamp named candle, candelabra, candlestick, sconce or taper is drawn as a candle stand (`parts()`): a base, a thin stem, a drip dish and a lit candle, with no lampshade. The look follows the name, so the first drafts did not change. Macbeth's candle stands had shown modern lamps. Not done: oil lamps and lanterns for 1879 and 1895 still show the shaded lamp.

## Props tables (December 31)

`src/engine/props-table.js`: the sheets taped to the backstage tables. It reads the props tracking rows and lists each prop under Stage left table, Stage right table, Preset on stage, or No preset yet, with the scene, who uses it and the preset as typed. A carried prop is already out and is not listed again; a prop that comes back after skipping scenes is listed again for that scene. The Props tab saves it as a PDF on 11 x 17 in the desktop app (the main process cleans the project and draws the page, as for ground plans). Checked by eye on the sample show with made-up presets. Not done: a drawn table layout with taped outlines for each prop, and a props table in the production package.

## Script revisions (December 30)

Script tab, "Revise this scene": paste a revised scene and Compare. `reviseScene()` (`src/engine/revise.js`) keeps unchanged lines and their ids, pairs a new line with a removed one when they share 40% or more of their words (a change, which goes through `followLineEdit()` in `src/engine/follow.js`, the same rules as editing one line), and adds or removes the rest. A summary dialog lists the changes, the pieces that followed and those left showing "Check script"; nothing changes until Apply, and Undo restores. Lines left over after that may have moved past an unchanged line: one with exactly the same text as a removed line is that line, moved, and keeps its id, so its pieces and props stay linked; then one sharing 40% or more of its words is that line, moved and changed, and the set follows it. The summary names moved lines (`revisionSummary`), and a revision that only moves lines can be applied. Before December 31 a moved line counted as removed and added, which unlinked its pieces. Not done: revising several scenes at once, or a whole play with scene breaks.

## Rehearsal tape-out (December 30)

`src/engine/tape-out.js`: each piece's footprint corners measured from the center line (SL/SR) and upstage of the front edge, for taping the set on a rehearsal room floor. Saved from the Build tab for every scene, and as `tape-out.csv` in each production package. Not done: a printed tape-out plan drawing, and a plaster line other than the front edge.

## Budget (December 30)

`src/engine/budget.js`: `costByPiece` gives what each piece adds to the build list. It runs the real take-off again without that piece, so shared plywood sheets and lumber count. For a paneled piece it also gives what plain walls would save. `budgetStatus` compares a total with the budget. The project keeps a whole-show `budget` in dollars, where 0 means none, and `clean()` keeps it at zero or more. On the Build tab, the budget field shows the whole show's total and how far it is over or under the budget. "Show what drives the cost" lists the top five pieces and a plain-wall savings idea. It works on request because it re-runs the take-off once per piece: 230 ms for 50 pieces, and slower on bigger shows. All of it uses the prices on the Build tab, which are placeholders until someone types real ones. Labor comes from the shop crew (see Shop crew). Not done: a budget per scene, and savings ideas other than plain walls.

## Shop stock (December 30)

`parts()` tags each part of a hard flat or platform deck with its unit number and a size key, such as `flat 40x120`. Platform legs are not tagged, because they are cut to each show's height. `src/engine/stock.js` matches units to the shop's stock list (`project.stock`, checked by `clean()`). A unit matches only stock of exactly its size, and each stock unit is used once, first come first served in scene order. The take-off paints a unit from stock but does not cut it. Braces are still counted. Every take-off caller passes the stock list, including the CSV, the plywood DXF and the budget. On the Build tab, "Shop stock" lists and edits the stock and shows the stock sizes the build uses, with a "We own these" button for each size. Stock and prices carry over to the test plays and to a newly read script. The budget now carries over to a newly read script too; before this fix it was dropped. The sample project now goes through `clean()` at startup and on Reset. Build sheets leave a piece's stock units out of its cut list and list them as "From stock (paint only)" (the drawing still shows the whole piece). Not done: there is no shop-wide stock list shared by every project; and "this scene" counts stock for that scene alone.

## Fit to stock (December 30)

`src/engine/fit-stock.js` finds plain walls that could come wholly from stock flats if resized by up to 12 in each way. Code checks every offer: the resized wall's flats must all be exactly that stock size, enough must be free, the wall must stay within its size limits, and the saving comes from the real take-off. Offers appear in the Build tab's Shop stock box with a Resize button. Pressing it works the offer out again, and the change clears approval and can be undone. Doors, windows and arches are never resized.

Fit to stock always works on the whole show, whichever scenes the Build tab shows, because stock is shared by the show. A wall reused in later scenes (`buildOnce` marks each copy with `reusedFrom`) is resized together with its copies. Before December 31 only the first copy was resized, so the later copy stopped matching and was built new: on a two-scene test the offer said it saved $237 but the build cost $123 more. A wider wall must still have room in every scene it stands in: neither grown end may run more than 1/4 in into another wall or floor piece, and it must stay on the stage. The set checker cannot catch this itself, because it leaves walls out of its overlap test (box-set walls meet at corners) and ignores anything thinner than 1.5 in. On the sample and the test plays, the clearance rule removed no offers. Not done: walls made from more than one stock size; moving a neighbor to make room; and taller walls are not checked against anything overhead.

## Scene change timing (December 30)

`src/engine/shift-timing.js` estimates how long each scene change takes and how many crew it needs, from each piece's size. The rules are named guesses at the top of the file: footprint size sets the number of people (1 to 4) and the seconds (10 to 60). Heavy pieces, walls and platforms need at least 2 people, and walls and platforms get 15 s for bracing. A move takes 3/4 of the time of a set, and a turn half. Strikes come first, then moves and sets, and the jobs are shared among the crew. A job that needs more people than the crew has takes longer, and the change is flagged. The project keeps a `crew` size (1 to 40, default 4). The Build tab, with all scenes shown, gives the time next to each scene change and says the times are rough estimates. The sample's parlor-to-station change comes out at about 7 minutes with 4 crew, because it strikes every wall. Not done: wagons, fly cues, and crew assignments by name. The shift plot CSV gives each move its estimated crew and seconds. No one has checked these numbers against a real changeover; a stage manager should adjust the constants.

## Shop hours (December 30)

`src/engine/shop-hours.js` estimates cutting, assembly and painting hours from the same take-off as the build list. The rules are named guesses: 3 minutes per part cut; 15 minutes to assemble each hard flat or platform deck not taken from stock; 30 minutes for any other built piece; and painting at 150 sq ft an hour, three passes (primer and two coats). The Build tab shows the total next to the cost, with working days for one person, and calls it a rough estimate. The sample's parlor comes out at about 32 hours, and the whole show at about 69. Labor and working days come from the shop crew (next section). Not done: load-in time. No shop has checked these numbers.

## Shop crew (December 31)

`src/engine/workforce.js`: the people who build the set. `ROLES` lists each role and the work it does: carpenters cut and assemble, scenic painters paint, set builders do all three, laborers assemble and paint. Adding a role is one line there. The project keeps `workforce`, a list of groups (a role, how many people, pay in dollars an hour, and a speed: faster 1.25, standard 1, slower 0.75, student crew 0.5). `buildSchedule` shares the shop hours among the people who can do each kind of work. Work fewer people can do is handed out first, then each quarter hour goes to whoever would finish it soonest. It gives the busiest person's hours, working days of 8 hours, each group's hours and pay, and any work no one on the crew can do. It assumes the work overlaps across pieces (painters paint what carpenters finished) and that people are paid for the hours they work. The Build tab's Shop crew box edits the crew and shows the days, weeks over two weeks, the pay, and, when the shop has stock, the days from scratch without it. Pay is never assumed: a role without pay is shown as "pay not entered" and left out of labor. The budget uses the crew's pay. The crew carries over to the test plays and to a newly read script. The single labor rate (December 30) is replaced; an older file's rate becomes one set builder at that rate. Not done: cut before assemble before paint for each piece (the first and last days are shorter than real), crew members by name, days per week other than 5, and paying people for the whole build rather than the hours they work. No shop has checked the speeds.

## Paint names (December 30)

`src/engine/color-name.js` names a paint color in plain words from its hue, lightness and saturation, for example "dark green", "cream", "tan" or "grayish blue". The buying list shows "Paint, cream (#e2d8c0), gallon". Price keys did not change, so prices people typed still apply. Anything that is not a #rrggbb code is "unnamed". Every color in the sample and test plays was checked by eye against its name. Not done: real paint brand names or codes.

## Build tab speed (December 30, measured)

One Build tab redraw with all scenes shown, on the test plays (50 pieces) with stock and a labor rate entered (before the shop crew replaced it), does about 45 ms of engine work on this computer: take-off 9 ms, shop hours 6, show cost 11, stock sizes 3, fit to stock 11. The take-off runs about four times per redraw. If big shows feel slow, share one take-off between these first, and measure before and after. "Show what drives the cost" stays on request (230 ms for 50 pieces).
