import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { POST } from '../app/api/estimate/route.js';
import { demoHasPortion } from '../lib/journal.mjs';

test('demo accepts familiar portions in natural language', () => {
  for (const text of ['two vada pav', 'a small bowl of dal', 'half a katori of chutney', '150g dal', 'एक कटोरी दाल', '¼ plate of rice', 'vada pav × 2']) {
    assert.ok(demoHasPortion(text), text);
  }
  for (const text of ['', '  ', 'vada pav', 'chicken 65', 'large bowl', '150']) {
    assert.equal(demoHasPortion(text), false, text);
  }
});

test('estimation accepts a photo alone and validates a portion for text-only entries', async t => {
  for (const [key, value] of Object.entries({
    NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable',
    GROQ_API_KEY: 'test-groq',
  })) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }

  const jpeg = await readFile(new URL('../public/apple.jpg', import.meta.url), 'base64');
  let groqCalls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { hostname, pathname } = new URL(url);
    if (pathname === '/auth/v1/user') return Response.json({ id: 'test-user' });
    if (pathname === '/rest/v1/rpc/consume_ai_request') return Response.json(true);
    assert.equal(hostname, 'api.groq.com');
    groqCalls++;
    const payload = JSON.parse(options.body);
    const message = payload.messages.at(-1).content;
    let modelResponse;
    if (Array.isArray(message)) {
      assert.equal(message[1].image_url.url, 'data:image/jpeg;base64,' + jpeg);
      assert.match(message[0].text, /No description supplied/);
      modelResponse = { name: 'Apple and nuts', low: 100, high: 170 };
    } else if (message.includes('two vada pav')) {
      modelResponse = payload.max_completion_tokens === 100 ? { hasPortion: true } : { hasPortion: true, name: 'Vada pav', low: 480, high: 660 };
    } else {
      modelResponse = { hasPortion: false };
    }
    return Response.json({ choices: [{ message: { content: JSON.stringify(modelResponse) } }] });
  });
  const post = body => POST(new Request('https://nourish.test/api/estimate', {
    method: 'POST', headers: { Authorization: 'Bearer test' }, body: JSON.stringify(body),
  }));

  assert.equal((await post({ notes: '  ' })).status, 400);
  assert.equal(groqCalls, 0);

  const photo = await post({ image: 'data:image/jpeg;base64,' + jpeg });
  assert.equal(photo.status, 200);
  assert.equal((await photo.json()).kcal, 230);

  const missing = await post({ notes: 'vada pav' });
  assert.equal(missing.status, 422);
  assert.match((await missing.json()).error, /Add how much/);
  assert.equal((await post({ notes: 'vada pav', validatePortion: true })).status, 422);

  const text = await post({ notes: 'two vada pav' });
  assert.equal(text.status, 200);
  assert.equal((await text.json()).kcal, 760);
  assert.deepEqual(await (await post({ notes: 'two vada pav', validatePortion: true })).json(), { hasPortion: true });
});
