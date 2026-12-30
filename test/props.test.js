import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findProps,
  propWords,
  speaker,
  cleanProps,
  propBroken,
  propsCsv,
} from '../src/engine/props.js';
import { clean, ingest } from '../src/engine/project.js';
import { draftSchema } from '../src/engine/prompt.js';
import { sample } from '../src/engine/sample.js';
import { TESTS } from '../src/engine/benchmark.js';

const lines = (...t) => t.map((t, i) => ({ id: i + 1, t }));

test('finds props, one per name per scene, with later lines listed', () => {
  const p = findProps(
    lines(
      'A letter lies on the table.',
      'THOMAS sits.',
      'EDITH burns the letter in the grate.',
      'NORA: Give me the key.',
    ),
  );
  assert.deepEqual(
    p.map(x => [x.name, x.line, x.also, x.who]),
    [
      ['Letter', 1, [3], 'Edith'],
      ['Key', 4, [], 'Nora'],
    ],
  );
});

test('words that name set pieces are left to the set', () => {
  assert.deepEqual(
    propWords('Basket chairs, and a table covered with books.').map(q => q.name),
    ['book'],
  );
  assert.deepEqual(
    propWords('a small book-case with well-bound books').map(q => q.name),
    ['book'],
  );
  assert.deepEqual(
    propWords('She lights the Christmas tree.').map(q => q.name),
    ['christmas tree'],
  );
  const t = TESTS.earnest.rows.map((t, i) => ({ id: i + 1, t }));
  assert.deepEqual(
    findProps(t).map(p => p.name),
    ['Book', 'Flowers'],
  );
});

test('does not find a prop twice', () => {
  const t = lines('A letter lies on the table.'),
    first = findProps(t);
  assert.deepEqual(findProps(t, first), []);
});

test('works out who handles a prop', () => {
  assert.equal(speaker('LADY MACBETH: You look but on a stool.'), 'Lady Macbeth');
  assert.equal(speaker('EDITH burns the letter.'), 'Edith');
  for (const t of ['INT. KITCHEN - DAY', 'ACT I. SCENE.', 'The door slams.', 'A letter lies here.'])
    assert.equal(speaker(t), '', t);
});

test('props survive saving and opening, with ids that never clash with pieces', () => {
  const P = sample();
  P.scenes[0].props = findProps(P.scenes[0].text);
  const Q = clean(JSON.parse(JSON.stringify(P))),
    ids = Q.scenes.flatMap(s => [...s.pieces, ...s.props].map(x => x.id));
  assert.equal(Q.scenes[0].props.length, 2);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(Q.scenes[0].props[0].who, 'Edith');
  assert.deepEqual(Q.scenes[0].props[0].also, [10]);
});

test('hostile prop data is bounded and tidied', () => {
  const bad = [
    null,
    'x',
    42,
    {
      name: '<img src=x onerror=alert(1)>'.repeat(20),
      line: '7',
      word: {},
      who: ['a'],
      owned: 'yes',
      also: '1,2',
    },
    ...Array(300).fill({ name: 'p' }),
  ];
  let n = 0;
  const out = cleanProps(bad, () => ++n);
  assert.equal(out.length, 200);
  assert.equal(out[0].name.length, 60);
  assert.equal(out[0].line, 7);
  assert.equal(out[0].word, '[object Object]'.slice(0, 40));
  assert.deepEqual(out[0].also, []);
  assert.equal(out[0].owned, true);
  assert.deepEqual(
    cleanProps('nope', () => 1),
    [],
  );
});

test('an AI prop is linked only if its word is really in its line', () => {
  const rows = ['A letter lies on the table.', 'He drinks.'];
  const j = {
    scenes: [
      {
        from: 1,
        to: 2,
        pieces: [],
        props: [
          { name: 'Letter', line: 1, word: 'letter', who: '', why: '' },
          { name: 'Cup', line: 2, word: 'cup', who: '', why: 'He drinks, so he needs a cup.' },
          { name: 'Ghost', line: 99, word: 'x' },
        ],
      },
    ],
  };
  ingest(j, rows);
  const p = j.scenes[0].props;
  assert.deepEqual(
    p.map(x => [x.line, x.word, x.src]),
    [
      [1, 'letter', 'script'],
      [2, '', 'idea'],
      [1, '', 'idea'],
    ],
  );
});

test('a prop is flagged when its word leaves the script', () => {
  const t = lines('A letter lies on the table.'),
    p = { line: 1, word: 'letter' };
  assert.equal(propBroken(p, t), false);
  t[0].t = 'A telegram lies on the table.';
  assert.equal(propBroken(p, t), true);
  assert.equal(propBroken({ line: 1, word: '' }, t), false);
});

test('props list CSV has every prop and guards against spreadsheet formulas', () => {
  const s = {
    title: 'Act 1',
    text: lines('A letter lies on the table.'),
    props: [
      {
        name: 'Letter',
        line: 1,
        word: 'letter',
        also: [3],
        who: 'Edith',
        preset: 'On the table',
        notes: '',
        owned: false,
      },
      {
        name: '=HYPERLINK("x")',
        line: 0,
        word: '',
        who: '',
        preset: '',
        notes: '@risk',
        owned: true,
      },
    ],
  };
  const csv = propsCsv([s]);
  assert.match(
    csv,
    /"Act 1","Letter","Edith","1: A letter lies on the table. \(also lines 3\)","On the table","","No","Named in script"/,
  );
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.match(csv, /"'@risk"/);
});

test('the AI answer schema asks for props', () => {
  const prop = draftSchema().properties.scenes.items.properties.props.items;
  assert.deepEqual(prop.required, ['name', 'line', 'word', 'who', 'why']);
  assert.equal(prop.additionalProperties, false);
});

test('who handles a prop, in stage-play formats: cue lines, inline NAME., and Enter', () => {
  const lines = [
    'Enter Lady Macbeth, reading a letter.',
    'FIRST WITCH.',
    'Fair is foul, and here is the dagger.',
    'FREDDY. I brought the umbrella.',
    'NORA: Give me the key.',
  ].map((t, i) => ({ id: i + 1, t }));
  const who = Object.fromEntries(findProps(lines).map(prop => [prop.name, prop.who]));
  assert.deepEqual(who, {
    Letter: 'Lady Macbeth',
    Dagger: 'First Witch',
    Umbrella: 'Freddy',
    Key: 'Nora',
  });
});

test("a word after an elision apostrophe is not a word of its own: murd'ring has no ring", async () => {
  const { hasWord } = await import('../src/engine/link.js');
  assert.ok(!hasWord('your murd’ring ministers', 'ring'));
  assert.ok(!hasWord("o'er the hill", 'er'));
  assert.ok(hasWord('give me the ring', 'ring'));
  assert.ok(hasWord('“Ring” is all she said', 'ring'));
  assert.ok(hasWord('the ring’s stone', 'ring'));
});

test('props come from stage directions, not figures of speech in dialogue', () => {
  const lines = [
    'Enter Lady Macbeth, reading a letter.',
    'LADY MACBETH.',
    'Nor heaven peep through the blanket of the dark.',
    'ROSS. And fan our people cold.',
    'NORA. [Takes the key from her pocket.] There it is.',
    'A teapot stands on the stove.',
    'EDITH burns the ledger in the grate.',
  ].map((t, i) => ({ id: i + 1, t }));
  const found = findProps(lines).map(prop => prop.name);
  assert.deepEqual(found.sort(), ['Book', 'Key', 'Letter', 'Teapot']);
});
