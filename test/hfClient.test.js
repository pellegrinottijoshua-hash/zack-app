import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaClient, usciteDa } from '../server/higgsfield/client.js';

/** Un fetch finto che registra le chiamate e risponde in ordine. */
function finto(...risposte) {
  const chiamate = [];
  const f = async (url, init = {}) => {
    chiamate.push({ url, ...init, corpo: init.body && typeof init.body === 'string' ? JSON.parse(init.body) : init.body });
    const r = risposte.shift() ?? { status: 200, json: {} };
    return new Response(r.testo ?? JSON.stringify(r.json ?? {}), { status: r.status ?? 200 });
  };
  f.chiamate = chiamate;
  return f;
}

test('senza credenziali il client non nasce: chiave-mancante, 503', () => {
  for (const credenziali of ['', undefined, 'senza-due-punti']) {
    assert.throws(() => creaClient({ credenziali }), (e) => e.code === 'chiave-mancante' && e.statusCode === 503);
  }
});

test('stima: i video arrivano col listino al secondo, e il conto si fa qui', async () => {
  const listino = 'Standard self-serve rates in USD per video second: 480p: $0.1177; 720p: $0.2647. Total price = selected rate × output duration in seconds.';
  const f = finto({ json: { type: 'description', pricing_description: listino } }, { json: { type: 'description', pricing_description: listino } });
  const hf = creaClient({ credenziali: 'id:segreto', fetch: f });
  assert.deepEqual(await hf.stima('m', { resolution: '720p', duration: 5 }), { usd: 1.3235, listino });
  assert.deepEqual(await hf.stima('m', { resolution: '720p' }), { usd: null, listino });
});

test('stima: POST /estimate/<modello> con la chiave, torna la cifra', async () => {
  const f = finto({ json: { type: 'estimate', usd: '0.094' } });
  const hf = creaClient({ credenziali: 'id:segreto', fetch: f });
  assert.deepEqual(await hf.stima('bytedance/seedance-2.5/text-to-video', { prompt: 'x' }), { usd: 0.094, listino: null });
  const [c] = f.chiamate;
  assert.equal(c.url, 'https://api.higgsfield.ai/estimate/bytedance/seedance-2.5/text-to-video');
  assert.equal(c.method, 'POST');
  assert.equal(c.headers.Authorization, 'Key id:segreto');
  assert.deepEqual(c.corpo, { prompt: 'x' });
});

test('genera manda la Idempotency-Key e legge request_id', async () => {
  const f = finto({ json: { status: 'queued', request_id: 'r1' } });
  const hf = creaClient({ credenziali: 'id:segreto', fetch: f });
  assert.deepEqual(await hf.genera('z-image/turbo', { prompt: 'x' }, 'k-1'), { requestId: 'r1', stato: 'queued' });
  assert.equal(f.chiamate[0].url, 'https://api.higgsfield.ai/z-image/turbo');
  assert.equal(f.chiamate[0].headers['Idempotency-Key'], 'k-1');
});

test('stato legge uscite, errore e scadenza', async () => {
  const f = finto({ json: { status: 'completed', request_id: 'r1', images: [{ url: 'https://cdn/a.png' }], expires_at: 'T' } });
  const hf = creaClient({ credenziali: 'id:segreto', fetch: f });
  const s = await hf.stato('r1');
  assert.equal(f.chiamate[0].url, 'https://api.higgsfield.ai/requests/r1/status');
  assert.deepEqual(s, { stato: 'completed', uscite: [{ url: 'https://cdn/a.png', tipo: 'image' }], errore: null, scadeIl: 'T' });
});

test('carica: chiede l\'URL firmato, fa il PUT con le sue intestazioni, torna il public_url', async () => {
  const f = finto(
    { json: { public_url: 'https://cdn/in.png', upload_url: 'https://s3/firmato', upload_headers: { 'Content-Type': 'image/png', 'x-amz-tagging': 'retention=temporary' } } },
    { status: 200, testo: '' },
  );
  const hf = creaClient({ credenziali: 'id:segreto', fetch: f });
  assert.equal(await hf.carica(Buffer.from('png'), 'image/png'), 'https://cdn/in.png');
  assert.deepEqual(f.chiamate[0].corpo, { content_type: 'image/png' });
  assert.equal(f.chiamate[1].url, 'https://s3/firmato');
  assert.equal(f.chiamate[1].method, 'PUT');
  assert.equal(f.chiamate[1].headers['x-amz-tagging'], 'retention=temporary');
  assert.equal(f.chiamate[1].headers.Authorization, undefined, 'la chiave non va allo storage');
});

test('un errore HTTP porta il messaggio di Higgsfield ma mai la chiave', async () => {
  const f = finto({ status: 422, json: { detail: 'duration must be <= 30 (key id:segreto)' } });
  const hf = creaClient({ credenziali: 'id:segreto', fetch: f });
  await assert.rejects(hf.stima('m', {}), (e) => {
    assert.equal(e.code, 'http');
    assert.equal(e.statusCode, 422);
    assert.match(e.message, /duration must be <= 30/);
    assert.doesNotMatch(e.message, /segreto/);
    return true;
  });
});

test('usciteDa: immagini, video, audio, senza doppioni', () => {
  assert.deepEqual(usciteDa({ images: [{ url: 'a' }, { url: 'b' }] }), [
    { url: 'a', tipo: 'image' },
    { url: 'b', tipo: 'image' },
  ]);
  assert.deepEqual(usciteDa({ video: { url: 'v' } }), [{ url: 'v', tipo: 'video' }]);
  assert.deepEqual(usciteDa({ audio: { url: 'x' }, audios: [{ url: 'x' }] }), [{ url: 'x', tipo: 'audio' }]);
  assert.deepEqual(usciteDa({ status: 'completed', zip: { url: 'z' } }), [{ url: 'z', tipo: 'file' }]);
});
