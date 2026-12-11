/**
 * Lo studio online: le rotte `/api/hf/*` del server locale, su un Worker.
 *
 * Ognuno entra con la sua chiave di Higgsfield e paga dal suo saldo API. La
 * chiave sta in un cookie HttpOnly (il JavaScript della pagina non la legge)
 * e il Worker la usa solo per parlare con Higgsfield. Gli asset stanno in R2
 * sotto `u/<impronta della chiave>/`: chiavi diverse, gallerie diverse.
 */
import { creaClient as creaClientVero } from '../server/higgsfield/client.js';
import { VISIBILI_DI_PARTENZA } from '../server/higgsfield/visibili.js';

const COOKIE = 'hf';
const ID = /^[a-z0-9]+-[a-f0-9]{6}$/;
const NOME_FILE = /^([a-z0-9]+-[a-f0-9]{6})-\d+\.([a-z0-9]{2,5})$/;
const FINITI = new Set(['pronto', 'fallito']);
const MOTIVO = {
  failed: 'Generazione fallita: Higgsfield non la addebita.',
  nsfw: 'Bloccata dalla moderazione di Higgsfield.',
  canceled: 'Annullata prima di partire.',
};
const TIPO_FILE = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', zip: 'application/zip',
};
const ESTENSIONE = Object.fromEntries(Object.entries(TIPO_FILE).map(([e, t]) => [t, e]));
const PER_TIPO = { image: 'png', video: 'mp4', audio: 'mp3', file: 'bin' };

class Errore extends Error {
  constructor(stato, codice, messaggio) {
    super(messaggio);
    this.statusCode = stato;
    this.code = codice;
  }
}

const risposta = (corpo, stato = 200, intestazioni = {}) =>
  new Response(JSON.stringify(corpo), {
    status: stato,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...intestazioni },
  });

function leggiCookie(request) {
  const riga = request.headers.get('Cookie') ?? '';
  for (const pezzo of riga.split(';')) {
    const [k, ...v] = pezzo.trim().split('=');
    if (k === COOKIE) {
      try {
        return decodeURIComponent(v.join('='));
      } catch {
        return null;
      }
    }
  }
  return null;
}

const cookie = (valore, eta) =>
  `${COOKIE}=${encodeURIComponent(valore)}; Path=/api/; HttpOnly; Secure; SameSite=Strict; Max-Age=${eta}`;

export async function impronta(chiave) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`zack-app:${chiave}`));
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const chiaveValida = (c) => typeof c === 'string' && /^[^\s:]+:[^\s]+$/.test(c) && c.length < 400;

function nuovoId() {
  const b = crypto.getRandomValues(new Uint8Array(3));
  return `${Date.now().toString(36)}-${[...b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

function estensione(url, contentType, tipo) {
  let dalPercorso = null;
  try {
    dalPercorso = /\.([a-z0-9]{2,5})$/i.exec(new URL(url).pathname)?.[1];
  } catch {
    /* url strano: si va per tipo */
  }
  if (dalPercorso) return dalPercorso.toLowerCase();
  return ESTENSIONE[(contentType || '').split(';')[0].trim()] ?? PER_TIPO[tipo] ?? 'bin';
}

/** La galleria di una chiave, in R2. */
function galleria(bucket, utente) {
  const base = `u/${utente}/`;
  const json = (k) => `${base}generati/${k}.json`;

  async function leggi(chiave) {
    const o = await bucket.get(chiave);
    return o ? o.json() : null;
  }
  const scrivi = (chiave, dato) =>
    bucket.put(chiave, JSON.stringify(dato), { httpMetadata: { contentType: 'application/json' } }).then(() => dato);

  const g = {
    file: (nome) => `${base}generati/${nome}`,
    leggiAsset: (id) => (ID.test(id ?? '') ? leggi(json(id)) : null),
    scriviAsset: (asset) => scrivi(json(asset.id), asset),
    async aggiorna(id, patch) {
      const a = await g.leggiAsset(id);
      return a ? g.scriviAsset({ ...a, ...patch, id }) : null;
    },
    async elenco() {
      const chiavi = [];
      let cursor;
      do {
        const l = await bucket.list({ prefix: `${base}generati/`, cursor });
        for (const o of l.objects) if (o.key.endsWith('.json')) chiavi.push(o.key);
        cursor = l.truncated ? l.cursor : undefined;
      } while (cursor);
      const assets = (await Promise.all(chiavi.map(leggi))).filter(Boolean);
      return assets.sort((a, b) => b.creatoIl.localeCompare(a.creatoIl));
    },
    async preferenze() {
      const p = await leggi(`${base}preferenze.json`);
      return Array.isArray(p?.visibili) ? p : { visibili: [...VISIBILI_DI_PARTENZA] };
    },
    salvaPreferenze: (p) => scrivi(`${base}preferenze.json`, p),
    idem: (k) => leggi(`${base}idem/${k}.json`),
    salvaIdem: (k, v) => scrivi(`${base}idem/${k}.json`, v),
  };
  return g;
}

/** Scarica le uscite da Higgsfield in R2: tutto o niente, come sul Mac. */
async function scaricaUscite(bucket, g, asset, uscite, f) {
  const file = [];
  try {
    for (const [n, u] of uscite.entries()) {
      const res = await f(u.url);
      if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
      const tipo = res.headers.get('content-type');
      const nome = `${asset.id}-${n + 1}.${estensione(u.url, tipo, u.tipo)}`;
      const lunghezza = Number(res.headers.get('content-length'));
      // Con la lunghezza nota il file scorre dritto in R2, senza passare dalla memoria.
      const corpo =
        lunghezza > 0 && typeof FixedLengthStream === 'function'
          ? res.body.pipeThrough(new FixedLengthStream(lunghezza))
          : await res.arrayBuffer();
      await bucket.put(g.file(nome), corpo, { httpMetadata: { contentType: tipo || TIPO_FILE[nome.split('.').pop()] } });
      file.push({ nome, tipo: u.tipo });
    }
  } catch (e) {
    await Promise.all(file.map((x) => bucket.delete(g.file(x.nome))));
    return g.aggiorna(asset.id, { stato: 'da-scaricare', uscite, file: [], errore: `Download non riuscito: ${e.message}` });
  }
  return g.aggiorna(asset.id, { stato: 'pronto', uscite, file, errore: null });
}

function nomeFile(nome) {
  const m = NOME_FILE.exec(String(nome ?? ''));
  if (!m) throw new Errore(400, 'nome', 'Nome di file non valido.');
  return { nome: m[0], estensione: m[2] };
}

/**
 * Le rotte. `bucket` è l'R2 dello studio; `catalogo` è il catalogo dei modelli.
 */
export function creaStudio({ bucket, catalogo, creaClient = creaClientVero, fetch: f = (...a) => fetch(...a) }) {
  const schede = new Map(catalogo.modelli.map((m) => [m.id, m]));
  const scheda = (id) => {
    const s = schede.get(id);
    if (!s) throw new Errore(400, 'modello-sconosciuto', `Il modello «${id}» non è nel catalogo.`);
    return s;
  };
  const parametriDi = (corpo) => {
    if (!corpo?.parametri || typeof corpo.parametri !== 'object' || Array.isArray(corpo.parametri)) {
      throw new Errore(400, 'parametri', 'Parametri mancanti.');
    }
    return corpo.parametri;
  };
  const corpoJson = async (request) => {
    try {
      return await request.json();
    } catch {
      return {};
    }
  };

  async function sessione(request) {
    const chiave = leggiCookie(request);
    if (!chiaveValida(chiave)) return null;
    return { chiave, client: creaClient({ credenziali: chiave, fetch: f }), g: galleria(bucket, await impronta(chiave)) };
  }

  async function rotte(request, url, s) {
    const { pathname } = url;
    const metodo = request.method;
    const [, , , rotta, param] = pathname.split('/'); // /api/hf/<rotta>/<param>

    if (rotta === 'catalogo' && metodo === 'GET') {
      return risposta({
        aggiornato: catalogo.aggiornato ?? null,
        modelli: catalogo.modelli,
        visibili: s ? (await s.g.preferenze()).visibili.filter((id) => schede.has(id)) : [],
        chiave: Boolean(s),
        online: true,
      });
    }

    if (rotta === 'chiave' && metodo === 'POST') {
      const { chiave: grezza } = await corpoJson(request);
      const chiave = String(grezza ?? '').trim();
      if (!chiaveValida(chiave)) throw new Errore(400, 'chiave', 'La chiave ha la forma id:segreto (la trovi su console.higgsfield.ai, API keys).');
      // Una stima è gratis: se Higgsfield la rifiuta per autorizzazione, la chiave è sbagliata.
      try {
        await creaClient({ credenziali: chiave, fetch: f }).stima('higgsfield-ai/soul/v2/standard', { prompt: 'prova' });
      } catch (e) {
        if (e.statusCode === 401 || e.statusCode === 403) throw new Errore(401, 'chiave', 'Higgsfield non riconosce questa chiave.');
      }
      return risposta({ ok: true }, 200, { 'Set-Cookie': cookie(chiave, 60 * 60 * 24 * 365) });
    }
    if (rotta === 'chiave' && metodo === 'DELETE') {
      return risposta({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
    }

    if (!s) throw new Errore(401, 'chiave-mancante', 'Entra con la tua chiave di Higgsfield.');
    const { client, g } = s;

    if (rotta === 'preferenze' && metodo === 'PUT') {
      const { visibili } = await corpoJson(request);
      const lista = Array.isArray(visibili) ? [...new Set(visibili)].filter((id) => schede.has(id)) : [];
      return risposta(await g.salvaPreferenze({ visibili: lista }));
    }

    if (rotta === 'stima' && metodo === 'POST') {
      const corpo = await corpoJson(request);
      return risposta(await client.stima(scheda(corpo.modello).id, parametriDi(corpo)));
    }

    if (rotta === 'carica' && metodo === 'POST') {
      const dati = await request.formData();
      const file = dati.get('file');
      if (!file || typeof file === 'string') throw new Errore(400, 'file', 'Nessun file.');
      const url = await client.carica(await file.arrayBuffer(), file.type);
      return risposta({ url, nome: file.name, tipo: file.type });
    }

    if (rotta === 'genera' && metodo === 'POST') {
      const corpo = await corpoJson(request);
      const sc = scheda(corpo.modello);
      const parametri = parametriDi(corpo);
      const chiaveIdem = typeof corpo.chiaveIdem === 'string' && /^[\w-]{8,80}$/.test(corpo.chiaveIdem) ? corpo.chiaveIdem : null;
      if (chiaveIdem) {
        const gia = await g.idem(chiaveIdem);
        if (gia) return risposta(gia);
      }
      const { requestId } = await client.genera(sc.id, parametri, chiaveIdem);
      if (!requestId) throw new Errore(502, 'risposta', 'Higgsfield non ha restituito un id di richiesta.');
      const asset = await g.scriviAsset({
        id: nuovoId(),
        modello: sc.id,
        nomeModello: sc.nome ?? sc.id,
        tipo: sc.tipo,
        prompt: typeof parametri.prompt === 'string' ? parametri.prompt : '',
        parametri,
        prezzoStimato: Number.isFinite(corpo.prezzoStimato) ? corpo.prezzoStimato : null,
        creatoIl: new Date().toISOString(),
        stato: 'in-coda',
        requestId,
        chiaveIdem,
        file: [],
        uscite: [],
        errore: null,
      });
      const r = { id: asset.id, requestId, asset };
      if (chiaveIdem) await g.salvaIdem(chiaveIdem, r);
      return risposta(r);
    }

    if (rotta === 'stato' && metodo === 'GET') {
      const asset = await g.leggiAsset(param);
      if (!asset) throw new Errore(404, 'asset', 'Asset non trovato.');
      if (FINITI.has(asset.stato)) return risposta(asset);
      if (asset.stato === 'da-scaricare') return risposta(await scaricaUscite(bucket, g, asset, asset.uscite, f));
      const st = await client.stato(asset.requestId);
      if (st.stato === 'completed') {
        if (!st.uscite.length) return risposta(await g.aggiorna(asset.id, { stato: 'fallito', errore: 'Completata, ma senza file.' }));
        return risposta(await scaricaUscite(bucket, g, { ...asset, scadeIl: st.scadeIl }, st.uscite, f));
      }
      if (MOTIVO[st.stato]) {
        const errore = st.errore ? `${MOTIVO[st.stato]} (${st.errore})` : MOTIVO[st.stato];
        return risposta(await g.aggiorna(asset.id, { stato: 'fallito', errore }));
      }
      const nuovo = st.stato === 'in_progress' ? 'in-corso' : 'in-coda';
      return risposta(nuovo === asset.stato ? asset : await g.aggiorna(asset.id, { stato: nuovo }));
    }

    if (rotta === 'galleria' && metodo === 'GET') return risposta(await g.elenco());

    if (rotta === 'asset' && metodo === 'DELETE') {
      const asset = await g.leggiAsset(param);
      if (!asset) throw new Errore(404, 'asset', 'Asset non trovato.');
      await Promise.all(asset.file.map((x) => bucket.delete(g.file(x.nome))));
      await bucket.delete(g.file(`${asset.id}.json`));
      return risposta({ ok: true });
    }

    if (rotta === 'riusa' && metodo === 'POST') {
      const { nome, estensione: ext } = nomeFile((await corpoJson(request)).nome);
      const o = await bucket.get(g.file(nome));
      if (!o) throw new Errore(404, 'file', 'File non trovato.');
      return risposta({ url: await client.carica(await o.arrayBuffer(), TIPO_FILE[ext] ?? 'application/octet-stream') });
    }

    if (rotta === 'file' && metodo === 'GET') {
      const { nome, estensione: ext } = nomeFile(decodeURIComponent(param ?? ''));
      const chiave = g.file(nome);
      const testa = await bucket.head(chiave);
      if (!testa) throw new Errore(404, 'file', 'File non trovato.');
      const totale = testa.size;
      const intestazioni = {
        'Content-Type': TIPO_FILE[ext] ?? 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, max-age=31536000, immutable',
      };
      // Safari non suona un video senza le richieste parziali.
      const r = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') ?? '');
      if (r && (r[1] || r[2])) {
        const inizio = r[1] ? Number(r[1]) : Math.max(0, totale - Number(r[2]));
        const fine = r[1] && r[2] ? Math.min(Number(r[2]), totale - 1) : totale - 1;
        if (inizio > fine || inizio >= totale) {
          return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${totale}` } });
        }
        const o = await bucket.get(chiave, { range: { offset: inizio, length: fine - inizio + 1 } });
        return new Response(o.body, {
          status: 206,
          headers: { ...intestazioni, 'Content-Range': `bytes ${inizio}-${fine}/${totale}`, 'Content-Length': String(fine - inizio + 1) },
        });
      }
      const o = await bucket.get(chiave);
      return new Response(o.body, { headers: { ...intestazioni, 'Content-Length': String(totale) } });
    }

    throw new Errore(404, 'rotta', 'Rotta sconosciuta.');
  }

  return async function gestisci(request) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') return risposta({ ok: true, online: true });
    try {
      return await rotte(request, url, await sessione(request));
    } catch (e) {
      const stato = e.statusCode >= 400 && e.statusCode < 600 ? e.statusCode : 500;
      return risposta({ errore: e.code || 'errore', messaggio: e.message || 'Errore.' }, stato);
    }
  };
}
