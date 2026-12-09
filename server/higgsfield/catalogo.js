/**
 * Il catalogo dei modelli di Higgsfield, letto dalle pagine pubbliche.
 *
 * Ogni modello ha una pagina `llms.txt` (dash.higgsfield.ai/models/<id>/llms.txt)
 * con endpoint, categoria, prezzo e lo schema JSON degli input. Da quello schema
 * lo studio costruisce il modulo: niente parametri scritti a mano, e un modello
 * nuovo entra rilanciando lo script, senza toccare il codice.
 *
 * Qui solo funzioni pure; il giro sulla rete sta in `scripts/catalogo-higgsfield.mjs`.
 */

/** Il tipo di uscita dalla categoria. Il video vince: `image2video` esce video. */
export function tipoDa(categoria = '') {
  const c = categoria.toLowerCase();
  if (c.includes('video')) return 'video';
  if (/audio|speech|music|voice|sound/.test(c)) return 'audio';
  if (c.includes('image')) return 'image';
  return 'altro';
}

const voce = (testo, etichetta) => {
  const m = new RegExp(`\\*\\*${etichetta}\\*\\*:\\s*\`?([^\`\\n]+)\`?`).exec(testo);
  return m ? m[1].trim() : null;
};

/**
 * La scheda di un modello dal testo della sua pagina `llms.txt`.
 * Senza uno schema leggibile non c'è modulo da costruire: torna `null`.
 */
export function estraiScheda(testo) {
  const blocco = /### Input JSON Schema\s*```json\s*([\s\S]*?)```/.exec(testo);
  if (!blocco) return null;
  let schema;
  try {
    schema = JSON.parse(blocco[1]);
  } catch {
    return null;
  }
  const id = voce(testo, 'Model ID');
  const endpoint = voce(testo, 'Endpoint');
  if (!id || !endpoint) return null;

  const categoria = voce(testo, 'Category') || '';
  // Tutta la sezione, non la prima riga: certi modelli mettono le tariffe in
  // un elenco sotto una frase d'apertura (Seedance 2.5 con e senza video).
  const sezione = /## Pricing\s*\n([\s\S]*?)(?:\n## |$)/.exec(testo)?.[1]?.trim() || null;
  const prezzo = sezione && !/not available/i.test(sezione) ? sezione : null;

  return {
    id,
    nome: /^#\s+(.+)$/m.exec(testo)?.[1].trim() || id,
    descrizione: /^>\s+(.+)$/m.exec(testo)?.[1].trim() || '',
    endpoint,
    categoria,
    tipo: tipoDa(categoria),
    schema,
    prezzo,
  };
}

/** Gli id dei modelli linkati dal catalogo (`/models/<id>/playground`), in ordine, senza doppioni. */
export function famiglieDa(html) {
  const ids = [...html.matchAll(/\/models\/([a-z0-9._/-]+?)\/playground/g)].map((m) => m[1]);
  return [...new Set(ids)];
}

/**
 * Le varianti sorelle di un modello trovate nella sua pagina: stesso prefisso,
 * ultimo pezzo diverso (`text-to-video` → `image-to-video`, `reference-to-video`).
 * La finalizzazione delle bozze non è un modello da scegliere: resta fuori.
 */
export function variantiDa(html, id) {
  const prefisso = id.slice(0, id.lastIndexOf('/') + 1);
  if (!prefisso) return [];
  const esc = prefisso.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const trovati = [...html.matchAll(new RegExp(`${esc}([a-z0-9-]+)`, 'g'))]
    .map((m) => prefisso + m[1])
    .filter((v) => v !== id && !v.endsWith('/finalize-draft'));
  return [...new Set(trovati)];
}
