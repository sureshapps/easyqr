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
