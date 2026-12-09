/**
 * Dallo schema JSON di un modello ai campi del modulo.
 *
 * Nessun modello ha un modulo scritto a mano: Seedance, Kling, Soul e quelli
 * che arriveranno passano tutti di qui. Funzioni pure, provate in
 * `test/campi.test.js` contro tutto il catalogo.
 */

/** Le manopole fini: ci sono, ma chiuse sotto «Avanzate». */
const AVANZATI = new Set([
  'seed',
  'draft',
  'bitrate_mode',
  'output_format',
  'enhance_prompt',
  'prompt_extend',
  'prompt_extend_mode',
  'enable_thinking',
  'aigc_watermark',
  'dynamic_range',
  'style_id',
  'preset_id',
  'custom_reference_id',
  'custom_reference_strength',
  'negative_prompt',
  'moderation',
  'rendering_speed',
  'image_weight',
  'style_strength',
  'variation_index',
]);

const ETICHETTE = {
  prompt: 'Prompt',
  negative_prompt: 'Da evitare',
  aspect_ratio: 'Formato',
  resolution: 'Risoluzione',
  duration: 'Durata (s)',
  generate_audio: 'Audio',
  image_url: 'Immagine',
  image_urls: 'Immagini',
  end_image_url: 'Ultimo fotogramma',
  video_url: 'Video',
  video_urls: 'Video',
  audio_urls: 'Audio di riferimento',
  file_url: 'Documento',
  link_url: 'Pagina web',
  batch_size: 'Quante',
  seed: 'Seed',
  draft: 'Bozza',
  quality: 'Qualità',
  enhance_prompt: 'Migliora il prompt',
  bitrate_mode: 'Bitrate',
  output_format: 'Formato file',
};

const VARIANTI = {
  'text-to-video': 'da testo',
  'image-to-video': 'da immagine',
  'reference-to-video': 'con reference',
  'video-edit': 'modifica video',
  'video-extend': 'allunga video',
  'text-to-image': 'da testo',
  'image-to-image': 'da immagine',
  edit: 'modifica',
};

/** Il nome breve dell'endpoint: «da testo», «con reference»… vuoto se non dice niente. */
export function variante(id) {
  return VARIANTI[id.slice(id.lastIndexOf('/') + 1)] ?? '';
}

const umano = (nome) => nome.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

function mediaDi(nome) {
  if (!/_urls?$/.test(nome) || nome === 'link_url') return null;
  if (nome.includes('video')) return 'video';
  if (nome.includes('audio')) return 'audio';
  if (nome.includes('image')) return 'image';
  return 'file';
}

const RANGO = { testo: 0, media: 1, scelta: 2, numero: 3, interruttore: 4, json: 5 };

export function campiDaSchema(schema = {}) {
  const obbligatori = new Set(schema.required ?? []);
  const campi = [];
  for (const [nome, p] of Object.entries(schema.properties ?? {})) {
    if (p.const !== undefined) continue;
    const tipi = (Array.isArray(p.type) ? p.type : [p.type]).filter((t) => t && t !== 'null');
    const t = tipi[0];
    const media = mediaDi(nome);
    const base = {
      nome,
      etichetta: ETICHETTE[nome] ?? (p.title || umano(nome)),
      descrizione: p.description ?? '',
      obbligatorio: obbligatori.has(nome),
      predefinito: p.default ?? null,
    };
    let campo;
    if (media && (t === 'string' || t === 'array')) {
      campo = { ...base, tipo: 'media', media, multiplo: t === 'array', massimo: p.maxItems ?? null };
    } else if (Array.isArray(p.enum)) {
      campo = { ...base, tipo: 'scelta', opzioni: p.enum };
    } else if (t === 'integer' || t === 'number') {
      campo = { ...base, tipo: 'numero', min: p.minimum ?? null, max: p.maximum ?? null, passo: t === 'integer' ? 1 : 'any' };
    } else if (t === 'boolean') {
      campo = { ...base, tipo: 'interruttore' };
    } else if (t === 'string') {
      campo = { ...base, tipo: 'testo', lungo: /prompt|brief/.test(nome), massimo: p.maxLength ?? null };
    } else {
      campo = { ...base, tipo: 'json' };
    }
    campo.avanzato =
      !campo.obbligatorio && (AVANZATI.has(nome) || campo.tipo === 'json' || p.format === 'uuid');
    campi.push(campo);
  }
  return campi.sort(
    (a, b) =>
      Number(a.avanzato) - Number(b.avanzato) ||
      Number(b.nome === 'prompt') - Number(a.nome === 'prompt') ||
      RANGO[a.tipo] - RANGO[b.tipo],
  );
}

/** I valori di partenza: i default dello schema, e i caricamenti vuoti. */
export function valoriIniziali(campi) {
  const v = {};
  for (const c of campi) {
    if (c.tipo === 'media') v[c.nome] = c.multiplo ? [] : '';
    else if (c.tipo === 'json') v[c.nome] = c.predefinito == null ? '' : JSON.stringify(c.predefinito);
    else if (c.predefinito != null) v[c.nome] = c.predefinito;
    else if (c.tipo === 'testo') v[c.nome] = '';
  }
  return v;
}

const vuoto = (x) => x == null || x === '' || (Array.isArray(x) && x.length === 0);

/** Dai valori del modulo ai parametri per Higgsfield: niente vuoti, numeri veri, JSON letto. */
export function parametriDaValori(campi, valori) {
  const p = {};
  for (const c of campi) {
    const x = valori[c.nome];
    if (vuoto(x)) continue;
    if (c.tipo === 'numero') {
      const n = Number(x);
      if (Number.isFinite(n)) p[c.nome] = n;
    } else if (c.tipo === 'json') {
      try {
        p[c.nome] = typeof x === 'string' ? JSON.parse(x) : x;
      } catch {
        throw new Error(`«${c.etichetta}» (${c.nome}) non è JSON valido.`);
      }
    } else {
      p[c.nome] = x;
    }
  }
  return p;
}

/**
 * Il listino in una riga: «480p $0.12/s · 720p $0.26/s · 1080p $0.65/s».
 * Senza listino pubblico il prezzo vero arriva dalla stima, prima di generare.
 */
export function prezzoBreve(prezzo) {
  if (!prezzo) return 'prezzo alla stima';
  const alSecondo = /per (video )?second|per second/i.test(prezzo) ? '/s' : '';
  const righe = prezzo.split('\n').find((r) => /\$\d/.test(r)) ?? prezzo;
  const coppie = [...righe.matchAll(/([\w.]+):\s*\$(\d+(?:\.\d+)?)/g)].map(([, k, v]) => `${k} $${Number(v).toFixed(2)}${alSecondo}`);
  if (coppie.length) return coppie.join(' · ');
  const uno = /\$(\d+(?:\.\d+)?)/.exec(prezzo);
  return uno ? `$${Number(uno[1]).toFixed(2)}${alSecondo}` : 'prezzo alla stima';
}

/** Le etichette dei campi obbligatori ancora vuoti. */
export function mancanti(campi, valori) {
  return campi.filter((c) => c.obbligatorio && vuoto(valori[c.nome])).map((c) => c.etichetta);
}
