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

test('estimation checks visible food before allowing corrections and validates text-only portions', async t => {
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
  const image = 'data:image/jpeg;base64,' + jpeg;
  let groqCalls = 0;
  let photoResponse = { foodVisible: true, name: 'Apple and nuts', portion: 'One sliced apple with a handful of nuts', low: 100, high: 170 };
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
      assert.equal(message[1].image_url.url, image);
      assert.equal(message[0].text, 'Identify visible food and estimate the visible serving.');
      modelResponse = photoResponse;
    } else if (message.startsWith('{')) {
      const data = JSON.parse(message);
      assert.deepEqual(data, { inferredFood: 'Two burgers', inferredPortion: 'Two buns with fried filling', correctedName: 'Two vada pav', details: 'With chutney' });
      modelResponse = { name: 'Vada pav', low: 480, high: 660 };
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

  const photo = await post({ image });
  assert.equal(photo.status, 200);
  const initial = await photo.json();
  assert.equal(initial.kcal, 230);
  assert.equal(initial.inferredFood, 'Apple and nuts');
  assert.equal(initial.inferredPortion, 'One sliced apple with a handful of nuts');

  photoResponse = { foodVisible: false, name: 'Car' };
  const beforeRejection = groqCalls;
  const nonFood = await post({ image, name: 'Two vada pav', notes: 'With chutney' });
  assert.equal(nonFood.status, 422);
  assert.match((await nonFood.json()).error, /No food or drink/);
  assert.equal(groqCalls, beforeRejection + 1);

  photoResponse = { name: 'Unconfirmed object', low: 100, high: 200 };
  assert.equal((await post({ image })).status, 422);

  photoResponse = { foodVisible: true, name: 'Two burgers', portion: 'Two buns with fried filling', low: 500, high: 700 };
  const corrected = await post({ image, name: 'Two vada pav', notes: 'With chutney' });
  assert.equal(corrected.status, 200);
  const review = await corrected.json();
  assert.equal(review.inferredFood, 'Two burgers');
  assert.equal(review.name, 'Two vada pav');
  assert.equal(review.kcal, 760);

  photoResponse = { foodVisible: true, name: 'Plate of snacks', portion: 'One plate' };
  const uncertain = await post({ image });
  assert.equal(uncertain.status, 200);
  assert.equal((await uncertain.json()).kcal, null);

  const missing = await post({ notes: 'vada pav' });
  assert.equal(missing.status, 422);
  assert.match((await missing.json()).error, /Add how much/);
  assert.equal((await post({ notes: 'vada pav', validatePortion: true })).status, 422);

  const text = await post({ notes: 'two vada pav' });
  assert.equal(text.status, 200);
  assert.equal((await text.json()).kcal, 760);
  assert.deepEqual(await (await post({ notes: 'two vada pav', validatePortion: true })).json(), { hasPortion: true });
});
