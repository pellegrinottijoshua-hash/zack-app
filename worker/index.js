/**
 * Il Worker di zack-app.com: `/api/*` è lo studio, il resto sono i file statici.
 */
import catalogo from '../server/higgsfield/catalogo.json' with { type: 'json' };
import { creaStudio } from './studio.js';

let studio;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/health' || pathname.startsWith('/api/hf/')) {
      studio ??= creaStudio({ bucket: env.STUDIO, catalogo });
      return studio(request);
    }
    return env.ASSETS.fetch(request);
  },
};
