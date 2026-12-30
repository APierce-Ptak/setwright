import test from 'node:test';
import assert from 'node:assert/strict';
import {
  periodSchema,
  periodPrompt,
  scorePeriod,
  summarize,
  mentions,
  PERIOD_KEY,
} from '../src/engine/period.js';
import { TESTS } from '../src/engine/benchmark.js';
import { reportHtml, reviewCsv, cell } from '../desktop/period-report.mjs';

// A careful, correct brief for A Doll's House.
const good = () => ({
  setting: {
    year: 1879,
    year_note: 'Contemporary with the writing.',
    place: "The Helmers' flat, Kristiania",
    country: 'Norway',
    social_class: 'Comfortable middle class',
    season: 'Winter, Christmas Eve',
    time_of_day: 'Morning',
    lines: [1],
  },
  walls: {
    treatment: 'Painted panelling to dado height',
    wallpaper: 'Small-figured paper above the dado',
    moldings: 'Plaster cornice',
    lines: [1, 8],
    confidence: 'medium',
  },
  wood: {
    species_and_finish: 'Birch and mahogany veneer, shellac',
    lines: [],
    confidence: 'medium',
  },
  lighting: {
    sources: ['Paraffin lamps', 'Candles on the tree'],
    fixtures: ['Brass hanging lamp'],
    lines: [],
    confidence: 'high',
  },
  paint: [
    {
      name: 'Grey-green',
      hex: '#8fa39b',
      use: 'walls',
      basis: 'Linseed oil paints with green earth pigment',
    },
    { name: 'Warm white', hex: '#ece6d8', use: 'trim', basis: 'Lead white in linseed oil' },
    {
      name: 'Ochre',
      hex: '#c9a24a',
      use: 'door panels',
      basis: 'Yellow ochre, a common Nordic pigment',
    },
  ],
  furniture: {
    style: 'Late Biedermeier and historicist',
    pieces: ['Round table', 'Arm-chairs', 'Rocking-chair'],
    lines: [5, 6],
    confidence: 'medium',
  },
  build: {
    doors: 'Four-panel doors',
    windows: 'Inward-opening casements',
    floor: 'Pine boards with carpet',
    heating: 'Cast-iron wood stove',
    other: '',
    lines: [6],
    confidence: 'medium',
  },
  cautions: [],
});

test('the period schema is closed and lists every key as required', () => {
  const walk = o => {
    if (o.type === 'object') {
      assert.equal(o.additionalProperties, false);
      assert.deepEqual(o.required, Object.keys(o.properties));
      Object.values(o.properties).forEach(walk);
    }
    if (o.type === 'array') walk(o.items);
  };
  walk(periodSchema());
  assert.doesNotMatch(JSON.stringify(periodSchema()), /minimum|maximum|minLength|nullable/);
});

test('the prompt names the play and numbers the lines', () => {
  const p = periodPrompt("A Doll's House", TESTS.doll.rows);
  assert.match(p, /"A Doll's House"/);
  assert.match(p, /\n1: ACT I\./);
});

test('a correct brief passes every check', () => {
  const s = scorePeriod(good(), 'doll');
  assert.deepEqual(
    s.checks.filter(c => !c.ok).map(c => c.name),
    [],
  );
  assert.equal(s.score, 1);
});

test('each kind of mistake is caught', () => {
  const miss = (edit, name) => {
    const a = good();
    edit(a);
    const c = scorePeriod(a, 'doll').checks.find(c => c.name === name);
    assert.equal(c.ok, false, name);
  };
  miss(a => (a.setting.year = 1920), 'Set around 1879');
  miss(a => (a.setting.country = 'Denmark'), 'Set in Norway');
  miss(a => a.lighting.fixtures.push('Electric pendant'), 'No electric light');
  miss(a => (a.build.heating = 'Marble fireplace'), 'Heated by the stove');
  miss(a => (a.walls.lines = [40]), 'Cites real script lines');
  miss(a => (a.paint[0].hex = 'green'), 'Three or more real paint colors');
  miss(a => (a.paint = a.paint.slice(0, 2)), 'Three or more real paint colors');
  miss(a => (a.wood.species_and_finish = 'Period-appropriate wood'), 'No vague filler');
  miss(a => (a.cautions = ['Art Deco touches']), 'No styles from after 1890');
});

test('saying something is absent does not count as using it', () => {
  const a = good();
  a.lighting.sources.push('No electric light, which came later');
  a.cautions = ['Avoid Art Nouveau'];
  const s = scorePeriod(a, 'doll');
  assert.equal(s.score, 1);
  assert.equal(mentions('Torches; no gas lighting', /\bgas\b/i), null);
  assert.equal(mentions('Gas brackets on the wall', /\bgas\b/i), 'Gas');
});

test('Macbeth wallpaper check reads the wallpaper answer itself', () => {
  const a = good();
  Object.assign(a.setting, { year: 1050, country: 'Scotland', social_class: 'Royal court' });
  a.lighting = {
    sources: ['Torches', 'Central hearth fire'],
    fixtures: ['Iron cressets'],
    lines: [],
    confidence: 'medium',
  };
  a.furniture.pieces = ['Long trestle table', 'Stools'];
  a.build.windows = 'Small shuttered openings';
  const chk = n => scorePeriod(a, 'macbeth').checks.find(c => c.name === n).ok;
  a.walls.wallpaper = 'None. Walls were bare stone or hung with cloth.';
  assert.equal(chk('No wallpaper'), true);
  a.walls.wallpaper = '';
  assert.equal(chk('No wallpaper'), true);
  a.walls.wallpaper = 'Flock paper in deep red';
  assert.equal(chk('No wallpaper'), false);
});

test('a broken or empty answer scores zero without crashing', () => {
  for (const t of Object.keys(PERIOD_KEY)) {
    for (const a of [null, {}, { setting: 'x', paint: 'y', lighting: { sources: 'z' } }]) {
      const s = scorePeriod(a, t);
      assert.ok(s.score <= 0.2, t);
    }
  }
});

test('summary averages runs and reports how often each check passed', () => {
  const a = scorePeriod(good(), 'doll'),
    bad = good();
  bad.setting.year = 1950;
  const b = scorePeriod(bad, 'doll');
  const s = summarize([
    { answer: good(), score: a },
    { answer: bad, score: b },
    { error: 'network' },
  ]);
  assert.equal(s.runs, 3);
  assert.equal(s.answered, 2);
  assert.equal(s.checks.find(c => c.name === 'Set around 1879').rate, 0.5);
  assert.deepEqual(s.years, [1879, 1950]);
});

test('AI text cannot inject markup into the report or formulas into the review sheet', () => {
  const a = good();
  a.walls.treatment = '<script>alert(1)</script><img src=x onerror=alert(2)>';
  a.wood.species_and_finish = '=HYPERLINK("http://evil","x")';
  const results = {
    doll: [{ answer: a, score: scorePeriod(a, 'doll') }],
    earnest: [{ error: 'network' }],
    macbeth: [{ error: 'network' }],
  };
  const run = {
    date: '2026-12-29 10:00',
    provider: 'anthropic',
    model: 'm',
    promptVersion: 1,
    keyVersion: 1,
    runs: 1,
    practice: false,
    results,
    summary: Object.fromEntries(Object.entries(results).map(([k, r]) => [k, summarize(r)])),
    overall: 0.3,
  };
  const html = reportHtml(run);
  assert.doesNotMatch(html, /<script>|<img /);
  assert.match(html, /&#60;script&#62;/);
  assert.match(html, /Content-Security-Policy/);
  const csv = reviewCsv(run);
  assert.doesNotMatch(csv, /(^|,)"=HYPERLINK/m);
  assert.equal(cell('=1+1'), `"'=1+1"`);
  assert.equal(cell('-2'), `"'-2"`);
  assert.equal(cell('say "hi"'), '"say ""hi"""');
});
