import test from 'node:test';
import assert from 'node:assert/strict';
import { pickScale, planSheet, planHtml } from '../src/engine/plan.js';
import { TESTS, testScene } from '../src/engine/benchmark.js';
import { clean } from '../src/engine/project.js';
import { productionPackage } from '../src/engine/exchange.js';

const P = () =>
  clean({ name: 'Test plays', stage: [360, 240], scenes: Object.keys(TESTS).map(testScene) });

test('picks the largest standard scale that fits the sheet', () => {
  assert.equal(pickScale([360, 240]).label, `1/4" = 1'-0"`);
  // 3/4" would need 11.25 in, the area is 11.1
  assert.equal(pickScale([144, 96]).label, `1/2" = 1'-0"`);
  // 10 x 6 ft: (120+36)/12*.75 = 9.75 wide, (72+66)/12*.75 = 8.6 deep
  assert.equal(pickScale([120, 72]).label, `3/4" = 1'-0"`);
  assert.equal(pickScale([720, 480]).label, `1/8" = 1'-0"`);
});

test('a sheet keys every piece, gives the scale, and says it is not engineered', () => {
  const p = P(),
    s = p.scenes[2],
    svg = planSheet(s, { stage: p.stage, name: p.name }, 3, 3);
  assert.match(svg, /^<svg [^>]*width="17in" height="11in" viewBox="0 0 17 11"/);
  for (let i = 1; i <= s.pieces.length; i++) assert.ok(svg.includes(`>${i}</text>`), `tag ${i}`);
  assert.ok(svg.includes('Macbeth&#39;s throne'));
  // quote marks are escaped in SVG text
  assert.ok(svg.includes('Scale 1/4&#34; = 1&#39;-0&#34; on 11 × 17'));
  assert.match(svg, /Not an engineered drawing/);
  assert.match(svg, /Sheet 3 of 3/);
  assert.equal((svg.match(/<polygon /g) || []).length, s.pieces.length);
});

test('text from the project cannot break out of the drawing', () => {
  const p = P(),
    s = p.scenes[0];
  s.pieces[0].name = '</text><script>alert(1)</script>';
  s.title = '<img src=x onerror=alert(2)>';
  const svg = planSheet(s, { stage: p.stage, name: '"><svg onload=alert(3)>' });
  assert.doesNotMatch(svg, /<script|<img |<svg onload/i);
  assert.equal((svg.match(/<svg/g) || []).length, 1);
  assert.equal((svg.match(/<\/svg>/g) || []).length, 1);
});

test('all scenes print as one page each', () => {
  const html = planHtml(P());
  assert.equal((html.match(/<svg /g) || []).length, 3);
  assert.match(html, /@page\{size:17in 11in;margin:0\}/);
  assert.match(html, /Content-Security-Policy/);
});

test('every piece footprint lies inside the drawing frame', () => {
  const p = P();
  for (const s of p.scenes) {
    const svg = planSheet(s, { stage: p.stage, name: p.name });
    for (const m of svg.matchAll(/<polygon points="([^"]+)"/g))
      for (const xy of m[1].split(' ')) {
        const [x, y] = xy.split(',').map(Number);
        assert.ok(x > 0.5 && x < 12 && y > 0.5 && y < 10.5, `${s.title}: ${xy}`);
      }
  }
});

test('the production package includes the ground plan and the props list', async () => {
  const p = P(),
    b = productionPackage(p.scenes[0], { stage: p.stage, prices: p.prices, name: p.name }),
    bytes = new Uint8Array(await b.arrayBuffer()),
    t = new TextDecoder().decode(bytes);
  assert.ok(t.includes('ground-plan.svg'));
  assert.ok(t.includes('props-list.csv'));
});
