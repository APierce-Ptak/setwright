// Show which top-level names in a file use which others: the map to plan splitting a file.
//
// For every top-level statement, prints its line, the names it declares, and the other top-level
// names of the same file it refers to. Uses TypeScript's parser on plain JavaScript.
//
// Usage:
//   node tools/deps.mjs <file> [--group "label:A-B" ...]
//
// With --group, statements are grouped by line ranges and the output is the uses between groups
// instead: which group needs which, and by which names. A good split has no cycles between groups.
import fs from 'node:fs';
import ts from 'typescript';

const args = process.argv.slice(2);
const file = args[0];
if (!file || !fs.existsSync(file)) fail('Usage: node tools/deps.mjs <file> [--group "label:A-B"]');
const groups = [];
args.forEach((a, i) => {
  if (a !== '--group') return;
  const m = /^(.+):(\d+)-(\d+)$/.exec(args[i + 1] ?? '');
  if (!m) fail(`Bad group "${args[i + 1]}". Use label:A-B.`);
  groups.push({ label: m[1], from: +m[2], to: +m[3] });
});

const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), 99, true);
const lineOf = pos => source.getLineAndCharacterOfPosition(pos).line + 1;

// Each statement's declared names and the identifiers it uses.
const statements = source.statements.map(s => ({
  line: lineOf(s.getStart()),
  declares: declaredNames(s),
  uses: usedIdentifiers(s),
}));
const owner = new Map();
for (const s of statements) for (const n of s.declares) owner.set(n, s);
for (const s of statements)
  s.needs = [...new Set(s.uses)].filter(n => owner.has(n) && !s.declares.includes(n));

if (!groups.length) {
  for (const s of statements) {
    const what = s.declares.length ? s.declares.join(', ') : '(code)';
    console.log(
      `${String(s.line).padStart(5)}  ${what}${s.needs.length ? '  <- ' + s.needs.join(', ') : ''}`,
    );
  }
} else {
  const groupOf = s => groups.find(g => s.line >= g.from && s.line <= g.to)?.label ?? '(ungrouped)';
  const edges = new Map();
  for (const s of statements)
    for (const n of s.needs) {
      const [a, b] = [groupOf(s), groupOf(owner.get(n))];
      if (a === b) continue;
      const key = `${a} -> ${b}`;
      if (!edges.has(key)) edges.set(key, new Set());
      edges.get(key).add(n);
    }
  for (const [key, ns] of [...edges].sort()) console.log(`${key}: ${[...ns].join(', ')}`);
  const ungrouped = statements.filter(s => groupOf(s) === '(ungrouped)');
  if (ungrouped.length) console.log(`ungrouped lines: ${ungrouped.map(s => s.line).join(', ')}`);
}

function declaredNames(s) {
  if (ts.isVariableStatement(s))
    return s.declarationList.declarations.flatMap(d =>
      ts.isIdentifier(d.name) ? [d.name.text] : [],
    );
  if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) && s.name) return [s.name.text];
  if (ts.isImportDeclaration(s)) {
    const b = s.importClause;
    return [
      ...(b?.name ? [b.name.text] : []),
      ...(b?.namedBindings && ts.isNamedImports(b.namedBindings)
        ? b.namedBindings.elements.map(e => e.name.text)
        : []),
    ];
  }
  return [];
}

// Identifiers used as values: not property names after a dot, not object keys.
function usedIdentifiers(node) {
  const out = [];
  const visit = n => {
    if (ts.isIdentifier(n)) {
      const p = n.parent;
      const isPropertyName =
        (ts.isPropertyAccessExpression(p) && p.name === n) ||
        (ts.isPropertyAssignment(p) && p.name === n) ||
        (ts.isMethodDeclaration(p) && p.name === n);
      if (!isPropertyName) out.push(n.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return out;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
