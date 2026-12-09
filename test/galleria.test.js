import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { registraRichiesta, leggiAsset, aggiornaAsset, scaricaUscite, elencaGalleria } from '../server/higgsfield/galleria.js';
import { leggiPreferenze, salvaPreferenze, VISIBILI_DI_PARTENZA } from '../server/higgsfield/preferenze.js';

const cartella = () => mkdtemp(path.join(tmpdir(), 'galleria-'));
const META = { modello: 'z-image/turbo', nomeModello: 'Z-Image', tipo: 'image', parametri: { prompt: 'Zack' }, prezzoStimato: 0.01, requestId: 'r1' };

test('registra, scarica e elenca: il file arriva su disco e l\'asset è pronto', async () => {
  const dir = await cartella();
  try {
    const a = await registraRichiesta(dir, META);
    assert.equal(a.stato, 'in-coda');
    assert.equal(a.prompt, 'Zack');
    const f = async (url) => new Response(`dati di ${url}`, { headers: { 'content-type': 'image/png' } });
    const pronto = await scaricaUscite(dir, a, [{ url: 'https://cdn/x/uno.webp?firma=1', tipo: 'image' }, { url: 'https://cdn/due', tipo: 'image' }], f);
    assert.equal(pronto.stato, 'pronto');
    assert.deepEqual(pronto.file.map((x) => path.extname(x.nome)), ['.webp', '.png']);
    assert.equal(await readFile(path.join(dir, pronto.file[0].nome), 'utf8'), 'dati di https://cdn/x/uno.webp?firma=1');
    assert.deepEqual((await leggiAsset(dir, a.id)).file, pronto.file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('un download che fallisce lascia l\'asset da-scaricare, con gli URL e senza file a metà', async () => {
  const dir = await cartella();
  try {
    const a = await registraRichiesta(dir, META);
    let n = 0;
    const f = async () => (n++ === 0 ? new Response('ok') : new Response('no', { status: 500 }));
    const r = await scaricaUscite(dir, a, [{ url: 'https://cdn/a.png', tipo: 'image' }, { url: 'https://cdn/b.png', tipo: 'image' }], f);
    assert.equal(r.stato, 'da-scaricare');
    assert.deepEqual(r.uscite.map((u) => u.url), ['https://cdn/a.png', 'https://cdn/b.png']);
    assert.deepEqual(r.file, []);
    assert.deepEqual((await readdir(dir)).filter((x) => !x.endsWith('.json')), []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('elencaGalleria: il più recente per primo; aggiornaAsset fonde i campi', async () => {
  const dir = await cartella();
  try {
    const a = await registraRichiesta(dir, META);
    await new Promise((r) => setTimeout(r, 5));
    const b = await registraRichiesta(dir, { ...META, requestId: 'r2' });
    await aggiornaAsset(dir, a.id, { stato: 'fallito', errore: 'nsfw' });
    const lista = await elencaGalleria(dir);
    assert.deepEqual(lista.map((x) => x.id), [b.id, a.id]);
    assert.equal(lista[1].stato, 'fallito');
    assert.equal(lista[1].modello, 'z-image/turbo');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('le preferenze partono dai sei modelli scelti e si salvano', async () => {
  const dir = await cartella();
  try {
    const file = path.join(dir, 'preferenze.json');
    assert.deepEqual(await leggiPreferenze(file), { visibili: VISIBILI_DI_PARTENZA });
    assert.equal(VISIBILI_DI_PARTENZA.length, 6);
    await salvaPreferenze(file, { visibili: ['z-image/turbo'] });
    assert.deepEqual(await leggiPreferenze(file), { visibili: ['z-image/turbo'] });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
