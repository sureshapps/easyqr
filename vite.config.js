import { buildWorker } from './scripts/build-worker.js';
import { defineConfig, loadEnv } from 'vite';
import account from './api/account.js';

export default defineConfig(({ command, mode }) => {
  if (command === 'serve') {
    for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), ['DATABASE_', 'RESEND_API_KEY', 'EMAIL_FROM']))) {
      process.env[key] ??= value;
    }
  }
  const attach = server => { server.middlewares.use('/api/account', account); };
  return {
    plugins: [{ name: 'easyqr-pwa', apply: 'build', writeBundle: buildWorker }, { name: 'easyqr-account-api', configureServer: attach, configurePreviewServer: attach }],
  };
});
