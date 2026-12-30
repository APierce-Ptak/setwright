// Move top-level declarations from one file to another, the way an editor's "Move to file" does.
//
// Uses TypeScript's "Move to file" refactoring, which also adds the exports and imports both files
// need. Works on plain JavaScript; nothing is converted to TypeScript. Run Prettier and ESLint
// afterwards: ESLint's no-undef rule catches anything the move left without an import. Known
// case: a name used only as a shorthand property ({ parts }) can lose its import in <from-file>.
//
// Usage:
//   node tools/move.mjs <from-file> <to-file> <name-or-lines:A-B> ... [--header "text"] [--dry]
//
// <to-file> is created if it does not exist, starting with --header as its summary comment
// (required for a new file). A name is a top-level variable, function or class. lines:A-B moves
// every top-level statement within lines A to B (as numbered before the run), code included.
// A variable declared together with others (let a = 1, b = 2) moves with all of them.
// Caution: a moved `let` that other files assign to will not work as an import; move it together
// with everything that assigns it, or put it in a shared object.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const headerAt = args.indexOf('--header');
const header = headerAt >= 0 ? args[headerAt + 1] : null;
const [fromArg, toArg, ...names] = args.filter(
  (a, i) => a !== '--dry' && (headerAt < 0 || (i !== headerAt && i !== headerAt + 1)),
);
if (!fromArg || !toArg || !names.length) fail('Usage: node tools/move.mjs <from> <to> <name>...');
// TypeScript names files with forward slashes, even on Windows.
const normal = p => path.resolve(p).replace(/\\/g, '/');
const from = normal(fromArg);
const to = normal(toArg);
if (!fs.existsSync(from)) fail(`No file ${fromArg}.`);
if (!fs.existsSync(to) && !header) fail('A new file needs --header "what this file is for".');

// Every JavaScript file in the project folder that holds `from`, plus `to`, is visible to the
// service, so imports in other files are updated too.
const root = normal(path.join(path.dirname(from), '..'));
const files = new Map();
for (const f of fs.readdirSync(root, { recursive: true }))
  if (/\.m?js$/.test(f)) files.set(normal(path.join(root, f)), null);
files.set(to, null);
// A new file starts as its header comment: TypeScript misplaces code moved into an empty file.
const read = f => {
  if (files.get(f) === null)
    files.set(f, fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : `// ${header}\n`);
  return files.get(f);
};
const versions = new Map();
const service = ts.createLanguageService(
  {
    getCompilationSettings: () => ({ allowJs: true, target: 99, module: 99, noLib: true }),
    getScriptFileNames: () => [...files.keys()],
    getScriptVersion: f => String(versions.get(f) ?? 0),
    getScriptSnapshot: f => (files.has(f) ? ts.ScriptSnapshot.fromString(read(f)) : undefined),
    getCurrentDirectory: () => root,
    getDefaultLibFileName: () => 'lib.d.ts',
    fileExists: f => files.has(f),
    readFile: f => (files.has(f) ? read(f) : undefined),
  },
  ts.createDocumentRegistry(),
);

// Line ranges refer to the file as it is now, before any move. Each one is remembered by the text
// of its first and last statements, because every move shifts the lines below it.
const sameStatement = (a, b) => a.replace(/^export /, '') === b.replace(/^export /, '');
const blocks = new Map();
for (const item of names) {
  const lines = /^lines:(\d+)-(\d+)$/.exec(item);
  if (!lines) continue;
  const inside = statementsOnLines(+lines[1], +lines[2]);
  if (!inside.length) fail(`No statements on ${item}.`);
  blocks.set(item, { first: inside[0].getText(), last: inside.at(-1).getText() });
}

const changed = new Set();
for (const name of names) {
  const range = blocks.has(name) ? blockRange(blocks.get(name)) : declarationRange(name);
  const edits = service.getEditsForRefactor(
    from,
    { indentSize: 2, tabSize: 2, convertTabsToSpaces: true, semicolons: 'insert' },
    range,
    'Move to file',
    'Move to file',
    { quotePreference: 'single', importModuleSpecifierEnding: 'js' },
    { targetFile: to },
  );
  if (!edits?.edits.length) fail(`TypeScript could not move "${name}".`);
  for (const fileEdit of edits.edits) {
    const f = normal(fileEdit.fileName);
    let text = read(f);
    // TypeScript lists changes in document order; apply them last to first so offsets hold.
    // Two changes can share a start (insert an import, delete the old one): keep their order.
    for (const c of [...fileEdit.textChanges].reverse())
      text = text.slice(0, c.span.start) + c.newText + text.slice(c.span.start + c.span.length);
    files.set(f, text);
    versions.set(f, (versions.get(f) ?? 0) + 1);
    changed.add(f);
  }
  console.log(`moved ${name}`);
}

// TypeScript exports everything it moves. Keep the interface small: drop the export of a moved
// name that no other file imports from the target.
const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const target = escapeRegExp(path.basename(to));
for (const name of names) {
  const importer = new RegExp(`import\\s*{[^}]*\\b${name}\\b[^}]*}\\s*from\\s*'[^']*/${target}'`);
  const used = [...files.keys()].some(f => f !== to && importer.test(read(f)));
  if (used) continue;
  const declaration = new RegExp(
    `^export ((?:async )?(?:const|let|function|class) ${name}\\b)`,
    'm',
  );
  const before = read(to);
  const after = before.replace(declaration, '$1');
  if (after !== before) {
    files.set(to, after);
    changed.add(to);
  }
}

for (const f of changed) {
  console.log(`${dry ? 'would write' : 'wrote'} ${path.relative(process.cwd(), f)}`);
  if (!dry) fs.writeFileSync(f, files.get(f));
}

// Code that only registers handlers exports nothing the old file uses, so TypeScript adds no
// import for it, and it would never run. Nothing else catches this, so say it.
const imported = new RegExp(`import[^;]*'[^']*/${target}'`).test(read(from));
if (!imported)
  console.log(
    `Note: ${fromArg} does not import ${path.basename(to)}. If it must run (event handlers), ` +
      `add: import './${path.basename(to)}';`,
  );

function declarationRange(name) {
  const statement = topLevelStatement(name);
  if (!statement) fail(`No top-level declaration named "${name}" in ${fromArg}.`);
  return { pos: statement.getStart(), end: statement.getEnd() };
}

// The range from the remembered first statement to the remembered last one, as the file is now.
function blockRange({ first, last }) {
  const statements = [...service.getProgram().getSourceFile(from).statements];
  const start = statements.find(s => sameStatement(s.getText(), first));
  const end = statements.findLast(s => sameStatement(s.getText(), last));
  if (!start || !end) fail('A line range changed during the move; move it in a separate run.');
  return { pos: start.getStart(), end: end.getEnd() };
}

// Top-level statements that start on or after line `from` and end on or before line `to`.
function statementsOnLines(fromLine, toLine) {
  const source = service.getProgram().getSourceFile(from);
  const line = pos => ts.getLineAndCharacterOfPosition(source, pos).line + 1;
  return source.statements.filter(
    s => line(s.getStart()) >= fromLine && line(s.getEnd()) <= toLine,
  );
}

// The whole top-level statement that declares `name`.
function topLevelStatement(name) {
  const source = service.getProgram().getSourceFile(from);
  for (const s of source.statements) {
    if (ts.isVariableStatement(s)) {
      if (s.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name))
        return s;
    } else if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) && s.name?.text === name) {
      return s;
    }
  }
  return null;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
