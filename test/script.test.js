import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readXml, fdxText, scriptText, pdfLayout } from '../src/engine/script.js';
import { pdfToText } from '../desktop/pdf.mjs';

const FDX = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
<!-- a comment -->
<Content>
<Paragraph Type="Scene Heading"><Text>int. parlor - night</Text></Paragraph>
<Paragraph Type="Action"><Text>A letter lies on the table. </Text><Text Style="Bold">EDITH</Text><Text> enters.</Text></Paragraph>
<Paragraph Type="Character"><Text>EDITH</Text></Paragraph>
<Paragraph Type="Parenthetical"><Text>(quietly)</Text></Paragraph>
<Paragraph Type="Dialogue"><Text>Tom &amp; I &#8212; never &lt;again&gt;.</Text></Paragraph>
<Paragraph Type="Action"><Text><![CDATA[She burns it & leaves.]]></Text></Paragraph>
<Paragraph Type="Action"/>
</Content>
<TitlePage><Content><Paragraph><Text>Not part of the script</Text></Paragraph></Content></TitlePage>
</FinalDraft>`;

test('reads a Final Draft file into script lines', () => {
  assert.equal(
    fdxText(FDX),
    'INT. PARLOR - NIGHT\nA letter lies on the table. EDITH enters.\nEDITH: (quietly) Tom & I \u2014 never <again>.\nShe burns it & leaves.',
  );
  assert.equal(scriptText('play.FDX', FDX), fdxText(FDX));
  assert.equal(scriptText('play.txt', 'plain'), 'plain');
});

test('refuses broken or dangerous XML', () => {
  const bad = [
    '<FinalDraft><Content></FinalDraft>',
    '<FinalDraft><Content>',
    '<a></b>',
    '<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><FinalDraft>&e;</FinalDraft>',
    '<FinalDraft>&unknown;</FinalDraft>',
    '<a x=1></a>',
    '<a></a><b></b>',
    'text<a></a>',
    '<Other><Content/></Other>',
    '<FinalDraft><Content><Paragraph><Text></Text></Paragraph></Content></FinalDraft>',
  ];
  for (const x of bad) assert.throws(() => fdxText(x), undefined, x);
  assert.throws(() => readXml('<a>'.repeat(100) + '</a>'.repeat(100)), /deeply/);
  assert.throws(() => readXml('<r>' + '<a/>'.repeat(20) + '</r>', { maxNodes: 10 }), /too many/);
  assert.throws(() => readXml(42), /not text/);
});

test('attribute and entity decoding', () => {
  const r = readXml(`<a k='1 &amp; 2' j="&#x41;&quot;"><b>x</b>y</a>`);
  assert.deepEqual(r.attrs, { k: '1 & 2', j: 'A"' });
  assert.equal(r.kids[0].name, 'b');
  assert.equal(r.kids[1], 'y');
});

const L = (y, x, str) => ({ str, x, y, w: str.length * 6, h: 12 });
test('PDF layout: joins wrapped lines, drops page furniture, builds speeches', () => {
  const p1 = [
    L(760, 500, '1.'),
    L(720, 72, 'INT. PARLOR - NIGHT'),
    L(696, 72, 'A letter lies on the table. EDITH'),
    L(684, 72, 'enters and sees it.'),
    L(660, 250, 'EDITH'),
    L(648, 180, 'You were never going'),
    L(636, 180, 'to tell me.'),
    L(612, 72, 'She burns the letter.'),
    L(60, 300, '(CONTINUED)'),
  ];
  const p2 = [
    L(760, 500, '2.'),
    L(720, 250, "EDITH (CONT'D)"),
    L(708, 180, 'Never.'),
    L(684, 72, 'ACT TWO'),
    L(660, 72, 'NORA. Here is the key.'),
  ];
  assert.equal(
    pdfLayout([p1, p2]),
    'INT. PARLOR - NIGHT\nA letter lies on the table. EDITH enters and sees it.\nEDITH: You were never going to tell me.\nShe burns the letter.\nEDITH: Never.\n\nACT TWO\nNORA. Here is the key.',
  );
});

test('PDF layout: running headers repeated on most pages are dropped', () => {
  const page = n => [
    L(770, 72, 'THE LAST LETTER - Draft 3'),
    L(720, 72, `Line on page ${n}.`),
    L(40, 300, `Page ${n} of 4`),
  ];
  assert.equal(
    pdfLayout([1, 2, 3, 4].map(page)),
    'Line on page 1.\nLine on page 2.\nLine on page 3.\nLine on page 4.',
  );
});

test('PDF layout: a PDF with no text says so', () => {
  assert.throws(() => pdfLayout([[], []]), /no text/);
  assert.throws(() => pdfLayout('x'), /no text/);
  assert.throws(() => pdfLayout([[{ str: '3', x: 1, y: 1 }]]), /no text/);
});

test('reads a real screenplay PDF', async () => {
  const t = await pdfToText(readFileSync(new URL('./fixtures/script.pdf', import.meta.url)));
  const lines = t.split('\n');
  assert.equal(lines[0], 'INT. PARLOR, 1892 - NIGHT');
  assert.match(
    t,
    /^EDITH: \(quietly\) You were never going to tell me, were you\? Not tonight, not ever, not while the lamp was still lit\.$/m,
  );
  assert.match(
    t,
    /^THOMAS: Edith, wait\. Let me explain before you do something we will both regret\. I meant to tell you at Christmas\.$/m,
  );
  assert.match(
    t,
    /\n\nEXT\. GARDEN - DUSK\nA bench under a large yew tree\. Roses climb the fence\.$/,
  );
  assert.doesNotMatch(t, /^\d+\.$|MORE|CONT'D/m);
});

test('garbage instead of a PDF is refused', async () => {
  await assert.rejects(pdfToText(Buffer.from('not a pdf at all')));
});

test('a scene heading starts with a capital: a wrapped line "scene is playing" is not one', async () => {
  const { HEADING } = await import('../src/engine/script.js');
  for (const heading of [
    'ACT I',
    'Act II',
    'SCENE 3',
    'Scene II. A Camp near Forres.',
    'INT. PARLOR',
    'EXT. GARDEN',
  ])
    assert.ok(HEADING.test(heading), heading);
  for (const line of [
    'scene is playing the music of the last figure',
    'act now, before it is too late',
    'interior of the room',
  ])
    assert.ok(!HEADING.test(line), line);
});

test('pasted scripts: wrapped paragraphs become one line; line-per-line scripts are left alone', async () => {
  const { scriptLines } = await import('../src/engine/script.js');
  const wrapped =
    'ACT I\n\nNORA. Hide the Christmas Tree carefully,\nHelen. Be sure the children\ndo not see it.\n\n' +
    '[She takes off her hat\nand coat.]\n';
  assert.deepEqual(scriptLines(wrapped), [
    'ACT I',
    'NORA. Hide the Christmas Tree carefully, Helen. Be sure the children do not see it.',
    '[She takes off her hat and coat.]',
  ]);
  const plain = 'INT. PARLOR - NIGHT\nA letter lies on the table.\nEDITH: You knew.\n';
  assert.deepEqual(scriptLines(plain), [
    'INT. PARLOR - NIGHT',
    'A letter lies on the table.',
    'EDITH: You knew.',
  ]);
  const screenplay = 'INT. PARLOR - NIGHT\n\nA letter lies on the table.\n\nEDITH: You knew.\n';
  assert.deepEqual(scriptLines(screenplay), [
    'INT. PARLOR - NIGHT',
    'A letter lies on the table.',
    'EDITH: You knew.',
  ]);
});

// A whole speech is one line, and the longest Shakespeare speeches run past what a project keeps
// per line. They are split at sentence ends so no words are lost.
test('a speech longer than a line holds is split at sentence ends, losing nothing', async () => {
  const { scriptLines, LONGEST_LINE } = await import('../src/engine/script.js');
  const { clean } = await import('../src/engine/project.js');
  const speech = 'MACBETH. ' + 'The night is long, and the bell has rung. '.repeat(50).trim();
  const lines = scriptLines(`ACT I\n\n${speech.replace(/, /g, ',\n')}\n\nExit.`);
  const pieces = lines.slice(1, -1);
  assert.ok(pieces.length >= 3, `${pieces.length} lines`);
  assert.ok(pieces.every(line => line.length <= LONGEST_LINE));
  assert.ok(
    pieces.every(line => line.endsWith('.')),
    'cut at sentence ends',
  );
  assert.ok(pieces[0].startsWith('MACBETH. '));
  assert.equal(pieces.join(' '), speech);
  const scene = clean({ scenes: [{ title: 'A', text: lines.map((t, i) => ({ id: i + 1, t })) }] });
  assert.equal(
    scene.scenes[0].text.map(line => line.t).join(' '),
    lines.join(' '),
    'clean keeps it',
  );
});

test('a long line with no sentence end is split at a space', async () => {
  const { scriptLines, LONGEST_LINE } = await import('../src/engine/script.js');
  const words = 'word '.repeat(400).trim();
  const lines = scriptLines(`A\n\n${words}`);
  assert.ok(lines.slice(1).every(line => line.length <= LONGEST_LINE));
  assert.equal(lines.slice(1).join(' '), words);
});
