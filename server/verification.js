import { createHash, randomBytes, randomInt } from 'node:crypto';

function verificationKey(email, challenge, code) {
  return createHash('sha256').update(JSON.stringify(['verify_signup', email, challenge, code])).digest();
}

export async function sendVerification(db, email) {
  const { RESEND_API_KEY, EMAIL_FROM = 'EasyQR <verify@easyqr.my>' } = process.env;
  if (!RESEND_API_KEY || !EMAIL_FROM) {
    console.error('Missing RESEND_API_KEY or EMAIL_FROM');
    return false;
  }
  const code = String(randomInt(1000000)).padStart(6, '0');
  const challenge = randomBytes(24).toString('hex');
  const key = verificationKey(email, challenge, code);
  // Reuse the existing expiring key store. Never store the code or password here.
  await db.query(`INSERT INTO easyqr.auth_limits (rate_key, attempts, expires_at)
    VALUES ($1, 0, CURRENT_TIMESTAMP + INTERVAL '10 minutes')`, [key]);
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        from: EMAIL_FROM, to: [email], subject: 'Verify your EasyQR',
        text: `Your EasyQR verification code is ${code}.\n\nEnter it in EasyQR within 10 minutes to create your account. Never share this code.\n\nIf you didn’t request an account, ignore this email.\n\nThank You.\nSURESH NETWORK\neasyqr.my`,
        html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#191919">
          <p>Your <strong style="color:#010066">EasyQR</strong> verification code is <strong style="color:#cc0001;font-size:20px">${code}</strong>.</p>
          <p>Enter it in EasyQR within 10 minutes to create your account. Never share this code.</p>
          <p>If you didn’t request an account, ignore this email.</p>
          <p>Thank You.<br>
          <strong style="color:#cc0001">SURESH NETWORK</strong><br>
          <a href="https://easyqr.my" style="color:#010066">easyqr.my</a></p>
        </div>`,
      }),
    });
    if (response.ok) return challenge;
    console.error('Verification email rejected', response.status);
  } catch (error) {
    console.error('Verification email failed', error.name);
  }
  await db.query('DELETE FROM easyqr.auth_limits WHERE rate_key=$1', [key]);
  return false;
}

export async function consumeVerification(db, email, challenge, code) {
  if (typeof challenge !== 'string' || !/^[a-f0-9]{48}$/.test(challenge)
    || typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  const result = await db.query(`DELETE FROM easyqr.auth_limits
    WHERE rate_key=$1 AND expires_at > CURRENT_TIMESTAMP`, [verificationKey(email, challenge, code)]);
  return result.rowCount === 1;
}
