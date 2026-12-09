/**
 * La galleria: ogni generazione è un asset su disco, in `LIBRARY/generati/`.
 *
 * Per ogni asset un `<id>.json` (modello, prompt, parametri, prezzo stimato,
 * stato) e i suoi file `<id>-<n>.<ext>`. Higgsfield tiene le uscite solo per
 * qualche giorno: appena una richiesta è completata si scarica tutto qui.
 */
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

const ID = /^[a-z0-9]+-[a-f0-9]{6}$/;
const ESTENSIONE = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'application/zip': 'zip',
};
const PER_TIPO = { image: 'png', video: 'mp4', audio: 'mp3', file: 'bin' };

export const idValido = (id) => typeof id === 'string' && ID.test(id);
const sidecar = (dir, id) => path.join(dir, `${id}.json`);

async function scrivi(dir, asset) {
  await mkdir(dir, { recursive: true });
  const tmp = `${sidecar(dir, asset.id)}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(asset, null, 2)}\n`);
  await rename(tmp, sidecar(dir, asset.id));
  return asset;
}

/** Registra una richiesta appena accettata da Higgsfield. */
export async function registraRichiesta(dir, { modello, nomeModello, tipo, parametri, prezzoStimato, requestId, chiaveIdem }) {
  const id = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
  return scrivi(dir, {
    id,
    modello,
    nomeModello: nomeModello ?? modello,
    tipo,
    prompt: typeof parametri?.prompt === 'string' ? parametri.prompt : '',
    parametri,
    prezzoStimato: prezzoStimato ?? null,
    creatoIl: new Date().toISOString(),
    stato: 'in-coda',
    requestId,
    chiaveIdem: chiaveIdem ?? null,
    file: [],
    uscite: [],
    errore: null,
  });
}

export async function leggiAsset(dir, id) {
  if (!idValido(id)) return null;
  try {
    return JSON.parse(await readFile(sidecar(dir, id), 'utf8'));
  } catch {
    return null;
  }
}

export async function aggiornaAsset(dir, id, patch) {
  const asset = await leggiAsset(dir, id);
  if (!asset) return null;
  return scrivi(dir, { ...asset, ...patch, id });
}

function estensione(url, contentType, tipo) {
  const dalPercorso = /\.([a-z0-9]{2,5})$/i.exec(new URL(url).pathname)?.[1];
  if (dalPercorso) return dalPercorso.toLowerCase();
  return ESTENSIONE[(contentType || '').split(';')[0].trim()] ?? PER_TIPO[tipo] ?? 'bin';
}

/**
 * Scarica le uscite di una richiesta completata. Tutto o niente: se un file
 * non arriva, l'asset resta `da-scaricare` con gli URL, e si riprova più tardi
 * (finché Higgsfield li tiene).
 */
export async function scaricaUscite(dir, asset, uscite, f = globalThis.fetch) {
  const file = [];
  try {
    for (const [n, u] of uscite.entries()) {
      const res = await f(u.url);
      if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
      const nome = `${asset.id}-${n + 1}.${estensione(u.url, res.headers.get('content-type'), u.tipo)}`;
      await pipeline(Readable.fromWeb(res.body), createWriteStream(path.join(dir, nome)));
      file.push({ nome, tipo: u.tipo });
    }
  } catch (e) {
    await Promise.all(file.map((x) => rm(path.join(dir, x.nome), { force: true })));
    return aggiornaAsset(dir, asset.id, { stato: 'da-scaricare', uscite, file: [], errore: `Download non riuscito: ${e.message}` });
  }
  return aggiornaAsset(dir, asset.id, { stato: 'pronto', uscite, file, errore: null });
}

/** Tutti gli asset, il più recente per primo. */
export async function elencaGalleria(dir) {
  let nomi;
  try {
    nomi = await readdir(dir);
  } catch {
    return [];
  }
  const ids = nomi.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).filter(idValido);
  const assets = (await Promise.all(ids.map((id) => leggiAsset(dir, id)))).filter(Boolean);
  return assets.sort((a, b) => b.creatoIl.localeCompare(a.creatoIl));
}
