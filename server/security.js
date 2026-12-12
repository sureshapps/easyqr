import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { Secret, TOTP } from 'otpauth';

const derive = promisify(scrypt);

// A separate random salt keeps the OTP key independent of the saved password verifier.
export async function seal(password, secret) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', await derive(password, salt, 32), iv);
  const encrypted = Buffer.concat([cipher.update(secret), cipher.final()]);
  return Buffer.concat([salt, iv, cipher.getAuthTag(), encrypted]).toString('base64');
}

export async function unseal(password, value) {
  const raw = Buffer.from(value, 'base64');
  const key = await derive(password, raw.subarray(0, 16), 32);
  const cipher = createDecipheriv('aes-256-gcm', key, raw.subarray(16, 28));
  cipher.setAuthTag(raw.subarray(28, 44));
  return Buffer.concat([cipher.update(raw.subarray(44)), cipher.final()]).toString();
}

export function checkCode(secret, token, previous) {
  if (typeof token !== 'string' || !/^\d{6}$/.test(token)) return null;
  const timestamp = Date.now();
  const otp = new TOTP({ secret: Secret.fromBase32(secret) });
  const delta = otp.validate({ token, timestamp, window: 1 });
  const step = Math.floor(timestamp / 30000) + delta;
  return delta !== null && step > Number(previous) ? step : null;
}
