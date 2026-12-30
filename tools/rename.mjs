// Rename top-level variables and functions safely, across the whole project, the way an editor's
// "Rename Symbol" does.
//
// Uses TypeScript's language service to find every real use of a name, in every file that imports
// it, so look-alike text (page markup such as data-li, property names, other functions' locals) is
// left alone. A shorthand property { old } becomes { old: new }, so object keys and saved data
// keep their names. Works on plain JavaScript; nothing is converted to TypeScript.
//
// Usage:
//   node tools/rename.mjs <file> <old>=<new> [<old>=<new> ...] [--dry]
//   node tools/rename.mjs <file> --plan renames.json [--dry]      (JSON: { "old": "new", ... })
//
// <file> declares the names. A name inside a function (a local or parameter) works too when it is
// declared once in the file; otherwise say which with old@line=new (the line it is declared on).
// <file> declares the names. <new> may be a member expression such as app.project, for moving
// loose globals into one state object; the declaration is then left for you to rewrite by hand.
// Refuses a <new> that any affected file already uses, since it could be captured by a local.
// Not seen: imports built at run time (await import(url)). Run the e2e tests after renaming
// exports.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
// TypeScript names files with forward slashes, even on Windows.
const normal = p => path.resolve(p).replace(/\\/g, '/');
const file = normal(args.find(a => !a.startsWith('--') && !a.includes('=')) ?? '');
if (!fs.existsSync(file)) fail('Give the file that declares the names as the first argument.');
const planAt = args.indexOf('--plan');
const plan =
  planAt >= 0
    ? Object.entries(JSON.parse(fs.readFileSync(args[planAt + 1], 'utf8')))
    : args.filter(a => a.includes('=')).map(a => a.split('='));
if (!plan.length) fail('Nothing to rename. Pass old=new pairs or --plan file.json.');

// Every JavaScript file of the project, so uses in other files are renamed too.
const ROOT = normal(path.join(path.dirname(new URL(import.meta.url).pathname.slice(1)), '..'));
const SKIP = /\/(node_modules|dist|bench|\.git)\//;
const texts = new Map();
for (const entry of fs.readdirSync(ROOT, { recursive: true })) {
  const full = normal(path.join(ROOT, entry));
  if (/\.(m|c)?js$/.test(full) && !SKIP.test(full + '/')) texts.set(full, null);
}
texts.set(file, null);
const read = f => {
  if (texts.get(f) === null) texts.set(f, fs.readFileSync(f, 'utf8'));
  return texts.get(f);
};
const versions = new Map();
const service = ts.createLanguageService(
  {
    getCompilationSettings: () => ({ allowJs: true, target: 99, module: 99, noLib: true }),
    getScriptFileNames: () => [...texts.keys()],
    getScriptVersion: f => String(versions.get(f) ?? 0),
    getScriptSnapshot: f => (texts.has(f) ? ts.ScriptSnapshot.fromString(read(f)) : undefined),
    getCurrentDirectory: () => ROOT,
    getDefaultLibFileName: () => 'lib.d.ts',
    fileExists: f => texts.has(f),
    readFile: f => (texts.has(f) ? read(f) : undefined),
  },
  ts.createDocumentRegistry(),
);

const changed = new Set();
for (const [from, to] of plan) {
  const declaration = findDeclaration(from);
  const spots = service.findRenameLocations(file, declaration.getStart(), false, false, {
    providePrefixAndSuffixTextForRename: true,
  });
  if (!spots?.length) fail(`TypeScript found no uses of "${from}".`);
  const byFile = Map.groupBy(spots, spot => normal(spot.fileName));
  if (/^[A-Za-z_$][\w$]*$/.test(to)) {
    const scope = enclosingFunction(declaration);
    if (scope) {
      // A local: refuse only if the function already has code that uses the new name.
      if (identifiersIn(scope).includes(to))
        fail(`"${to}" is already used inside the function that declares "${from}".`);
    } else {
      for (const f of byFile.keys())
        if (new RegExp(`(?<![\\w$.])${to}(?![\\w$])`).test(read(f)))
          fail(
            `"${to}" already appears in ${path.relative(ROOT, f)}; ` +
              `pick another name for "${from}".`,
          );
    }
  }
  const where = [...byFile].map(([f, s]) => `${path.relative(ROOT, f)} ${s.length}`).join(', ');
  console.log(`${from} -> ${to}: ${where}`);
  for (const [f, fileSpots] of byFile) {
    let text = read(f);
    // Apply from the end so earlier offsets stay valid.
    for (const spot of fileSpots.sort((a, b) => b.textSpan.start - a.textSpan.start)) {
      const { start, length } = spot.textSpan;
      const replacement = (spot.prefixText ?? '') + to + (spot.suffixText ?? '');
      text = text.slice(0, start) + replacement + text.slice(start + length);
    }
    texts.set(f, text);
    versions.set(f, (versions.get(f) ?? 0) + 1);
    changed.add(f);
  }
}

if (dry) console.log('Dry run: no file written.');
else for (const f of changed) fs.writeFileSync(f, texts.get(f));

// The identifier that declares name: at the top level if there is one, else the only declaration
// of it anywhere in the file, else the one on the line given as name@line.
function findDeclaration(spec) {
  const [name, line] = spec.split('@');
  const top = line ? null : findTopLevel(name);
  if (top) return top;
  const source = service.getProgram().getSourceFile(file);
  const found = [];
  const visit = node => {
    const declared =
      (ts.isVariableDeclaration(node) ||
        ts.isParameter(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isBindingElement(node)) &&
      node.name &&
      ts.isIdentifier(node.name) &&
      node.name.text === name;
    if (declared) found.push(node.name);
    ts.forEachChild(node, visit);
  };
  visit(source);
  const lineOf = node => ts.getLineAndCharacterOfPosition(source, node.getStart()).line + 1;
  const chosen = line ? found.filter(node => lineOf(node) === +line) : found;
  if (chosen.length === 1) return chosen[0];
  if (!found.length) fail(`No declaration named "${name}" in ${path.basename(file)}.`);
  fail(`"${name}" is declared on lines ${found.map(lineOf).join(', ')}. Use ${name}@line=new.`);
}

// The identifier node that declares `name` at the top level: a variable, function or class.
function findTopLevel(name) {
  for (const statement of service.getProgram().getSourceFile(file).statements) {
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

// The function a declaration is inside (its own, for a parameter), or null at the top level.
function enclosingFunction(node) {
  for (let n = node.parent; n; n = n.parent) if (ts.isFunctionLike(n)) return n;
  return null;
}

// Every identifier written in a piece of code (comments and strings are not identifiers).
function identifiersIn(node) {
  const names = [];
  const visit = n => {
    if (ts.isIdentifier(n)) names.push(n.text);
    ts.forEachChild(n, visit);
  };
  visit(node);
  return names;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
