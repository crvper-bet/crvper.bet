import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local Dev API Middleware (mirrors Vercel /api/* endpoints during vite dev)
function liveGameServerPlugin() {
  return {
    name: 'live-game-server-plugin',
    configureServer(server) {
      server.middlewares.use('/api/server-time', (_req, res) => {
        const now = Date.now();
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ serverTime: now, region: 'local-dev' }));
      });

      server.middlewares.use('/api/admin-auth', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        if (req.method === 'GET') {
          const isSet = String(req.headers.cookie || '').includes('crvper_dev_admin=1');
          res.end(JSON.stringify({ authenticated: isSet, mode: 'local-dev' }));
          return;
        }
        if (req.method === 'DELETE') {
          res.setHeader('Set-Cookie', 'crvper_dev_admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
          res.end(JSON.stringify({ authenticated: false }));
          return;
        }
        if (req.method === 'POST') {
          let raw = '';
          req.on('data', (c) => { raw += c; });
          req.on('end', () => {
            try {
              const body = JSON.parse(raw || '{}');
              const expectedU = process.env.ADMIN_USERNAME;
              const expectedP = process.env.ADMIN_PASSWORD;
              if (!expectedU || !expectedP) {
                res.statusCode = 503;
                res.end(JSON.stringify({
                  error: 'Set ADMIN_USERNAME and ADMIN_PASSWORD in your local .env before using local admin login.',
                  code: 'ADMIN_ENV_MISSING'
                }));
                return;
              }
              if (body.username === expectedU && body.password === expectedP) {
                res.setHeader('Set-Cookie', 'crvper_dev_admin=1; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200');
                res.statusCode = 200;
                res.end(JSON.stringify({ authenticated: true, admin: expectedU, mode: 'local-dev' }));
              } else {
                res.statusCode = 401;
                res.end(JSON.stringify({ error: 'Invalid credentials. Please verify your details and try again.' }));
              }
            } catch {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Invalid request body' }));
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end(JSON.stringify({ error: 'Method not allowed' }));
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), liveGameServerPlugin()],
  build: {
    target: 'es2022'
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'es2022'
    }
  },
  server: {
    port: 3000,
    host: true
  }
});
