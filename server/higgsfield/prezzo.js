/**
 * Il prezzo dei modelli che Higgsfield non stima a cifra.
 *
 * Per i video l'endpoint di stima risponde con il listino al secondo
 * («720p: $0.2647; … Total price = selected rate × output duration»), non con
 * un numero. Qui si fa il conto che Higgsfield descrive: tariffa della
 * risoluzione scelta per i secondi chiesti. Se il listino non basta a fare il
 * conto (manca la durata, la risoluzione non c'è) il prezzo resta `null` e si
 * mostra il listino.
 */

const NUMERO = String.raw`(\d+(?:\.\d+)?)`;

/** Le coppie «risoluzione: $tariffa» di una riga, chiavi in minuscolo. */
function tariffeDi(riga) {
  const t = {};
  for (const [, chiave, valore] of riga.matchAll(new RegExp(String.raw`([\w.]+):\s*\$${NUMERO}`, 'g'))) {
    t[chiave.toLowerCase()] = Number(valore);
  }
  return t;
}

const pieno = (x) => x != null && x !== '' && !(Array.isArray(x) && x.length === 0);

export function prezzoDaListino(descrizione, parametri = {}) {
  if (typeof descrizione !== 'string' || !descrizione) return null;
  const righe = descrizione.split('\n').filter((r) => Object.keys(tariffeDi(r)).length);
  if (!righe.length) return null;

  // Seedance «con reference»: una riga senza video in ingresso, una con.
  const conVideo = pieno(parametri.video_urls) || pieno(parametri.video_url);
  const riga =
    righe.find((r) => (conVideo ? /with video/i.test(r) : /without video/i.test(r))) ??
    righe.find((r) => !/with(out)? video/i.test(r)) ??
    righe[0];
  const tariffe = tariffeDi(riga);
  const chiavi = Object.keys(tariffe);
  const ris = String(parametri.resolution ?? '').toLowerCase();
  let tariffa = ris && ris in tariffe ? tariffe[ris] : chiavi.length === 1 ? tariffe[chiavi[0]] : null;
  if (tariffa == null) return null;

  // Kling: l'HDR si paga a parte, «$0.047 … at 1080p or $0.078 at 4K».
  if (/hdr/i.test(String(parametri.dynamic_range ?? ''))) {
    const frase = descrizione.split('\n').find((r) => /HDR adds/i.test(r)) ?? '';
    for (const [, valore, a] of frase.matchAll(new RegExp(String.raw`\$${NUMERO}[^$]*?\bat (\w+)`, 'gi'))) {
      if (a.toLowerCase() === ris) tariffa += Number(valore);
    }
  }

  if (!/per (video )?second|duration in seconds/i.test(descrizione)) return tariffa;
  const secondi = Number(parametri.duration);
  if (!Number.isFinite(secondi) || secondi <= 0) return null;
  return Math.round(tariffa * secondi * 10000) / 10000;
}
