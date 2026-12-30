// Check that a test can fail: break the code on purpose, run the test, and put the code back.
// A test that still passes with the break in place is not testing that code.
//
// Usage:
//   node tools/mutate.mjs <file> <find> <replace> -- <test command...>
//   e.g. node tools/mutate.mjs src/ui/props-tab.js "if (stillNamed) {" "if (false) {" \
//          -- npx electron e2e/props.test.mjs
//
// <find> must occur exactly once. The file is restored from a copy in memory whatever happens,
// including a crash or Ctrl+C, and never from git, so uncommitted work is safe.
// Exit code 0 means the test caught the break (good); 1 means it did not.
// The command runs in the system shell: cmd.exe on Windows, so chain with && (not ;) and do not
// use /dev/null. A command that fails to start also counts as "caught": read its output to be
// sure the test itself failed.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const split = process.argv.indexOf('--');
const [file, find, replace] = process.argv.slice(2, split);
const command = process.argv.slice(split + 1);
if (split < 0 || !file || find === undefined || replace === undefined || !command.length)
  fail('Usage: node tools/mutate.mjs <file> <find> <replace> -- <test command...>');

const original = fs.readFileSync(file, 'utf8');
const count = original.split(find).length - 1;
if (count !== 1) fail(`"${find}" occurs ${count} times in ${file}; it must occur exactly once.`);

const restore = () => fs.writeFileSync(file, original);
process.on('SIGINT', () => {
  restore();
  process.exit(130);
});
let caught;
try {
  fs.writeFileSync(
    file,
    original.replace(find, () => replace),
  );
  const run = spawnSync(command[0], command.slice(1), { stdio: 'inherit', shell: true });
  caught = run.status !== 0;
  console.log(`(test command exit code: ${run.status})`);
} finally {
  restore();
}
if (fs.readFileSync(file, 'utf8') !== original)
  fail(`Could not restore ${file}. Check it by hand.`);
console.log(
  caught
    ? 'GOOD: the test failed with the break in place, so it covers this code.'
    : 'BAD: the test still passed with the break in place. It does not cover this code.',
);
process.exit(caught ? 0 : 1);

function fail(message) {
  console.error(message);
  process.exit(2);
}
