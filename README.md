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

1. For a new database, apply [database/schema.sql](database/schema.sql), then apply [database/002_admin.sql](database/002_admin.sql) once. For an existing EasyQR database, apply only the new migration. Use a database account authorized to create or alter tables. The runtime account only needs read and write access to the three EasyQR tables.
2. Set `DB_HOST`, `DB_PORT` (defaults to 3306), `DB_NAME`, `DB_USER`, and `DB_PASSWORD` in the Vercel project's server-side environment variables. Use a DNS name that matches the database TLS certificate or, when connecting to an IP address, set `DB_TLS_HOST` to the certificate's DNS name. If the server uses a private CA, set `DB_CA_CERT` to its PEM certificate.
3. Confirm that the database accepts TCP connections from the Vercel runtime and redeploy. The Vite build command is `npm run build`, and its output directory is `dist`.

For local development, copy `.env.example` to `.env.local`, fill in the variables, then run `npm run dev`. The development server uses the same account handler. Loopback database connections can run without TLS for local testing.

Authentication uses hashed passwords and server-side sessions that expire after seven days. To reclaim storage periodically, delete rows in `easyqr_sessions` and `easyqr_auth_limits` where `expires_at <= UTC_TIMESTAMP()`.

If the account form says accounts are temporarily unavailable, open **Vercel → Logs**, filter for `/api/account`, and look for `Account database operation failed` after submitting the form. The server logs an error code while the form displays a generic message.

| Log code | What to check |
| --- | --- |
| `DATABASE_NOT_CONFIGURED` | Set `DB_HOST`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` for the deployment's environment, then redeploy. |
| `DATABASE_TLS_HOST_REQUIRED` | For an IP in `DB_HOST`, set `DB_TLS_HOST` to the database certificate's DNS name. |
| `DATABASE_INVALID_PORT` | Use the database's numeric TCP port, usually 3306. |
| `ECONNREFUSED` or `ETIMEDOUT` | Ask the database host to confirm the MySQL listener and which Vercel outbound connections it permits. |
| `ER_ACCESS_DENIED_ERROR` or `ER_DBACCESS_DENIED_ERROR` | Check the MySQL credentials and that the database user has permission from the connecting host. |
| `ER_BAD_FIELD_ERROR` or `ER_NO_SUCH_TABLE` | Verify that the deployment points to the EasyQR database and that both SQL files were applied. |

### Create the first administrator

Create an EasyQR account with your own email and password and confirm you can sign in to it. In phpMyAdmin, select the EasyQR database and open the SQL tab. Replace the example email below with the address of the account you just created, then run:

```sql
UPDATE easyqr_users
SET role = 'admin'
WHERE email = 'owner@example.com';
```

Reopen **My profile** to find **Admin dashboard**. The dashboard lists accounts, searches by name or email, and allows administrators to suspend or reactivate regular users or revoke their sessions. Suspending an account also revokes its sessions. Administrator accounts are protected from these dashboard actions.
