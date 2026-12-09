import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estraiScheda, tipoDa, variantiDa, famiglieDa } from '../server/higgsfield/catalogo.js';

const SEEDANCE = readFileSync(new URL('./fixtures/seedance-2.5.llms.txt', import.meta.url), 'utf8');

test('estraiScheda legge id, endpoint, tipo, schema e prezzo dalla pagina llms.txt', () => {
  const s = estraiScheda(SEEDANCE);
  assert.equal(s.id, 'bytedance/seedance-2.5/text-to-video');
  assert.equal(s.nome, 'Seedance 2.5');
  assert.equal(s.descrizione, 'Generates videos up to 30 seconds from text, image, video, or audio.');
  assert.equal(s.endpoint, 'https://api.higgsfield.ai/bytedance/seedance-2.5/text-to-video');
  assert.equal(s.categoria, 'text2video');
  assert.equal(s.tipo, 'video');
  assert.equal(s.schema.properties.duration.maximum, 30);
  assert.match(s.prezzo, /480p: \$0\.1177/);
});

test('estraiScheda: senza schema non c\'è scheda', () => {
  assert.equal(estraiScheda('# Niente\n\n> nessuno schema qui'), null);
});

test('estraiScheda: il prezzo non pubblico diventa null', () => {
  const testo = SEEDANCE.replace(/Standard self-serve rates[^\n]*/, 'Public pricing information is not available for this model.');
  assert.equal(estraiScheda(testo).prezzo, null);
});

test('tipoDa: il video vince sull\'immagine, l\'audio si riconosce', () => {
  assert.equal(tipoDa('image2video'), 'video');
  assert.equal(tipoDa('text2video'), 'video');
  assert.equal(tipoDa('text2image'), 'image');
  assert.equal(tipoDa('image2image'), 'image');
  assert.equal(tipoDa('text2speech'), 'audio');
  assert.equal(tipoDa('text2audio'), 'audio');
  assert.equal(tipoDa('workflow'), 'altro');
});

test('variantiDa trova le sorelle della famiglia, senza la finalizzazione delle bozze', () => {
  const html = '…bytedance/seedance-2.5/image-to-video…bytedance/seedance-2.5/finalize-draft…'
    + 'bytedance/seedance-2.5/text-to-video…bytedance/seedance-2.5/image-to-video…kling-video/v4.0/text-to-video';
  assert.deepEqual(variantiDa(html, 'bytedance/seedance-2.5/text-to-video'), [
    'bytedance/seedance-2.5/image-to-video',
  ]);
});

test('famiglieDa legge i modelli dai link del catalogo', () => {
  const html = '<a href="/models/bytedance/seedance-2.5/text-to-video/playground"></a>'
    + '<a href="/models/higgsfield-ai/soul/v2/standard/playground"></a>'
    + '<a href="/models/bytedance/seedance-2.5/text-to-video/playground"></a>';
  assert.deepEqual(famiglieDa(html), ['bytedance/seedance-2.5/text-to-video', 'higgsfield-ai/soul/v2/standard']);
});
