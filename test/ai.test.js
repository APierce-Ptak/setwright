// Script reading, tested against a stand-in server that imitates the Claude and OpenAI APIs.
// No real key or internet needed. This checks what we send and how we handle each answer, not
// answer quality.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { draft, MODELS } from '../desktop/ai.mjs';
import { TYPES } from '../src/engine/parts.js';

const SET = {
  name: 'Test play',
  scenes: [
    {
      title: 'Act 1: parlor',
      mood: 'Harsh daylight',
      from: 1,
      to: 3,
      pieces: [
        {
          type: Object.keys(TYPES)[0],
          name: 'Wall',
          x: 0,
          z: -90,
          y: 0,
          rot: 0,
          w: 96,
          h: 120,
          d: 1,
          c1: '#445566',
          c2: '#ddccbb',
          detail: 'plain',
          line: 1,
          word: '',
          why: 'Backs the room.',
        },
      ],
    },
  ],
};
const rows = ['ACT 1. A parlor.', 'NORA enters.', 'She hides the letter.'];

// One fake server for both APIs. reply(kind, body, res) decides each answer; seen collects request
// bodies.
async function fake(t, reply) {
  const seen = [];
  const server = createServer((req, res) => {
    let b = '';
    req.on('data', c => (b += c));
    req.on('end', () => {
      const body = JSON.parse(b || '{}');
      seen.push({ url: req.url, headers: req.headers, body });
      reply(req.url.includes('/responses') ? 'openai' : 'claude', body, res);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { base: `http://127.0.0.1:${server.address().port}`, seen };
}
// A streamed Claude reply.
function claudeSays(res, text, stop = 'end_turn') {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const ev = (type, data) =>
    res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  ev('message_start', {
    message: {
      id: 'msg_1',
      type: 'message',
      role: 'assistant',
      model: MODELS.anthropic,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 0 },
    },
  });
  ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
  ev('content_block_stop', { index: 0 });
  ev('message_delta', {
    delta: { stop_reason: stop, stop_sequence: null },
    usage: { output_tokens: 5 },
  });
  ev('message_stop', {});
  res.end();
}
const openaiSays = (res, text, extra = {}) =>
  res.writeHead(200, { 'content-type': 'application/json' }).end(
    JSON.stringify({
      id: 'resp_1',
      object: 'response',
      status: 'completed',
      model: MODELS.openai,
      output: [
        {
          type: 'message',
          id: 'm1',
          role: 'assistant',
          status: 'completed',
          content: [{ type: 'output_text', text, annotations: [] }],
        },
      ],
      ...extra,
    }),
  );
const fail = (res, status, type) =>
  res
    .writeHead(status, { 'content-type': 'application/json', 'retry-after-ms': '1' })
    .end(JSON.stringify({ type: 'error', error: { type, message: type } }));
// An error with the service's own wording, as each service sends an empty balance.
const failSaying = (res, status, error) =>
  res
    .writeHead(status, { 'content-type': 'application/json', 'retry-after-ms': '1' })
    .end(JSON.stringify({ type: 'error', error }));
const NO_CLAUDE_CREDIT = {
  type: 'invalid_request_error',
  message:
    'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing ' +
    'to upgrade or purchase credits.',
};
const NO_OPENAI_QUOTA = {
  type: 'insufficient_quota',
  code: 'insufficient_quota',
  message: 'You exceeded your current quota, please check your plan and billing details.',
};
const run = (base, provider, extra = {}) =>
  draft({
    provider,
    auth: { apiKey: 'test-key' },
    rows,
    stage: [360, 240],
    baseURL: provider === 'openai' ? base + '/v1' : base,
    ...extra,
  });

test('Claude: sends Opus with a schema, high effort and fallback, and returns the set', async t => {
  const { base, seen } = await fake(t, (_, __, res) => claudeSays(res, JSON.stringify(SET)));
  assert.deepEqual(await run(base, 'anthropic'), SET);
  const { body, headers } = seen[0];
  assert.equal(body.model, 'claude-opus-5-6');
  assert.equal(body.stream, true);
  assert.equal(body.output_config.effort, 'high');
  assert.equal(body.output_config.format.type, 'json_schema');
  assert.equal(body.fallbacks, 'default');
  assert.match(headers['anthropic-beta'], /server-side-fallback-2026-07-01/);
  assert.ok(headers['x-api-key'] === 'test-key' || headers.authorization === 'Bearer test-key');
  assert.match(body.messages[0].content, /1: ACT 1\. A parlor\.\n2: NORA enters\./);
});

test('ChatGPT: sends a strict schema and returns the set', async t => {
  const { base, seen } = await fake(t, (_, __, res) => openaiSays(res, JSON.stringify(SET)));
  assert.deepEqual(await run(base, 'openai'), SET);
  const { body, headers } = seen[0];
  assert.equal(body.model, MODELS.openai);
  assert.equal(body.text.format.type, 'json_schema');
  assert.equal(body.text.format.strict, true);
  assert.equal(headers.authorization, 'Bearer test-key');
});

test('error codes: bad key, rate limit, overload, bad request, refusal, cut-off, junk', async t => {
  const cases = [
    ['anthropic', res => fail(res, 401, 'authentication_error'), 'bad_key'],
    ['openai', res => fail(res, 401, 'invalid_api_key'), 'bad_key'],
    ['anthropic', res => fail(res, 429, 'rate_limit_error'), 'rate_limited'],
    ['anthropic', res => fail(res, 529, 'overloaded_error'), 'busy'],
    ['anthropic', res => fail(res, 400, 'invalid_request_error'), 'bad_request'],
    ['anthropic', res => failSaying(res, 400, NO_CLAUDE_CREDIT), 'no_credits'],
    ['openai', res => failSaying(res, 429, NO_OPENAI_QUOTA), 'no_credits'],
    ['anthropic', res => claudeSays(res, '', `refusal`), 'refused'],
    ['anthropic', res => claudeSays(res, '{"scenes":[', `max_tokens`), 'too_long'],
    ['anthropic', res => claudeSays(res, 'not json'), 'bad_answer'],
    ['openai', res => openaiSays(res, '{"name":"x"}'), 'bad_answer'],
    [
      'openai',
      res =>
        openaiSays(res, '', {
          status: 'incomplete',
          incomplete_details: { reason: 'max_output_tokens' },
        }),
      'too_long',
    ],
  ];
  for (const [provider, reply, code] of cases) {
    const { base } = await fake(t, (_, __, res) => reply(res));
    await assert.rejects(
      run(base, provider),
      e => e.code === code,
      `${provider} should give ${code}`,
    );
  }
});

test('a schema failure is retried once, then given up', async t => {
  let n = 0;
  const { base } = await fake(t, (_, __, res) =>
    ++n === 1
      ? claudeSays(res, '', 'schema_enforcement_failed')
      : claudeSays(res, JSON.stringify(SET)),
  );
  assert.deepEqual(await run(base, 'anthropic'), SET);
  assert.equal(n, 2);
  const { base: b2 } = await fake(t, (_, __, res) =>
    claudeSays(res, '', 'schema_enforcement_failed'),
  );
  await assert.rejects(run(b2, 'anthropic'), e => e.code === 'bad_answer');
});

test('no key, unknown service and Stop', async t => {
  await assert.rejects(
    draft({ provider: 'anthropic', auth: { apiKey: '' }, rows, stage: [360, 240] }),
    e => e.code === 'no_key',
  );
  await assert.rejects(
    draft({ provider: 'other', auth: { apiKey: 'k' }, rows, stage: [360, 240] }),
    e => e.code === 'bad_request',
  );
  const { base } = await fake(t, () => {}); // never answers
  const ctl = new AbortController();
  setTimeout(() => ctl.abort(), 100);
  await assert.rejects(run(base, 'anthropic', { signal: ctl.signal }), e => e.code === 'canceled');
});

test('a long script is read in parts with its real line numbers, and the scenes are joined', async t => {
  const long = [];
  for (let a = 1; a <= 3; a++) {
    long.push(`ACT ${a}. A room.`);
    for (let i = 0; i < 300; i++) long.push(`Line ${i} of act ${a}, ` + 'x'.repeat(60));
  }
  const { base, seen } = await fake(t, (_, body, res) => {
    const first = +body.messages[0].content.match(/NUMBERED SCRIPT:\n(\d+):/)[1];
    claudeSays(
      res,
      JSON.stringify({ name: 'Long', scenes: [{ ...SET.scenes[0], from: first, to: first }] }),
    );
  });
  const parts = [];
  const out = await draft({
    provider: 'anthropic',
    auth: { apiKey: 'k' },
    rows: long,
    stage: [360, 240],
    baseURL: base,
    progress: (p, n) => parts.push([p, n]),
  });
  assert.equal(seen.length, 3);
  assert.deepEqual(parts, [
    [1, 3],
    [2, 3],
    [3, 3],
  ]);
  assert.deepEqual(
    out.scenes.map(s => s.from),
    [1, 302, 603],
  ); // each part starts at its act heading
  assert.match(seen[1].body.messages[0].content, /NUMBERED SCRIPT:\n302: ACT 2\. A room\./);
});
