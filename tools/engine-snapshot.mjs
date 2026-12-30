// Fingerprint everything the engine produces, to prove a rewrite of engine code changes no number,
// file or prompt. Run before and after, then compare. Plain Node; no app window.
//
// Usage:
//   node tools/engine-snapshot.mjs <out.json>
//   node tools/engine-snapshot.mjs --compare <before.json> <after.json>
//
// For the sample project and the three test plays: every piece's parts, each scene's takeoff
// (cut list, plywood layouts, budget), set checks, score, props found, the AI prompts and schemas,
// every file in the production package (DXF, OBJ, GLB, CSV, ...), ground plans, build sheets,
// shift plots and the all-scenes takeoff; and every piece type's parts at its smallest, default
// and largest size. Values are kept as text where small, else as a SHA-256.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

if (process.argv[2] === '--compare') compare(process.argv[3], process.argv[4]);
else await record(process.argv[2]);

async function record(out) {
  if (!out) throw Error('Give the output file: node tools/engine-snapshot.mjs out.json');
  const engine = async name =>
    import(
      pathToFileURL(new URL(`../src/engine/${name}.js`, import.meta.url).pathname.slice(1)).href
    );
  const { clean } = await engine('project');
  const { sample } = await engine('sample');
  const { TESTS, testScene, score } = await engine('benchmark');
  const { parts, TYPES } = await engine('parts');
  const { makePiece } = await engine('sample');
  const { takeoff } = await engine('takeoff');
  const { checkScene } = await engine('check');
  const { productionPackage, buildCsv } = await engine('exchange');
  const { draftPrompt, draftSchema, splitScript } = await engine('prompt');
  const { repairPrompt, repairSchema } = await engine('repair');
  const { periodPrompt, periodSchema, scorePeriod, summarize } = await engine('period');
  const { findProps, propsCsv } = await engine('props');
  const { planHtml } = await engine('plan');
  const { sheetsHtml } = await engine('sheets');
  const { shifts, shiftCsv, buildOnce } = await engine('shift');
  const { readXml, fdxText, scriptText } = await engine('script');
  const { pdfToText } = await import(new URL('../desktop/pdf.mjs', import.meta.url).href);

  const shots = {};
  const blobs = [];
  const keep = (name, value) => {
    const text =
      value instanceof Uint8Array ? Buffer.from(value).toString('base64') : JSON.stringify(value);
    shots[name] =
      text.length > 200 ? 'sha256:' + crypto.createHash('sha256').update(text).digest('hex') : text;
  };
  const projects = {
    sample: clean(sample()),
    tests: clean({
      name: 'Test plays',
      stage: [360, 240],
      scenes: Object.keys(TESTS).map(testScene),
    }),
  };
  for (const [label, project] of Object.entries(projects)) {
    const ctx = { stage: project.stage, prices: project.prices, name: project.name };
    project.scenes.forEach((scene, i) => {
      const at = `${label} scene ${i}`;
      for (const piece of scene.pieces) keep(`${at} parts ${piece.id}`, parts(piece));
      keep(`${at} takeoff`, takeoff([scene], project.prices));
      keep(`${at} checks`, checkScene(scene, project.stage));
      if (scene.test) keep(`${at} score`, score(scene, project.stage));
      keep(`${at} props found`, findProps(scene.text, []));
      const rows = scene.text.map(line => line.t);
      keep(`${at} draft prompt`, draftPrompt(rows, project.stage));
      keep(`${at} split`, splitScript(rows, 200));
      keep(
        `${at} repair prompt`,
        repairPrompt(scene, project.stage, checkScene(scene, project.stage)),
      );
      keep(`${at} build csv`, buildCsv([scene], project.prices));
      const zipped = productionPackage(scene, ctx);
      if (zipped instanceof Blob) blobs.push([`${at} package`, zipped]);
      else keep(`${at} package`, zipped);
    });
    keep(`${label} plans`, planHtml(project));
    keep(`${label} sheets`, sheetsHtml(project));
    keep(`${label} shifts`, shifts(project.scenes));
    keep(`${label} shift csv`, shiftCsv(project.scenes));
    keep(`${label} props csv`, propsCsv(project.scenes));
    const once = buildOnce(project.scenes);
    keep(`${label} build once`, once);
    keep(`${label} all scenes takeoff`, takeoff(once.scenes, project.prices));
  }
  // Every piece type at its smallest, default and largest size, plain and with paneling, so a
  // recipe that no sample uses is covered too.
  for (const [type, [, defaultSize, smallest, largest]] of Object.entries(TYPES))
    for (const [label, size] of Object.entries({ smallest, defaultSize, largest }))
      for (const detail of ['plain', 'wainscot']) {
        const [w, h, d] = size;
        const piece = makePiece(type, type, 0, 0, 0, '#808080', '#404040', 'idea', '', {
          w,
          h,
          d,
          detail,
        });
        keep(`type ${type} ${label} ${detail} parts`, parts(piece));
      }
  for (const [name, play] of Object.entries(TESTS))
    keep(`period prompt ${name}`, periodPrompt(play.title, play.rows));
  // Script import: every test play as text and as Final Draft, the test suite's tricky Final Draft
  // file, hostile files that must be refused (their messages are recorded), and the PDF fixture
  // through the real PDF reader.
  const xmlText = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  for (const [name, play] of Object.entries(TESTS)) {
    keep(`script text ${name}`, scriptText('play.txt', play.rows.join('\n')));
    const paragraphs = play.rows.map(
      row => `<Paragraph Type="Action"><Text>${xmlText(row)}</Text></Paragraph>`,
    );
    const fdx = `<FinalDraft><Content>${paragraphs.join('')}</Content></FinalDraft>`;
    keep(`script fdx ${name}`, scriptText('play.fdx', fdx));
  }
  const testSuiteFdx = fs
    .readFileSync(new URL('../test/script.test.js', import.meta.url), 'utf8')
    .match(/const FDX = `([\s\S]*?)`;/)[1];
  keep('script fdx test suite', fdxText(testSuiteFdx));
  const refused = [
    '<FinalDraft><Content></FinalDraft>',
    '<a></b>',
    '<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><FinalDraft>&e;</FinalDraft>',
    '<FinalDraft>&unknown;</FinalDraft>',
    '<a x=1></a>',
    '<a></a><b></b>',
    'text<a></a>',
    '<a>'.repeat(100) + '</a>'.repeat(100),
  ];
  refused.forEach((xml, i) => {
    try {
      keep(`script refused ${i}`, readXml(xml) && 'ACCEPTED');
    } catch (e) {
      keep(`script refused ${i}`, 'refused: ' + e.message);
    }
  });
  const pdf = fs.readFileSync(new URL('../test/fixtures/script.pdf', import.meta.url));
  keep('script pdf fixture', await pdfToText(new Uint8Array(pdf)));
  // The period scorer, on three fixed briefs per play: empty, generic, and one that names an
  // anachronism, denies another ("no electric light") and gives specific colors.
  const generic = {
    setting: {
      year: 1879,
      year_note: '',
      place: 'Oslo',
      country: 'Norway',
      social_class: 'middle class',
      season: 'winter',
      time_of_day: 'evening',
      lines: [1, 2],
    },
    walls: {
      treatment: 'painted plaster',
      wallpaper: 'damask',
      moldings: 'cornice',
      lines: [3],
      confidence: 'medium',
    },
    wood: { species_and_finish: 'mahogany, shellac', lines: [], confidence: 'medium' },
    lighting: {
      sources: ['oil lamp', 'candles'],
      fixtures: ['table lamp'],
      lines: [4],
      confidence: 'high',
    },
    paint: [
      { name: 'Green', hex: '#46624f', use: 'walls', basis: 'Scandinavian interiors of the 1870s' },
      { name: 'Cream', hex: '#e2d8c0', use: 'trim', basis: 'historic lime wash' },
      { name: 'Red', hex: '#7c2531', use: 'upholstery', basis: 'madder pigment' },
    ],
    furniture: {
      style: 'Biedermeier',
      pieces: ['stove', 'piano', 'rocking chair'],
      lines: [5],
      confidence: 'medium',
    },
    build: {
      doors: 'panelled',
      windows: 'sash',
      floor: 'boards',
      heating: 'tile stove',
      other: '',
      lines: [],
      confidence: 'low',
    },
    cautions: [],
  };
  const anachronistic = {
    ...generic,
    lighting: {
      sources: ['electric light bulbs'],
      fixtures: ['no gas lamps'],
      lines: [],
      confidence: 'low',
    },
    paint: [{ name: 'Period-appropriate color', hex: 'green', use: '', basis: '' }],
  };
  // As desktop/period-test.mjs records runs: per play, a list of { answer, score }.
  for (const name of Object.keys(TESTS)) {
    const runs = [{}, generic, anachronistic].map((answer, i) => {
      const score = scorePeriod(answer, name);
      keep(`period score ${name} brief ${i}`, score);
      return { answer, score };
    });
    keep(`period summary ${name}`, summarize(runs));
  }
  keep('draft schema', draftSchema());
  keep('repair schema', repairSchema());
  keep('period schema', periodSchema());

  // The production package is a Blob (a zip); compare its bytes.
  for (const [name, blob] of blobs) keep(name, new Uint8Array(await blob.arrayBuffer()));
  fs.writeFileSync(out, JSON.stringify(shots, null, 1));
  console.log(`${Object.keys(shots).length} engine outputs fingerprinted to ${out}`);
}

function compare(beforeFile, afterFile) {
  const before = JSON.parse(fs.readFileSync(beforeFile, 'utf8'));
  const after = JSON.parse(fs.readFileSync(afterFile, 'utf8'));
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const differ = keys.filter(k => before[k] !== after[k]);
  for (const k of differ.slice(0, 10)) console.log(`DIFFERENT: ${k}`);
  console.log(
    differ.length
      ? `${differ.length} of ${keys.length} engine outputs differ.`
      : `All ${keys.length} engine outputs are identical.`,
  );
  process.exit(differ.length ? 1 : 0);
}
