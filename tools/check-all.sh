#!/bin/bash
# Every safety net, stopping at the first failure: lint, unit tests, the engine, panel and
# 3D-view fingerprints compared with a baseline, and the end-to-end tests.
#
# Usage: bash tools/check-all.sh <folder>
# <folder> holds the baselines engine-before.json, panels-before.json and view-before.json,
# recorded with the snapshot tools from code known to be right (before a change), on this
# computer. Prints ALL CHECKS PASSED and exits 0 only if every check passed.
# pipefail: a comparison's failure counts even when its output goes through tail.
set -o pipefail
S=${1:?Give the folder that holds the baselines.}
npm run --silent lint >/dev/null || { echo "LINT FAILED"; exit 1; }
npm test 2>&1 | grep -q "^ℹ fail 0" || { echo "UNIT TESTS FAILED"; exit 1; }
node tools/engine-snapshot.mjs $S/engine-after.json >/dev/null || exit 1
node tools/engine-snapshot.mjs --compare $S/engine-before.json $S/engine-after.json | tail -1 || { echo "ENGINE DIFFERS"; exit 1; }
npx electron tools/panel-snapshot.mjs $S/panels-after.json >/dev/null 2>&1 || exit 1
node tools/panel-snapshot.mjs --compare $S/panels-before.json $S/panels-after.json | tail -1 || { echo "PANELS DIFFER"; exit 1; }
npx electron tools/view-snapshot.mjs $S/view-after.json >/dev/null 2>&1 || exit 1
node tools/view-snapshot.mjs --compare $S/view-before.json $S/view-after.json | tail -1 || { echo "VIEWS DIFFER"; exit 1; }
# Keep the end-to-end output, so a failure says which scenario failed and why.
E2E_OUT=$(npm run e2e 2>&1)
echo "$E2E_OUT" | tail -1 | grep -qE "^([0-9]+) of \1 passed" || {
  echo "E2E FAILED:"; echo "$E2E_OUT" | grep -E "✖|E2E FAIL"; exit 1; }
echo "ALL CHECKS PASSED"
