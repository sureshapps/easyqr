import test from 'node:test';
import assert from 'node:assert/strict';
import { TOTP, Secret } from 'otpauth';
import { seal, unseal, checkCode } from '../server/security.js';

test('authenticator secret is encrypted and bound to the current password', async () => {
  const secret = new Secret({size:20}).base32;
  const sealed = await seal('test password', secret);
  assert.notEqual(await seal('test password', secret), sealed);
  assert.equal(await unseal('test password', sealed), secret);
  await assert.rejects(unseal('another password', sealed));
  const bytes = Buffer.from(sealed, 'base64');
  bytes[45] ^= 1;
  await assert.rejects(unseal('test password', bytes.toString('base64')));
});

test('authenticator rejects malformed tokens and reuse of a time step', () => {
  const otp = new TOTP({secret:new Secret({size:20})});
  const token = otp.generate();
  const step = checkCode(otp.secret.base32, token, null);
  assert.ok(step > 0);
  assert.equal(checkCode(otp.secret.base32, token, String(step)), null);
  assert.equal(checkCode(otp.secret.base32, 'abc', null), null);
});
