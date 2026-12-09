import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { campiDaSchema, valoriIniziali, parametriDaValori, mancanti, variante } from '../src/studio/campi.js';

const CATALOGO = JSON.parse(readFileSync(new URL('../server/higgsfield/catalogo.json', import.meta.url), 'utf8'));
const schema = (id) => CATALOGO.modelli.find((m) => m.id === id).schema;
const SEEDANCE_T2V = schema('bytedance/seedance-2.5/text-to-video');
const SEEDANCE_REF = schema('bytedance/seedance-2.5/reference-to-video');
const per = (campi) => Object.fromEntries(campi.map((c) => [c.nome, c]));

test('Seedance 2.5 da testo: prompt, scelte, durata, audio; le manopole fini in avanzate', () => {
  const c = per(campiDaSchema(SEEDANCE_T2V));
  assert.equal(c.prompt.tipo, 'testo');
  assert.equal(c.prompt.lungo, true);
  assert.equal(c.prompt.obbligatorio, true);
  assert.equal(c.aspect_ratio.tipo, 'scelta');
  assert.deepEqual(c.aspect_ratio.opzioni, ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9']);
  assert.equal(c.duration.tipo, 'numero');
  assert.equal(c.duration.min, 4);
  assert.equal(c.duration.max, 30);
  assert.equal(c.generate_audio.tipo, 'interruttore');
  for (const n of ['draft', 'bitrate_mode', 'output_format']) assert.equal(c[n].avanzato, true, n);
  assert.equal(c.prompt.avanzato, false);
  assert.equal(campiDaSchema(SEEDANCE_T2V)[0].nome, 'prompt', 'il prompt viene per primo');
});

test('i campi delle reference diventano caricamenti, singoli o multipli', () => {
  const c = per(campiDaSchema(SEEDANCE_REF));
  assert.deepEqual([c.image_urls.tipo, c.image_urls.media, c.image_urls.multiplo, c.image_urls.massimo], ['media', 'image', true, 30]);
  assert.equal(c.video_urls.media, 'video');
  assert.equal(c.audio_urls.media, 'audio');
  const i2v = per(campiDaSchema(schema('bytedance/seedance-2.5/image-to-video')));
  assert.deepEqual([i2v.image_url.media, i2v.image_url.multiplo, i2v.image_url.obbligatorio], ['image', false, true]);
  assert.equal(i2v.end_image_url.media, 'image');
});

test('campi costanti fuori, link e documenti al loro posto, il resto in JSON avanzato', () => {
  const wan = per(campiDaSchema(schema('alibaba/happy-wan/text-to-video')));
  assert.equal(wan.mode, undefined, 'un campo const non si mostra');
  const ref = per(campiDaSchema(schema('alibaba/wan-3.0/reference-to-video')));
  assert.equal(ref.link_url.tipo, 'testo');
  assert.equal(ref.file_url.media, 'file');
  const kling = per(campiDaSchema(schema('kling-video/v4.0/reference-to-video')));
  assert.deepEqual([kling.elements.tipo, kling.elements.avanzato], ['json', true]);
});

test('ogni schema del catalogo dà campi validi', () => {
  for (const m of CATALOGO.modelli) {
    for (const c of campiDaSchema(m.schema)) {
      assert.ok(['testo', 'scelta', 'numero', 'interruttore', 'media', 'json'].includes(c.tipo), `${m.id}.${c.nome}`);
      assert.ok(c.etichetta, `${m.id}.${c.nome} senza etichetta`);
    }
  }
});

test('valori iniziali dai default; i null restano fuori', () => {
  const v = valoriIniziali(campiDaSchema(SEEDANCE_T2V));
  assert.equal(v.duration, 5);
  assert.equal(v.aspect_ratio, '16:9');
  assert.equal(v.generate_audio, true);
  assert.equal(v.prompt, '');
  const soul = valoriIniziali(campiDaSchema(schema('higgsfield-ai/soul/v2/standard')));
  assert.equal('seed' in soul, false);
});

test('parametriDaValori toglie i vuoti, converte i numeri, legge il JSON', () => {
  const campi = campiDaSchema(schema('kling-video/v4.0/reference-to-video'));
  const p = parametriDaValori(campi, { prompt: 'Zack', duration: '6', image_urls: [], elements: '[1, 2]', seed: '' });
  assert.equal(p.prompt, 'Zack');
  assert.equal(p.duration, 6);
  assert.deepEqual(p.elements, [1, 2]);
  assert.equal('image_urls' in p, false);
  assert.equal('seed' in p, false);
  assert.throws(() => parametriDaValori(campi, { elements: '[1,' }), /elements/i);
});

test('mancanti: i campi obbligatori ancora vuoti, per etichetta', () => {
  const campi = campiDaSchema(schema('bytedance/seedance-2.5/image-to-video'));
  assert.deepEqual(mancanti(campi, { prompt: '' }).length, 1);
  assert.deepEqual(mancanti(campi, { image_url: 'https://cdn/x.png' }), []);
});

test('variante: il nome breve dell\'endpoint', () => {
  assert.equal(variante('bytedance/seedance-2.5/text-to-video'), 'da testo');
  assert.equal(variante('bytedance/seedance-2.5/reference-to-video'), 'con reference');
  assert.equal(variante('higgsfield-ai/soul/v2/standard'), '');
});

test('prezzoBreve: il listino in una riga', async () => {
  const { prezzoBreve } = await import('../src/studio/campi.js');
  const p = CATALOGO.modelli.find((m) => m.id === 'bytedance/seedance-2.5/reference-to-video').prezzo;
  assert.equal(prezzoBreve(p), '480p $0.12/s · 720p $0.26/s · 1080p $0.65/s');
  assert.equal(prezzoBreve(null), 'prezzo alla stima');
});
