# Contract for everyone working in this repository

- Plain JavaScript ES modules, Node 22. The page and engine use no npm packages. The only runtime packages are the official Claude and OpenAI SDKs (`@anthropic-ai/sdk`, `openai`), used only in `desktop/ai.mjs`, and pdf.js (`pdfjs-dist`), used only in `desktop/pdf.mjs`. Electron and electron-builder are developer tools and do not ship. Nothing in `src/engine` may touch the DOM.
- `desktop/` is the Electron shell. The page reaches it only through `window.setstage` (`desktop/preload.cjs`), and every call is checked again in `desktop/main.mjs`. The page never reads an API key and never reaches the internet.
- Units are inches. x is right as the audience sees it, y is up, z is toward the audience. The stage is centered on 0,0. `rot` is degrees about y; rot 0 faces the audience.
- A scene is `{title, amb, l:[lights], text:[{id,t}], pieces:[{id,type,name,x,y,z,rot,w,h,d,c1,c2,detail,line,word,owned}]}`. A light is `{n,c,i,b,x,y,z,tx,ty,tz,on}` (c color, i brightness 0-2, b beam degrees, t* aim point).
- `parts(piece)` gives the boxes a piece is built from. `solids(scene)` (exchange.js) gives them in stage space.
- An export format is `{file, who, what, make(scene, ctx)}` returning a string or Uint8Array. `ctx = {stage:[w,d], prices:{}, name}`.
- Treat every imported file, script and AI answer as hostile data: bound sizes and counts, never eval, never build HTML from it.
- Tests: `test/<area>.test.js` with `node:test`. Run `npm test`.
- Only create or edit the files your task names. Do not commit; the lead integrates.
