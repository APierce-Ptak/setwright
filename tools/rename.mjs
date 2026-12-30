// Rename top-level variables and functions safely, the way an editor's "Rename Symbol" does.
//
// Uses TypeScript's language service to find every real use of a name, so look-alike text
// (page markup such as data-li, property names, other functions' locals) is left alone.
// Works on plain JavaScript; nothing is converted to TypeScript.
//
// Usage:
//   node tools/rename.mjs <file> <old>=<new> [<old>=<new> ...] [--dry]
//   node tools/rename.mjs <file> --plan renames.json [--dry]      (JSON: { "old": "new", ... })
//
// <new> may be a member expression such as app.project, for moving loose globals into one
// state object. The declaration itself is then left for you to rewrite by hand; the tool
// prints where it is.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
// TypeScript names files with forward slashes, even on Windows.
const file = path
  .resolve(args.find(a => !a.startsWith('--') && !a.includes('=')) ?? '')
  .replace(/\\/g, '/');
if (!fs.existsSync(file)) fail('Give the file to change as the first argument.');
const planAt = args.indexOf('--plan');
const plan =
  planAt >= 0
    ? Object.entries(JSON.parse(fs.readFileSync(args[planAt + 1], 'utf8')))
    : args.filter(a => a.includes('=')).map(a => a.split('='));
if (!plan.length) fail('Nothing to rename. Pass old=new pairs or --plan file.json.');

let text = fs.readFileSync(file, 'utf8');
let version = 0;
const service = ts.createLanguageService(
  {
    getCompilationSettings: () => ({ allowJs: true, target: 99, module: 99, noLib: true }),
    getScriptFileNames: () => [file],
    getScriptVersion: () => String(version),
    getScriptSnapshot: name =>
      name === file ? ts.ScriptSnapshot.fromString(text) : undefined,
    getCurrentDirectory: () => path.dirname(file),
    getDefaultLibFileName: () => 'lib.d.ts',
    fileExists: name => name === file,
    readFile: name => (name === file ? text : undefined),
  },
  ts.createDocumentRegistry(),
);

for (const [from, to] of plan) {
  const declaration = findTopLevel(from);
  if (!declaration) fail(`No top-level declaration named "${from}" in ${path.basename(file)}.`);
  if (/^[A-Za-z_$][\w$]*$/.test(to) && findTopLevel(to))
    fail(`"${to}" is already declared at the top level; pick another name for "${from}".`);
  const spots = service.findRenameLocations(file, declaration.getStart(), false, false, {
    providePrefixAndSuffixTextForRename: true,
  });
  if (!spots?.length) fail(`TypeScript found no uses of "${from}".`);
  const line = ts.getLineAndCharacterOfPosition(sourceFile(), declaration.getStart()).line + 1;
  console.log(`${from} -> ${to}: ${spots.length} places (declared on line ${line})`);
  // Apply from the end so earlier offsets stay valid.
  for (const spot of [...spots].sort((a, b) => b.textSpan.start - a.textSpan.start)) {
    const { start, length } = spot.textSpan;
    const replacement = (spot.prefixText ?? '') + to + (spot.suffixText ?? '');
    text = text.slice(0, start) + replacement + text.slice(start + length);
  }
  version++;
}

if (dry) console.log('Dry run: no file written.');
else fs.writeFileSync(file, text);

// The identifier node that declares `name` at the top level: a variable, function or class.
function findTopLevel(name) {
  for (const statement of sourceFile().statements) {
    if (ts.isVariableStatement(statement)) {
      for (const d of statement.declarationList.declarations)
        if (ts.isIdentifier(d.name) && d.name.text === name) return d.name;
    } else if (
      (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) &&
      statement.name?.text === name
    ) {
      return statement.name;
    }
  }
  return null;
}

function sourceFile() {
  return service.getProgram().getSourceFile(file);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
