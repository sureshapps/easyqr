import test from 'node:test';
import assert from 'node:assert/strict';
import { sendVerification, consumeVerification } from '../server/verification.js';

test('signup codes are bound to the email and challenge and consumed once', async t => {
  process.env.RESEND_API_KEY = 'test';
  process.env.EMAIL_FROM = 'test@example.com';
  const email = 'recipient@example.com';
  let code;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const data = JSON.parse(options.body);
    assert.equal(url, 'https://api.resend.com/emails');
    assert.deepEqual(data.to, [email]);
    code = data.text.match(/\b\d{6}\b/)[0];
    return new Response('{}');
  });
  const keys = new Set();
  const db = { async query(sql, [key]) {
    if (sql.startsWith('INSERT')) keys.add(key.toString('hex'));
    else return {rowCount: Number(keys.delete(key.toString('hex')))};
  }};
  const challenge = await sendVerification(db, email);
  assert.equal(await consumeVerification(db, 'other@example.com', challenge, code), false);
  assert.equal(await consumeVerification(db, email, '0'.repeat(48), code), false);
  assert.equal(await consumeVerification(db, email, challenge, code), true);
  assert.equal(await consumeVerification(db, email, challenge, code), false);
});
