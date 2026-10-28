import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

// Serve CSS and JavaScript static assets directly with proper MIME types
app.use('/css', express.static(path.resolve(__dirname, 'css'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.css')) {
      res.setHeader('Content-Type', 'text/css');
    } else if (filePath.endsWith('.js')) {
      res.setHeader('Content-Type', 'application/javascript');
    }
  }
}));

app.get('/sw.js', (_req, res) => {
  res.sendFile(path.resolve(__dirname, 'sw.js'), {
    headers: { 'Content-Type': 'application/javascript', 'Service-Worker-Allowed': '/' }
  });
});

app.get('/campusflow-widget.js', (_req, res) => {
  res.sendFile(path.resolve(__dirname, 'campusflow-widget.js'), {
    headers: { 'Content-Type': 'application/javascript' }
  });
});

app.get('/manifest.json', (_req, res) => {
  res.sendFile(path.resolve(__dirname, 'manifest.json'), {
    headers: { 'Content-Type': 'application/manifest+json' }
  });
});

// Body parser for JSON API requests (do not parse /pb so proxy streams raw data)
app.use((req, res, next) => {
  if (req.path.startsWith('/pb')) {
    return next();
  }
  express.json()(req, res, next);
});

// 1. PocketBase Reverse Proxy (/pb/* -> http://178.104.38.67:8090/*)
app.use('/pb', (req, res) => {
  const options: http.RequestOptions = {
    hostname: '178.104.38.67',
    port: 8090,
    path: req.url,
    method: req.method,
    headers: {
      ...req.headers,
      host: '178.104.38.67:8090',
    },
  };

  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
    proxyRes.pipe(res);
  });

  proxyReq.on('error', (err) => {
    console.warn('[Proxy] PocketBase upstream error:', err.message);
    if (!res.headersSent) {
      res.status(502).json({ error: 'PocketBase backend gateway error', message: err.message });
    }
  });

  req.pipe(proxyReq);
});

// 2. Chat API endpoint (/api/chat)
app.post('/api/chat', async (req, res) => {
  try {
    const chatModule = await import('./api/chat.js');
    const handler = chatModule.default || chatModule;
    await handler(req, res);
  } catch (err: any) {
    console.error('[API] /api/chat error:', err);
    res.status(500).json({ error: 'Internal server error in chat API', details: err?.message });
  }
});

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'CampusFlow', timestamp: new Date().toISOString() });
});

// 3. Clean URLs routing: /services -> /services.html
app.get('/:page', (req, res, next) => {
  const page = req.params.page;
  if (!page.includes('.') && !page.startsWith('api') && !page.startsWith('pb')) {
    const htmlFile = path.resolve(__dirname, `${page}.html`);
    if (fs.existsSync(htmlFile)) {
      return res.sendFile(htmlFile);
    }
  }
  next();
});

// 4. Vite middleware in dev / Static files in production
async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(__dirname));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[CampusFlow] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[CampusFlow] Failed to start server:', err);
  process.exit(1);
});
