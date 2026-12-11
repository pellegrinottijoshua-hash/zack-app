import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaStudio, impronta } from '../worker/studio.js';

/** Un R2 finto in memoria, con quello che lo studio usa. */
function r2() {
  const m = new Map();
  const oggetto = (dati) => ({
    size: dati.byteLength,
    body: new Blob([dati]).stream(),
    json: async () => JSON.parse(new TextDecoder().decode(dati)),
    arrayBuffer: async () => dati.buffer.slice(dati.byteOffset, dati.byteOffset + dati.byteLength),
  });
  return {
    m,
    async put(k, v) {
      const dati = typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v instanceof ArrayBuffer ? v : await new Response(v).arrayBuffer());
      m.set(k, dati);
    },
    async get(k, opz) {
      const d = m.get(k);
      if (!d) return null;
      return opz?.range ? oggetto(d.subarray(opz.range.offset, opz.range.offset + opz.range.length)) : oggetto(d);
    },
    async head(k) {
      return m.has(k) ? { size: m.get(k).byteLength } : null;
    },
    async delete(k) {
      m.delete(k);
    },
    async list({ prefix }) {
      return { objects: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })), truncated: false };
    },
  };
}

const catalogo = { modelli: [{ id: 'higgsfield-ai/soul/v2/standard', nome: 'Soul 2', tipo: 'image' }] };
const CHIAVE = 'abc:segreto';

function studio({ statoHf = 'completed' } = {}) {
  const bucket = r2();
  const visti = [];
  const creaClient = ({ credenziali }) => ({
    async stima() {
      if (credenziali !== CHIAVE) throw Object.assign(new Error('no'), { statusCode: 401 });
      return { usd: 0.004, listino: null };
    },
    async genera(m, p, idem) {
      visti.push(['genera', m, idem]);
      return { requestId: 'req-1' };
    },
    async stato() {
      return { stato: statoHf, uscite: [{ url: 'https://cdn.hf/out.png', tipo: 'image' }], errore: null, scadeIl: null };
    },
    async carica(dati, tipo) {
      visti.push(['carica', dati.byteLength, tipo]);
      return 'https://cdn.hf/in.png';
    },
  });
  const f = async () => new Response(new Uint8Array([1, 2, 3, 4, 5]), { headers: { 'content-type': 'image/png' } });
  return { bucket, visti, gestisci: creaStudio({ bucket, catalogo, creaClient, fetch: f }) };
}

const chiedi = (gestisci, percorso, { metodo = 'GET', corpo, cookie = `hf=${encodeURIComponent(CHIAVE)}`, intestazioni = {} } = {}) =>
  gestisci(
    new Request(`https://zack-app.com${percorso}`, {
      method: metodo,
      headers: { ...(cookie ? { Cookie: cookie } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...intestazioni },
      body: corpo ? JSON.stringify(corpo) : undefined,
    }),
  );

test('worker: senza chiave il catalogo lo dice, e il resto risponde 401', async () => {
  const { gestisci } = studio();
  const c = await (await chiedi(gestisci, '/api/hf/catalogo', { cookie: null })).json();
  assert.equal(c.chiave, false);
  assert.equal(c.online, true);
  assert.equal((await chiedi(gestisci, '/api/hf/galleria', { cookie: null })).status, 401);
});

test('worker: entrare con la chiave mette un cookie HttpOnly; una chiave sbagliata no', async () => {
  const { gestisci } = studio();
  const ok = await chiedi(gestisci, '/api/hf/chiave', { metodo: 'POST', corpo: { chiave: CHIAVE }, cookie: null });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /^hf=abc%3Asegreto;.*HttpOnly; Secure; SameSite=Strict/);
  const no = await chiedi(gestisci, '/api/hf/chiave', { metodo: 'POST', corpo: { chiave: 'xx:yy' }, cookie: null });
  assert.equal(no.status, 401);
  assert.equal(no.headers.get('set-cookie'), null);
  assert.equal((await chiedi(gestisci, '/api/hf/chiave', { metodo: 'POST', corpo: { chiave: 'senza-due-punti' } })).status, 400);
});

test('worker: genera, poi lo stato scarica il file in R2 sotto la chiave, e il file si legge anche a pezzi', async () => {
  const { gestisci, bucket } = studio();
  const g = await (await chiedi(gestisci, '/api/hf/genera', { metodo: 'POST', corpo: { modello: 'higgsfield-ai/soul/v2/standard', parametri: { prompt: 'Zack' }, chiaveIdem: 'idem-12345678' } })).json();
  assert.equal(g.asset.stato, 'in-coda');
  const doppio = await (await chiedi(gestisci, '/api/hf/genera', { metodo: 'POST', corpo: { modello: 'higgsfield-ai/soul/v2/standard', parametri: { prompt: 'Zack' }, chiaveIdem: 'idem-12345678' } })).json();
  assert.equal(doppio.id, g.id);

  const a = await (await chiedi(gestisci, `/api/hf/stato/${g.id}`)).json();
  assert.equal(a.stato, 'pronto');
  assert.deepEqual(a.file, [{ nome: `${g.id}-1.png`, tipo: 'image' }]);
  const utente = await impronta(CHIAVE);
  assert.ok(bucket.m.has(`u/${utente}/generati/${g.id}-1.png`));

  const intero = await chiedi(gestisci, `/api/hf/file/${g.id}-1.png`);
  assert.equal(intero.headers.get('content-type'), 'image/png');
  assert.deepEqual([...new Uint8Array(await intero.arrayBuffer())], [1, 2, 3, 4, 5]);
  const pezzo = await chiedi(gestisci, `/api/hf/file/${g.id}-1.png`, { intestazioni: { Range: 'bytes=1-2' } });
  assert.equal(pezzo.status, 206);
  assert.equal(pezzo.headers.get('content-range'), 'bytes 1-2/5');
  assert.deepEqual([...new Uint8Array(await pezzo.arrayBuffer())], [2, 3]);

  const lista = await (await chiedi(gestisci, '/api/hf/galleria')).json();
  assert.equal(lista.length, 1);

  // Un'altra chiave non vede niente.
  const altra = await (await chiedi(gestisci, '/api/hf/galleria', { cookie: 'hf=zzz%3Aaltro' })).json();
  assert.deepEqual(altra, []);
  assert.equal((await chiedi(gestisci, `/api/hf/file/${g.id}-1.png`, { cookie: 'hf=zzz%3Aaltro' })).status, 404);

  const r = await (await chiedi(gestisci, '/api/hf/riusa', { metodo: 'POST', corpo: { nome: `${g.id}-1.png` } })).json();
  assert.equal(r.url, 'https://cdn.hf/in.png');
  assert.equal((await chiedi(gestisci, '/api/hf/riusa', { metodo: 'POST', corpo: { nome: '../x.png' } })).status, 400);

  assert.equal((await chiedi(gestisci, `/api/hf/asset/${g.id}`, { metodo: 'DELETE' })).status, 200);
  assert.equal([...bucket.m.keys()].filter((k) => k.includes('/generati/')).length, 0);
});

test('worker: le preferenze restano per chiave, e un modello fuori catalogo non passa', async () => {
  const { gestisci } = studio();
  const p = await (await chiedi(gestisci, '/api/hf/preferenze', { metodo: 'PUT', corpo: { visibili: ['higgsfield-ai/soul/v2/standard', 'finto'] } })).json();
  assert.deepEqual(p.visibili, ['higgsfield-ai/soul/v2/standard']);
  const c = await (await chiedi(gestisci, '/api/hf/catalogo')).json();
  assert.deepEqual(c.visibili, ['higgsfield-ai/soul/v2/standard']);
  assert.equal((await chiedi(gestisci, '/api/hf/stima', { metodo: 'POST', corpo: { modello: 'finto', parametri: {} } })).status, 400);
});
