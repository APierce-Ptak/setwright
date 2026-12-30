// Rewrap // comments longer than the line limit into several comment lines. Prettier formats code
// but leaves comments alone, so long ones need this.
//
// Usage:
//   node tools/wrap-comments.mjs <file> [<file> ...] [--width 100] [--dry]
//
// Only whole-line comments are rewrapped. A comment after code on the same line is moved to its
// own line above that code when the line is too long. Comments inside strings and template
// literals are never touched: a line counts as a comment only when TypeScript's scanner says so.
import fs from 'node:fs';
import ts from 'typescript';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const widthAt = args.indexOf('--width');
const width = widthAt >= 0 ? +args[widthAt + 1] : 100;
const files = args.filter((a, i) => !a.startsWith('--') && (widthAt < 0 || i !== widthAt + 1));
if (!files.length) fail('Usage: node tools/wrap-comments.mjs <file>... [--width 100] [--dry]');

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const comments = lineComments(text);
  const lines = text.split('\n');
  let offset = 0;
  const out = [];
  let changed = 0;
  for (const line of lines) {
    const start = offset;
    offset += line.length + 1;
    const comment = comments.find(c => c.pos >= start && c.pos < start + line.length);
    if (!comment || line.length <= width) {
      out.push(line);
      continue;
    }
    const column = comment.pos - start;
    const code = line.slice(0, column).trimEnd();
    const indent = /^\s*/.exec(line)[0];
    const words = line
      .slice(column + 2)
      .trim()
      .split(/\s+/);
    out.push(...wrap(words, indent, width));
    if (code) out.push(code);
    changed++;
  }
  console.log(`${file}: ${changed} comment${changed === 1 ? '' : 's'} rewrapped`);
  if (!dry && changed) fs.writeFileSync(file, out.join('\n'));
}

// Positions of every // comment, found by TypeScript's scanner so strings are never mistaken.
function lineComments(text) {
  const found = [];
  const source = ts.createSourceFile('x.js', text, 99, true);
  const seen = new Set();
  const visit = node => {
    for (const range of ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [])
      if (range.kind === ts.SyntaxKind.SingleLineCommentTrivia && !seen.has(range.pos)) {
        seen.add(range.pos);
        found.push(range);
      }
    for (const range of ts.getTrailingCommentRanges(text, node.getEnd()) ?? [])
      if (range.kind === ts.SyntaxKind.SingleLineCommentTrivia && !seen.has(range.pos)) {
        seen.add(range.pos);
        found.push(range);
      }
    ts.forEachChild(node, visit);
  };
  visit(source);
  // Comments after the last statement are attached to the end-of-file token.
  for (const range of ts.getLeadingCommentRanges(text, source.endOfFileToken.getFullStart()) ?? [])
    if (range.kind === ts.SyntaxKind.SingleLineCommentTrivia && !seen.has(range.pos))
      found.push(range);
  return found;
}

function wrap(words, indent, limit) {
  const lines = [];
  let line = `${indent}//`;
  for (const word of words) {
    if (line.length + 1 + word.length > limit && line.length > indent.length + 2) {
      lines.push(line);
      line = `${indent}//`;
    }
    line += ' ' + word;
  }
  lines.push(line);
  return lines;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
