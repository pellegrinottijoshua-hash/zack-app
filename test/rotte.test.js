import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildServer } from '../server/index.js';

const CATALOGO = {
  modelli: [
    { id: 'z-image/turbo', nome: 'Z-Image', tipo: 'image', schema: { properties: { prompt: { type: 'string' } } } },
    { id: 'kling-video/v4.0/text-to-video', nome: 'Kling', tipo: 'video', schema: { properties: {} } },
  ],
};

/** Un Higgsfield finto: la prima domanda di stato è «in corso», la seconda «completata». */
function hfFinto() {
  const visti = [];
  let giri = 0;
  return {
    visti,
    stima: async (m, p) => (visti.push(['stima', m, p]), { usd: 0.012, listino: null }),
    genera: async (m, p, k) => (visti.push(['genera', m, p, k]), { requestId: 'req-1', stato: 'queued' }),
    stato: async () =>
      giri++ === 0
        ? { stato: 'in_progress', uscite: [], errore: null, scadeIl: null }
        : { stato: 'completed', uscite: [{ url: 'https://cdn/zack.png', tipo: 'image' }], errore: null, scadeIl: 'T' },
    carica: async (dati, tipo) => (visti.push(['carica', dati.length, tipo]), 'https://cdn/in.png'),
  };
}

async function banco(hf = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'rotte-'));
  const finto = hfFinto();
  const app = buildServer({
    logger: false,
    hf: {
      credenziali: 'id:segreto',
      creaClient: () => finto,
      catalogo: CATALOGO,
      generati: path.join(dir, 'generati'),
      preferenze: path.join(dir, 'preferenze.json'),
      fetch: async () => new Response('PNG', { headers: { 'content-type': 'image/png' } }),
      ...hf,
    },
  });
  await app.ready();
  return { app, finto, dir, chiudi: async () => (await app.close(), rm(dir, { recursive: true, force: true })) };
}

test('senza chiave: il catalogo si legge, la stima risponde 503 chiave-mancante', async () => {
  const b = await banco({ credenziali: '', creaClient: undefined });
  try {
    const cat = await b.app.inject('/api/hf/catalogo');
    assert.equal(cat.statusCode, 200);
    assert.equal(cat.json().chiave, false);
    const r = await b.app.inject({ method: 'POST', url: '/api/hf/stima', payload: { modello: 'z-image/turbo', parametri: {} } });
    assert.equal(r.statusCode, 503);
    assert.equal(r.json().errore, 'chiave-mancante');
    assert.doesNotMatch(r.body, /segreto/);
  } finally {
    await b.chiudi();
  }
});

test('un modello fuori catalogo non parte', async () => {
  const b = await banco();
  try {
    const r = await b.app.inject({ method: 'POST', url: '/api/hf/genera', payload: { modello: 'altro/modello', parametri: {} } });
    assert.equal(r.statusCode, 400);
    assert.equal(r.json().errore, 'modello-sconosciuto');
    assert.equal(b.finto.visti.length, 0);
  } finally {
    await b.chiudi();
  }
});

test('preferenze: si salvano solo id del catalogo', async () => {
  const b = await banco();
  try {
    const r = await b.app.inject({ method: 'PUT', url: '/api/hf/preferenze', payload: { visibili: ['z-image/turbo', 'inventato'] } });
    assert.deepEqual(r.json(), { visibili: ['z-image/turbo'] });
    assert.deepEqual((await b.app.inject('/api/hf/catalogo')).json().visibili, ['z-image/turbo']);
  } finally {
    await b.chiudi();
  }
});

test('il giro intero: stima → genera → in corso → pronto, e il file si serve', async () => {
  const b = await banco();
  try {
    const stima = await b.app.inject({ method: 'POST', url: '/api/hf/stima', payload: { modello: 'z-image/turbo', parametri: { prompt: 'Zack' } } });
    assert.deepEqual(stima.json(), { usd: 0.012, listino: null });

    const gen = await b.app.inject({
      method: 'POST',
      url: '/api/hf/genera',
      payload: { modello: 'z-image/turbo', parametri: { prompt: 'Zack' }, prezzoStimato: 0.012, chiaveIdem: 'k1' },
    });
    assert.equal(gen.statusCode, 200);
    const { id } = gen.json();
    assert.equal(gen.json().asset.nomeModello, 'Z-Image');

    // Lo stesso clic due volte: una richiesta sola a Higgsfield.
    const doppio = await b.app.inject({
      method: 'POST',
      url: '/api/hf/genera',
      payload: { modello: 'z-image/turbo', parametri: { prompt: 'Zack' }, chiaveIdem: 'k1' },
    });
    assert.equal(doppio.json().id, id);
    assert.equal(b.finto.visti.filter((v) => v[0] === 'genera').length, 1);

    assert.equal((await b.app.inject(`/api/hf/stato/${id}`)).json().stato, 'in-corso');
    const pronto = (await b.app.inject(`/api/hf/stato/${id}`)).json();
    assert.equal(pronto.stato, 'pronto');
    assert.equal(pronto.file.length, 1);

    const file = await b.app.inject(`/api/hf/file/${pronto.file[0].nome}`);
    assert.equal(file.statusCode, 200);
    assert.equal(file.headers['content-type'], 'image/png');
    assert.equal(file.body, 'PNG');

    const parte = await b.app.inject({ url: `/api/hf/file/${pronto.file[0].nome}`, headers: { range: 'bytes=1-' } });
    assert.equal(parte.statusCode, 206);
    assert.equal(parte.body, 'NG');

    // Un'immagine della galleria torna su Higgsfield per diventare il primo fotogramma.
    const riusa = await b.app.inject({ method: 'POST', url: '/api/hf/riusa', payload: { nome: pronto.file[0].nome } });
    assert.deepEqual(riusa.json(), { url: 'https://cdn/in.png' });
    assert.deepEqual(b.finto.visti.at(-1), ['carica', 3, 'image/png']);
    const fuori = await b.app.inject({ method: 'POST', url: '/api/hf/riusa', payload: { nome: '../.env.local' } });
    assert.equal(fuori.statusCode, 400);

    const galleria = (await b.app.inject('/api/hf/galleria')).json();
    assert.deepEqual(galleria.map((a) => a.id), [id]);

    const via = await b.app.inject({ method: 'DELETE', url: `/api/hf/asset/${id}` });
    assert.equal(via.statusCode, 200);
    assert.deepEqual((await b.app.inject('/api/hf/galleria')).json(), []);
  } finally {
    await b.chiudi();
  }
});

test('i file si servono solo dalla galleria', async () => {
  const b = await banco();
  try {
    await writeFile(path.join(b.dir, 'segreto.txt'), 'no');
    for (const nome of ['..%2Fsegreto.txt', '..', 'preferenze.json', 'x.json']) {
      const r = await b.app.inject(`/api/hf/file/${nome}`);
      assert.ok([400, 404].includes(r.statusCode), `${nome} → ${r.statusCode}`);
    }
  } finally {
    await b.chiudi();
  }
});

test('carica: un file in multipart diventa un URL pubblico di Higgsfield', async () => {
  const b = await banco();
  try {
    const confine = '----zack';
    const corpo = Buffer.concat([
      Buffer.from(`--${confine}\r\nContent-Disposition: form-data; name="file"; filename="zack.png"\r\nContent-Type: image/png\r\n\r\n`),
      Buffer.from('PNGDATA'),
      Buffer.from(`\r\n--${confine}--\r\n`),
    ]);
    const r = await b.app.inject({
      method: 'POST',
      url: '/api/hf/carica',
      payload: corpo,
      headers: { 'content-type': `multipart/form-data; boundary=${confine}` },
    });
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().url, 'https://cdn/in.png');
    assert.deepEqual(b.finto.visti.at(-1), ['carica', 7, 'image/png']);
  } finally {
    await b.chiudi();
  }
});
