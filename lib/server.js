import { createClient } from '@supabase/supabase-js';

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function readJson(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError(400, 'Expected a JSON request.');
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      await reader.cancel();
      throw new RequestError(413, 'This request is too large.');
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const body = JSON.parse(text + decoder.decode());
    if (!body || Array.isArray(body) || typeof body !== 'object') throw new Error();
    return body;
  } catch {
    throw new RequestError(400, 'Expected a JSON object.');
  }
}

export async function authenticate(request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !process.env.GROQ_API_KEY) throw new RequestError(503, 'Connect Supabase and Groq to use live AI features.');
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) throw new RequestError(401, 'Please sign in again.');
  const db = createClient(url, key, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new RequestError(401, 'Please sign in again.');
  return { db, user: data.user };
}

export async function reserveRequest(db) {
  const { data, error } = await db.rpc('consume_ai_request');
  if (error) throw new Error('AI quota unavailable');
  if (!data) throw new RequestError(429, 'You’ve used today’s 20 AI requests. Try tomorrow or log calories manually.');
}

export function unwrap(result) {
  if (result.error) throw new Error('Database request failed');
  return result.data;
}

export async function groq(payload, model) {
  const selectedModel = model || 'qwen/qwen3.8-27b';
  const options = selectedModel === 'qwen/qwen3.8-27b' ? { reasoning_effort: 'none' } : {};
  let response;
  try {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.GROQ_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: selectedModel, ...options, ...payload }),
      signal: AbortSignal.timeout(24000),
    });
  } catch {
    throw new RequestError(504, 'Groq didn’t respond in time. Please try again.');
  }
  if (response.status === 429) throw new RequestError(429, 'Groq’s usage limit was reached. Please try again later.');
  if (!response.ok) {
    console.error('Groq returned HTTP', response.status);
    throw new RequestError(502, 'Groq couldn’t process this request. Please try again.');
  }
  const choice = (await response.json()).choices?.[0];
  if (!choice?.message) throw new RequestError(502, 'Groq returned an empty response. Please try again.');
  return { role: 'assistant', content: choice.message.content, ...(choice.message.tool_calls?.length ? { tool_calls: choice.message.tool_calls } : {}) };
}

export function errorResponse(error) {
  if (error instanceof RequestError) return Response.json({ error: error.message }, { status: error.status });
  console.error('Journal API request failed', error?.name);
  return Response.json({ error: 'The request couldn’t be completed. Please try again.' }, { status: 500 });
}
