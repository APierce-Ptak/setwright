// Reads a script with Claude or ChatGPT. Main process only: the API key never reaches the page.
// The AI only drafts. The page passes every answer through ingest() and clean() before using it.
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { draftPrompt, draftSchema, splitScript } from '../src/engine/prompt.js';

export const PROVIDERS = ['anthropic', 'openai'];
export const MODELS = { anthropic: 'claude-opus-5-6', openai: 'gpt-6.3-astra' };
export const PART_CHARS = 30000; // about 20 pages a request
export const MAX_CHARS = 250000; // about a full-length play

// Error codes the page turns into plain messages.
// no_key, bad_key, no_credits, rate_limited, busy, network, refused, too_long, bad_request,
// bad_answer, canceled, failed
export class AIError extends Error {
  constructor(code, detail = '') {
    super(detail || code);
    this.code = code;
  }
}

// Map an SDK error to one of our codes. Both SDKs use the same class names.
// An empty balance: Anthropic says so in a request error, OpenAI with insufficient_quota.
const NO_CREDIT = /credit balance is too low|insufficient_quota/i;

function toAIError(e, SDK, signal) {
  if (signal?.aborted || e instanceof SDK.APIUserAbortError) return new AIError('canceled');
  if (e instanceof AIError) return e;
  if (e instanceof SDK.AuthenticationError || e instanceof SDK.PermissionDeniedError)
    return new AIError('bad_key');
  if (e instanceof SDK.APIError && (NO_CREDIT.test(e.message) || e.code === 'insufficient_quota'))
    return new AIError('no_credits');
  if (e instanceof SDK.RateLimitError) return new AIError('rate_limited');
  if (e instanceof SDK.APIConnectionError) return new AIError('network'); // includes timeouts
  // 5xx, including Claude's 529 overloaded
  if (e instanceof SDK.InternalServerError) return new AIError('busy');
  if (e instanceof SDK.BadRequestError) return new AIError('bad_request', e.message);
  if (e instanceof SDK.APIError) return new AIError('failed', e.message);
  return new AIError('failed', String(e?.message || e));
}

const parseAnswer = text => {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AIError('bad_answer');
  }
  if (!parsed || typeof parsed !== 'object') throw new AIError('bad_answer');
  return parsed;
};

async function claude({ auth, prompt, schema, signal, baseURL }) {
  // The SDK retries rate limits, overloads and dropped connections itself.
  // A key, or the person's sign-in kept as a profile (claude-signin.mjs).
  const credential = auth.apiKey ? { apiKey: auth.apiKey } : { profile: auth.profile };
  const client = new Anthropic({ ...credential, baseURL, maxRetries: 3 });
  for (let attempt = 0; attempt < 2; attempt++) {
    let msg;
    try {
      // Streaming keeps a long answer from hitting a request timeout.
      // Server-side fallback: if Opus declines for a safety reason, Anthropic retries on a suitable
      // model in the same call.
      const stream = client.beta.messages.stream(
        {
          model: MODELS.anthropic,
          max_tokens: 64000,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          output_config: { effort: 'high', format: { type: 'json_schema', schema } },
          messages: [{ role: 'user', content: prompt }],
        },
        { signal },
      );
      msg = await stream.finalMessage();
    } catch (e) {
      throw toAIError(e, Anthropic, signal);
    }
    if (msg.stop_reason === 'schema_enforcement_failed') continue; // discard and ask once more
    if (msg.stop_reason === 'refusal') throw new AIError('refused');
    if (msg.stop_reason === 'max_tokens') throw new AIError('too_long');
    return parseAnswer(
      msg.content
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join(''),
    );
  }
  throw new AIError('bad_answer');
}

async function chatgpt({ auth, prompt, schema, name, signal, baseURL }) {
  if (!auth.apiKey) throw new AIError('no_key');
  const client = new OpenAI({ apiKey: auth.apiKey, baseURL, maxRetries: 3 });
  let response;
  try {
    response = await client.responses.create(
      {
        model: MODELS.openai,
        input: prompt,
        text: { format: { type: 'json_schema', name, schema, strict: true } },
      },
      { signal },
    );
  } catch (e) {
    throw toAIError(e, OpenAI, signal);
  }
  if (response.status === 'incomplete')
    throw new AIError(
      response.incomplete_details?.reason === 'content_filter' ? 'refused' : 'too_long',
    );
  if (response.output?.some(o => o.content?.some?.(c => c.type === 'refusal')))
    throw new AIError('refused');
  return parseAnswer(response.output_text);
}

// One schema-constrained request. Used by draft() and by the period test (desktop/period-test.mjs).
// auth is how to reach the service: { apiKey }, or for Claude { profile }, a sign-in.
export function askJSON({ provider, auth, prompt, schema, name = 'answer', signal, baseURL }) {
  if (!PROVIDERS.includes(provider)) throw new AIError('bad_request', 'Unknown AI service.');
  return (provider === 'anthropic' ? claude : chatgpt)({
    auth,
    prompt,
    schema,
    name,
    signal,
    baseURL,
  });
}

// Read a whole script, in parts if it is long. Line numbers stay those of the whole script,
// so the page can link every piece to its line. progress(part, parts) is called before each part.
export async function draft({ provider, auth, rows, stage, signal, progress, baseURL }) {
  if (!PROVIDERS.includes(provider)) throw new AIError('bad_request', 'Unknown AI service.');
  if (!auth?.apiKey && !(provider === 'anthropic' && auth?.profile)) throw new AIError('no_key');
  const parts = splitScript(rows, PART_CHARS),
    whole = { name: '', scenes: [] },
    schema = draftSchema();
  for (const [i, part] of parts.entries()) {
    if (signal?.aborted) throw new AIError('canceled');
    progress?.(i + 1, parts.length);
    const answer = await askJSON({
      provider,
      auth,
      prompt: draftPrompt(part.rows, stage, part.start),
      schema,
      name: 'set_draft',
      signal,
      baseURL,
    });
    if (!Array.isArray(answer.scenes)) throw new AIError('bad_answer');
    if (!whole.name && typeof answer.name === 'string') whole.name = answer.name;
    whole.scenes.push(...answer.scenes);
  }
  return whole;
}
