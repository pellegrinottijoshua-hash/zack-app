/**
 * Le rotte `/api/hf/*`: il browser chiede, il server parla con Higgsfield.
 *
 * Tutto ciò che costa (stima esclusa, che è gratis) parte solo da `genera`, e
 * solo per un modello del catalogo.
 */
import { createReadStream } from 'node:fs';
import { readFileSync } from 'node:fs';
import { readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { creaClient as creaClientVero } from './client.js';
import { registraRichiesta, leggiAsset, aggiornaAsset, scaricaUscite, elencaGalleria, idValido } from './galleria.js';
import { leggiPreferenze, salvaPreferenze } from './preferenze.js';
import { GENERATI, PREFERENZE } from '../lib/paths.js';

const TIPO_FILE = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  zip: 'application/zip',
};
const FINITI = new Set(['pronto', 'fallito']);
const MOTIVO = {
  failed: 'Generazione fallita: Higgsfield non la addebita.',
  nsfw: 'Bloccata dalla moderazione di Higgsfield.',
  canceled: 'Annullata prima di partire.',
};

function errore(statusCode, code, message) {
  return Object.assign(new Error(message), { statusCode, code });
}

let catalogoDiServizio = null;
function catalogoDaDisco() {
  catalogoDiServizio ??= JSON.parse(readFileSync(new URL('./catalogo.json', import.meta.url), 'utf8'));
  return catalogoDiServizio;
}

export async function rotteHiggsfield(
  app,
  {
    credenziali = process.env.HF_CREDENTIALS,
    creaClient = creaClientVero,
    catalogo = catalogoDaDisco(),
    generati = GENERATI,
    preferenze = PREFERENZE,
    fetch: f = globalThis.fetch,
  } = {},
) {
  const schede = new Map(catalogo.modelli.map((m) => [m.id, m]));
  const client = () => creaClient({ credenziali, fetch: f });
  const scheda = (id) => {
    const s = schede.get(id);
    if (!s) throw errore(400, 'modello-sconosciuto', `Il modello «${id}» non è nel catalogo.`);
    return s;
  };
  const parametriDi = (body) => {
    if (!body?.parametri || typeof body.parametri !== 'object' || Array.isArray(body.parametri)) {
      throw errore(400, 'parametri', 'Parametri mancanti.');
    }
    return body.parametri;
  };

  app.get('/api/hf/catalogo', async () => ({
    aggiornato: catalogo.aggiornato ?? null,
    modelli: catalogo.modelli,
    visibili: (await leggiPreferenze(preferenze)).visibili.filter((id) => schede.has(id)),
    chiave: Boolean(credenziali && credenziali.includes(':')),
  }));

  app.put('/api/hf/preferenze', async (req) => {
    const visibili = Array.isArray(req.body?.visibili) ? req.body.visibili : [];
    return salvaPreferenze(preferenze, { visibili: [...new Set(visibili)].filter((id) => schede.has(id)) });
  });

  app.post('/api/hf/stima', async (req) => {
    const { id } = scheda(req.body?.modello);
    return client().stima(id, parametriDi(req.body));
  });

  app.post('/api/hf/carica', async (req) => {
    const parte = await req.file();
    if (!parte) throw errore(400, 'file', 'Nessun file.');
    const url = await client().carica(await parte.toBuffer(), parte.mimetype);
    return { url, nome: parte.filename, tipo: parte.mimetype };
  });

  // Un clic doppio (o un nuovo tentativo dopo un timeout) con la stessa
  // chiave non apre una seconda richiesta: Higgsfield la riconosce dalla
  // Idempotency-Key, e qui non si registra un secondo asset.
  const giaInviate = new Map();
  app.post('/api/hf/genera', async (req) => {
    const s = scheda(req.body?.modello);
    const parametri = parametriDi(req.body);
    const chiaveIdem = typeof req.body.chiaveIdem === 'string' ? req.body.chiaveIdem : null;
    if (chiaveIdem && giaInviate.has(chiaveIdem)) return giaInviate.get(chiaveIdem);

    const { requestId } = await client().genera(s.id, parametri, chiaveIdem);
    if (!requestId) throw errore(502, 'risposta', 'Higgsfield non ha restituito un id di richiesta.');
    const asset = await registraRichiesta(generati, {
      modello: s.id,
      nomeModello: s.nome,
      tipo: s.tipo,
      parametri,
      prezzoStimato: Number.isFinite(req.body.prezzoStimato) ? req.body.prezzoStimato : null,
      requestId,
      chiaveIdem,
    });
    const risposta = { id: asset.id, requestId, asset };
    if (chiaveIdem) giaInviate.set(chiaveIdem, risposta);
    return risposta;
  });

  // Due sondaggi insieme sullo stesso asset non scaricano due volte.
  const inVolo = new Map();
  async function avanza(asset) {
    if (asset.stato === 'da-scaricare') return scaricaUscite(generati, asset, asset.uscite, f);
    const s = await client().stato(asset.requestId);
    if (s.stato === 'completed') {
      if (!s.uscite.length) return aggiornaAsset(generati, asset.id, { stato: 'fallito', errore: 'Completata, ma senza file.' });
      return scaricaUscite(generati, { ...asset, scadeIl: s.scadeIl }, s.uscite, f);
    }
    if (MOTIVO[s.stato]) {
      return aggiornaAsset(generati, asset.id, { stato: 'fallito', errore: s.errore ? `${MOTIVO[s.stato]} (${s.errore})` : MOTIVO[s.stato] });
    }
    const nuovo = s.stato === 'in_progress' ? 'in-corso' : 'in-coda';
    return nuovo === asset.stato ? asset : aggiornaAsset(generati, asset.id, { stato: nuovo });
  }

  app.get('/api/hf/stato/:id', async (req) => {
    const asset = await leggiAsset(generati, req.params.id);
    if (!asset) throw errore(404, 'asset', 'Asset non trovato.');
    if (FINITI.has(asset.stato)) return asset;
    if (!inVolo.has(asset.id)) inVolo.set(asset.id, avanza(asset).finally(() => inVolo.delete(asset.id)));
    return inVolo.get(asset.id);
  });

  app.get('/api/hf/galleria', async () => elencaGalleria(generati));

  app.delete('/api/hf/asset/:id', async (req) => {
    const asset = await leggiAsset(generati, req.params.id);
    if (!asset) throw errore(404, 'asset', 'Asset non trovato.');
    await Promise.all(asset.file.map((x) => rm(path.join(generati, x.nome), { force: true })));
    await rm(path.join(generati, `${asset.id}.json`), { force: true });
    return { ok: true };
  });

  /** Il nome di un file della galleria, controllato: niente percorsi, solo `<id>-<n>.<ext>`. */
  function fileDellaGalleria(nome) {
    const m = /^([a-z0-9]+-[a-f0-9]{6})-\d+\.([a-z0-9]{2,5})$/.exec(String(nome ?? ''));
    if (!m || !idValido(m[1])) throw errore(400, 'nome', 'Nome di file non valido.');
    return { pieno: path.join(generati, m[0]), estensione: m[2] };
  }

  // Un asset della galleria rientra in Crea (primo fotogramma, reference):
  // Higgsfield vuole un indirizzo suo, quindi il file si ricarica.
  app.post('/api/hf/riusa', async (req) => {
    const { pieno, estensione } = fileDellaGalleria(req.body?.nome);
    let dati;
    try {
      dati = await readFile(pieno);
    } catch {
      throw errore(404, 'file', 'File non trovato.');
    }
    return { url: await client().carica(dati, TIPO_FILE[estensione] ?? 'application/octet-stream') };
  });

  /** I file della galleria, con le richieste parziali: Safari non suona un video senza. */
  app.get('/api/hf/file/:nome', async (req, reply) => {
    const { pieno, estensione } = fileDellaGalleria(req.params.nome);
    let info;
    try {
      info = await stat(pieno);
    } catch {
      throw errore(404, 'file', 'File non trovato.');
    }
    reply.header('Accept-Ranges', 'bytes').type(TIPO_FILE[estensione] ?? 'application/octet-stream');
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (r && (r[1] || r[2])) {
      const inizio = r[1] ? Number(r[1]) : Math.max(0, info.size - Number(r[2]));
      const fine = r[1] && r[2] ? Math.min(Number(r[2]), info.size - 1) : info.size - 1;
      if (inizio > fine || inizio >= info.size) {
        return reply.code(416).header('Content-Range', `bytes */${info.size}`).send();
      }
      reply.code(206).header('Content-Range', `bytes ${inizio}-${fine}/${info.size}`).header('Content-Length', fine - inizio + 1);
      return reply.send(createReadStream(pieno, { start: inizio, end: fine }));
    }
    reply.header('Content-Length', info.size);
    return reply.send(createReadStream(pieno));
  });
}
