# Plan

## Decided

- Windows first, then Mac.
- Desktop shell: Electron, because it runs the same browser engine on Windows and Mac. Tauri uses a different one on each.
- Internet is needed only while Claude or ChatGPT reads a script. Everything after that works offline.
- Test plays: A Doll's House (lots of set detail), The Importance of Being Earnest (some), Macbeth (very little).

## Not started

1. Electron app: done for Windows except signing and an icon. Mac build not done. See HANDOFF.md, "Desktop app status".
2. Script reading through Claude or ChatGPT: built, not yet tried with a real key. See HANDOFF.md, "Script reading status".
3. PDF script import.
4. Printable shop drawings (PDF).
5. MVR export for lighting consoles and visualizers.
6. DXF import, to show a venue's ground plan under the set.
7. Blind test of the three plays.
8. Count a set only once when several acts share it.
