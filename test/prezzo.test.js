import test from 'node:test';
import assert from 'node:assert/strict';
import { prezzoDaListino } from '../server/higgsfield/prezzo.js';

// Le descrizioni vere, come le ha date l'endpoint di stima l'11/12.
const SEEDANCE =
  'Standard self-serve rates in USD per video second: 480p: $0.1177; 720p: $0.2647; 1080p: $0.6518. Total price = selected rate × output duration in seconds.';
const SEEDANCE_REF =
  'Standard self-serve rates in USD per second of generated video.\n\n- Without video input: 480p: $0.1177; 720p: $0.2647; 1080p: $0.6518.\n- With video input: 480p: $0.1387; 720p: $0.3264; 1080p: $0.7858.\n\nTotal price = selected rate × output duration in seconds.';
const KLING =
  'Standard self-serve rates in USD per video second: 720p: $0.1257; 1080p: $0.1879; 4K: $0.549. Total price = selected rate × output duration in seconds.\n\nHDR adds $0.047 per second of output video at 1080p or $0.078 at 4K, after base-price discounts.';

test('Seedance 2.5: tariffa della risoluzione per i secondi', () => {
  assert.equal(prezzoDaListino(SEEDANCE, { resolution: '720p', duration: 5 }), 1.3235);
  assert.equal(prezzoDaListino(SEEDANCE, { resolution: '480p', duration: 4 }), 0.4708);
});

test('con reference: la riga con video solo se c\'è un video in ingresso', () => {
  assert.equal(prezzoDaListino(SEEDANCE_REF, { resolution: '720p', duration: 5, image_urls: ['a'] }), 1.3235);
  assert.equal(prezzoDaListino(SEEDANCE_REF, { resolution: '720p', duration: 5, video_urls: ['v'] }), 1.632);
});

test('Kling: 4k in minuscolo trova 4K, e l\'HDR si somma', () => {
  assert.equal(prezzoDaListino(KLING, { resolution: '4k', duration: 10 }), 5.49);
  assert.equal(prezzoDaListino(KLING, { resolution: '1080p', duration: 10, dynamic_range: 'hdr' }), 2.349);
});

test('senza durata o con risoluzione sconosciuta non si inventa niente', () => {
  assert.equal(prezzoDaListino(SEEDANCE, { resolution: '720p' }), null);
  assert.equal(prezzoDaListino(SEEDANCE, { resolution: '8k', duration: 5 }), null);
  assert.equal(prezzoDaListino('Price depends on input', { duration: 5 }), null);
  assert.equal(prezzoDaListino(null, {}), null);
});
