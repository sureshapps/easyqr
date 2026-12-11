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

## Accounts and profiles on Vercel

The generator is available to guests. Accounts use the same-origin Vercel function at `/api/account`. Users can edit their display name and bio in **My profile**. Profiles are private.

1. Apply [database/schema.sql](database/schema.sql) to the MySQL or MariaDB database as a user allowed to create tables. The runtime account only needs read and write access to the three EasyQR tables.
2. Set `DB_HOST`, `DB_PORT` (defaults to 3306), `DB_NAME`, `DB_USER`, and `DB_PASSWORD` in the Vercel project's server-side environment variables. Use a DNS name that matches the database TLS certificate or, when connecting to an IP address, set `DB_TLS_HOST` to the certificate's DNS name. If the server uses a private CA, set `DB_CA_CERT` to its PEM certificate.
3. Confirm that the database accepts TCP connections from the Vercel runtime and redeploy. The Vite build command is `npm run build`, and its output directory is `dist`.

For local development, copy `.env.example` to `.env.local`, fill in the variables, then run `npm run dev`. The development server uses the same account handler. Loopback database connections can run without TLS for local testing.

Authentication uses hashed passwords and server-side sessions that expire after seven days. To reclaim storage periodically, delete rows in `easyqr_sessions` and `easyqr_auth_limits` where `expires_at <= UTC_TIMESTAMP()`.
