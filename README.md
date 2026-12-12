# EasyQR

EasyQR is a free, browser-based QR code generator for **easyqr.my**. All QR types, color customization, and PNG and SVG downloads are available without an account. Codes store their content directly and have no scan limits.

## Development

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Run `npm run build` to create the static production site in `dist/`. Serve that directory on your web host and connect your domain there. Use `npm run preview` to check the production build locally.

File, media, menu, payment, and form QR codes use existing shareable links. EasyQR does not host files, process payments, or track scans.

The QR designer controls image dimensions, margins, dot and corner styles, colors, gradients, logo placement, and QR encoding. Logos are processed locally. Download the result as PNG, SVG, JPEG, or WebP, or export the design settings as JSON. Test customized codes before printing.

## Accounts and profiles with Supabase

Sign in to use the generator. Account data lives in the private `easyqr` schema in Supabase Postgres. EasyQR retains its own sign-in, password hashes, sessions, and profiles.

1. In your Supabase project's **SQL Editor**, run [database/schema.sql](database/schema.sql), then [database/003_profile.sql](database/003_profile.sql).
2. In Supabase **Connect**, copy the **Transaction pooler** Postgres URI (port 6543). Replace its password placeholder with your database password, URL-encoded if it contains reserved characters.
3. In Vercel, save the URI as a sensitive, server-side **Production** variable named `DATABASE_URL`, then redeploy. Use `DATABASE_CA_CERT` only if your database endpoint requires a custom CA. The previous MySQL `DB_*` variables can be removed from this project after the cutover.

No MySQL records are transferred by this setup. Existing MySQL accounts and sessions stay in that database. To use a fresh Supabase database, create a new account and set up the first administrator as described below.

For local development, copy `.env.example` to `.env.local`, set the URI, then run `npm run dev`. Local loopback Postgres uses a plain connection. Hosted database connections use verified TLS.

If the account form reports an error, check **Vercel → Logs** for `/api/account`. `DATABASE_NOT_CONFIGURED` means the deployment has no `DATABASE_URL`, `DATABASE_INVALID_URL` means it needs a valid Postgres URI, and `42P01` indicates a missing table. For periodic cleanup, delete expired rows from `easyqr.sessions` and `easyqr.auth_limits` where `expires_at <= CURRENT_TIMESTAMP`.

### Create the first administrator

Create your EasyQR account and confirm you can sign in. In Supabase **SQL Editor**, replace the example email with your account's email and run:

```sql
UPDATE easyqr.users
SET role = 'admin'
WHERE email = 'owner@example.com';
```

Refresh EasyQR. Administrators land on the admin dashboard. Use **Overview** to return to it.

### QR workspace

For an existing Supabase database, run [database/002_qr_library.sql](database/002_qr_library.sql) to add the saved QR library. The full schema already includes this table for new databases.

Users sign in before creating a QR code. Generation and downloads still run in the browser. Choosing **Save to library** stores the name and encoded content, and opening a saved code applies the current design. The dashboard charts saved records, and archiving keeps a record available for recovery. Administrators can restrict and restore access to saved records across accounts, with no access to encoded contents through the admin panel. Restricting a record affects EasyQR access to it. A static code already downloaded or printed remains scannable.

### Profile and admin upgrade

Existing installations with the QR library should run [003_profile.sql](database/003_profile.sql) once in Supabase SQL Editor before deploying. The migration adds optional user fields, an encrypted authenticator secret, a replay counter, and an administrator audit table. It preserves existing accounts and QR records.

The sign-in email remains read-only. To enable two-factor authentication, open **My profile**, scan the setup code with an authenticator app, and confirm with your current password and a fresh code. Store the setup key safely. Changing a password or two-factor setting signs out other sessions. If you lose the app, restore the saved key in an authenticator app.

Admin metrics show current totals. The activity chart compares QR saves across the selected period and the preceding period. The CSV includes registrations and saves. Static QR scans are not tracked. The audit page shows the last 100 user moderation and QR restriction actions since this upgrade.

### New account email verification

Verify your sending domain in Resend. In Vercel, set the server-side environment variables `RESEND_API_KEY` (a sending key) and `EMAIL_FROM` (for example `EasyQR <verify@easyqr.my>`), then redeploy. For local development use .env.local. Never prefix these variables with VITE_. Without email delivery, new signups are blocked. Existing sign-in and authenticator settings are unchanged.

Signup sends a six-digit code. A new user and session are created only after verification. Codes expire after 10 minutes. Resending starts a new challenge in the dialog. The existing easyqr.auth_limits table holds expiring hashes and limits requests to three emails per address per 15 minutes.
