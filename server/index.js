import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import cors from '@fastify/cors';
import { ensureDirs } from './lib/paths.js';
import { rotteHiggsfield } from './higgsfield/rotte.js';

// Deliberately NOT `PORT`: `npm run dev` starts two processes, and any ambient
// PORT (a preview harness, a shell export) would collide with Vite.
const PORT = Number(process.env.API_PORT || 5174);

/**
 * Il server locale dello studio.
 *
 * Dal 2026-12-09 fa una cosa sola: tiene la chiave di Higgsfield e parla con
 * l'API al posto del browser. Lo scontorno non passa di qui, gira nel browser.
 */
export function buildServer({ logger = true, hf = {} } = {}) {
  const app = Fastify({ logger, bodyLimit: 64 * 1024 * 1024 });

  app.register(cors, { origin: true });
  // Le reference vanno a Higgsfield: un video di riferimento può essere pesante.
  app.register(multipart, { limits: { fileSize: 200 * 1024 * 1024, files: 1 } });
  app.addHook('onReady', ensureDirs);

  app.get('/api/health', async () => ({ ok: true }));

  app.register(rotteHiggsfield, hf);

  app.setErrorHandler((err, req, reply) => {
    req.log.error(err);
    const code = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    reply.code(code).send({ errore: err.code || 'errore', messaggio: err.message });
  });

  return app;
}

if (process.argv[1] && process.argv[1].endsWith('server/index.js')) {
  const app = buildServer();
  app.listen({ port: PORT, host: '127.0.0.1' }).catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
}
