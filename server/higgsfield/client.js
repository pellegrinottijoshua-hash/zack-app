/**
 * Il client dell'API di Higgsfield: stima, genera, stato, caricamento.
 *
 * La chiave sta solo qui, nel server locale. Il browser non la vede mai, e i
 * messaggi d'errore vengono ripuliti prima di uscire.
 */
export const BASE = 'https://api.higgsfield.ai';

function errore(code, message, statusCode) {
  return Object.assign(new Error(message), { code, statusCode });
}

/** Le uscite di una richiesta completata, in una lista sola `{url, tipo}`. */
export function usciteDa(json = {}) {
  const uscite = [];
  const visti = new Set();
  const tipoDi = (chiave) =>
    /^images?$/.test(chiave) ? 'image' : /^videos?$/.test(chiave) ? 'video' : /^audios?$/.test(chiave) ? 'audio' : 'file';
  for (const [chiave, valore] of Object.entries(json)) {
    const voci = Array.isArray(valore) ? valore : [valore];
    for (const v of voci) {
      if (!v || typeof v !== 'object' || typeof v.url !== 'string' || visti.has(v.url)) continue;
      visti.add(v.url);
      uscite.push({ url: v.url, tipo: tipoDi(chiave) });
    }
  }
  return uscite;
}

export function creaClient({ credenziali, fetch: f = globalThis.fetch, base = BASE } = {}) {
  if (!credenziali || !credenziali.includes(':')) {
    throw errore('chiave-mancante', 'Manca la chiave di Higgsfield: HF_CREDENTIALS=id:secret in .env.local.', 503);
  }
  const pulisci = (testo) => String(testo).split(credenziali).join('***');

  async function chiama(metodo, percorso, corpo, extra = {}) {
    const res = await f(`${base}/${percorso}`, {
      method: metodo,
      headers: {
        Authorization: `Key ${credenziali}`,
        ...(corpo ? { 'Content-Type': 'application/json' } : {}),
        Accept: 'application/json',
        ...extra,
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const testo = await res.text();
    let json = null;
    try {
      json = testo ? JSON.parse(testo) : {};
    } catch {
      /* una risposta non JSON: resta il testo per l'errore */
    }
    if (!res.ok) {
      const dettaglio = json?.detail ?? json?.message ?? json?.error ?? testo ?? '';
      const msg = typeof dettaglio === 'string' ? dettaglio : JSON.stringify(dettaglio);
      throw errore('http', pulisci(`Higgsfield ${res.status}: ${msg}`.slice(0, 600)), res.status);
    }
    return json ?? {};
  }

  return {
    async stima(modello, parametri) {
      const { usd } = await chiama('POST', `estimate/${modello}`, parametri);
      const n = Number(usd);
      if (!Number.isFinite(n)) throw errore('stima', 'Higgsfield non ha dato un prezzo per questi parametri.', 502);
      return n;
    },

    async genera(modello, parametri, chiaveIdem) {
      const json = await chiama('POST', modello, parametri, chiaveIdem ? { 'Idempotency-Key': chiaveIdem } : {});
      return { requestId: json.request_id, stato: json.status };
    },

    async stato(requestId) {
      const json = await chiama('GET', `requests/${encodeURIComponent(requestId)}/status`);
      const errore = json.error == null ? null : typeof json.error === 'string' ? json.error : JSON.stringify(json.error);
      return { stato: json.status, uscite: usciteDa(json), errore, scadeIl: json.expires_at ?? null };
    },

    /** Carica un file per usarlo come reference: torna l'URL pubblico da mettere in `*_url`. */
    async carica(dati, contentType) {
      const su = await chiama('POST', 'files/generate-upload-url', { content_type: contentType });
      const res = await f(su.upload_url, {
        method: 'PUT',
        headers: su.upload_headers ?? { 'Content-Type': contentType },
        body: dati,
      });
      if (!res.ok) throw errore('http', `Caricamento rifiutato dallo storage (${res.status}).`, 502);
      return su.public_url;
    },
  };
}
