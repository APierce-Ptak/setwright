// Script reading end to end against a stand-in Claude: a flawed Macbeth draft is drafted, then
// repaired.
import { createServer } from 'node:http';
import { run, ok, eq, wait, ROOT, click, note } from './harness.mjs';
import { pathToFileURL } from 'node:url';
const { TESTS } = await import(pathToFileURL(ROOT + '/src/engine/benchmark.js').href);
const flawed = {
  name: 'Macbeth',
  scenes: [
    {
      title: 'Act 3, scene 4: The banquet',
      mood: 'Lamplit evening',
      from: 1,
      to: 9,
      pieces: TESTS.macbeth.pieces().map(p => ({
        x: 0,
        z: 0,
        y: 0,
        rot: 0,
        w: 30,
        h: 30,
        d: 30,
        c1: '#555555',
        c2: '#333333',
        detail: 'plain',
        ...p,
      })),
      props: [
        { name: 'Cup', line: 3, word: '', who: 'Macbeth', why: 'He drinks to the general joy.' },
      ],
    },
  ],
};
const sse = (res, text) => {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const ev = (type, d) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
  ev('message_start', {
    message: {
      id: 'm',
      type: 'message',
      role: 'assistant',
      model: 'claude-opus-5-6',
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 0 },
    },
  });
  ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
  ev('content_block_stop', { index: 0 });
  ev('message_delta', {
    delta: { stop_reason: 'end_turn', stop_sequence: null },
    usage: { output_tokens: 1 },
  });
  ev('message_stop', {});
  res.end();
};
const calls = [];
const srv = createServer((q, r) => {
  let b = '';
  q.on('data', c => (b += c));
  q.on('end', () => {
    const p = JSON.parse(b).messages[0].content;
    if (/NUMBERED SCRIPT/.test(p)) {
      calls.push('draft');
      return sse(r, JSON.stringify(flawed));
    }
    calls.push('repair');
    const ids = [...p.matchAll(/^(\d+): [^\n]*\(throne\) x (-?\d+)/gm)].map(m => ({
      id: +m[1],
      x: +m[2],
    }));
    sse(
      r,
      JSON.stringify({
        moves: ids.map(t => ({ id: t.id, x: t.x < 0 ? -100 : 100, z: -60, rot: 0, w: 34, d: 26 })),
      }),
    );
  });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
process.env.SETSTAGE_AI_BASE_URL = 'http://127.0.0.1:' + srv.address().port;
await run(async ({ js }) => {
  await js(click('nav [data-t=script]'));
  await wait(200);
  ok(await js(`document.querySelector('[data-a=read]').disabled`), 'reading is off without a key');
  await js(
    `document.getElementById('aikey').value='sk-ant-fake';document.querySelector('[data-a=savekey]').click()`,
  );
  await wait(600);
  ok(!(await js(`document.querySelector('[data-a=read]').disabled`)), 'reading is on with a key');
  await js(
    `const t=document.getElementById('draft');t.value=${JSON.stringify(TESTS.macbeth.rows.join('\n'))};t.dispatchEvent(new Event('input',{bubbles:true}))`,
  );
  await js(click('[data-a=read]'));
  let n = '';
  for (let i = 0; i < 40 && !n; i++) {
    await wait(400);
    n = await js(note);
  }
  eq(
    n,
    'Drafted, and 2 problems fixed automatically. The set check found nothing left to fix.',
    'draft message',
  );
  eq(calls, ['draft', 'repair'], 'AI calls');
  await js(click('nav [data-t=props]'));
  await wait(200);
  ok(
    /Cup/.test(await js(`document.querySelector('#panel .list').textContent`)),
    'implied prop came through',
  );
  srv.close();
});
