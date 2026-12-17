import { preview } from 'vite';

// Use the same production bundle for every browser check.
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
try {
  process.env.TYPEWRITER_URL = server.resolvedUrls.local[0];
  for (const group of ['welcome-creator', 'direct-input', 'text-gestures', 'photo-resize']) {
    await import('./qa-typewriter-' + group + '.mjs');
  }
} finally {
  await server.close();
}
