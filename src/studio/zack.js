/**
 * Il cast di Zack dentro lo studio.
 *
 * Ogni famiglia di modelli ha un volto (un personaggio 3D dalle tavole
 * ufficiali) e un personaggio che la «lavora»: mentre Higgsfield genera, nella
 * scheda gira la sua presentazione 3D. I file li prepara
 * `scripts/prepara-zack-studio.sh` dalla cartella di Zack.
 */

const volto = (f) => `/zack/studio/volti/${f}.webp`;
const cast = (f) => `/zack/cast/${f}.webp`;
const fermo = (f) => `/zack/fermi/${f}.webp`;

export const PERSONAGGI = {
  zack: 'Zack',
  gabbiano: 'il gabbiano',
  piccione: 'il piccione',
  gatto: 'il gatto',
  falena: 'la falena',
  formica: 'la formica',
  tartaruga: 'la tartaruga',
};

/** Famiglia → [immagine, personaggio]. ByteDance a Zack, Kling al gatto, Higgsfield al gabbiano… */
const VOLTI = {
  'Seedance 2.5': [cast('izack'), 'zack'],
  'Seedance 2.0': [volto('zack-trequarti'), 'zack'],
  'Seedream 5.0 Pro': [fermo('rzack'), 'zack'],
  'Z-Image Turbo': [volto('zack-lato'), 'zack'],
  'Kling 4.0': [cast('icat'), 'gatto'],
  'Kling 4.0 Flash': [fermo('rwow'), 'gatto'],
  'Kling Image 4.0': [fermo('rregret'), 'gatto'],
  'Recraft V4.1': [volto('cat'), 'gatto'],
  'Soul 2': [cast('iseagull'), 'gabbiano'],
  'Soul Standard': [fermo('rdel'), 'gabbiano'],
  'Cinema Studio 4.0': [volto('seagull-lato'), 'gabbiano'],
  'Marketing Studio Image': [volto('seagull-i'), 'gabbiano'],
  'AI Influencer': [volto('seagull-fronte'), 'gabbiano'],
  'Wan 3.0': [volto('tortoise-fronte'), 'tartaruga'],
  'Wan 3.0 Prime': [volto('tortoise-lato'), 'tartaruga'],
  'Happy Wan': [cast('ipigeon'), 'piccione'],
  'Happy Wan Prime': [volto('pigeon-lato'), 'piccione'],
  'Qwen Image 3': [fermo('rswal'), 'piccione'],
  'Genjutsu Light': [volto('pigeon-fronte'), 'piccione'],
  'MiniMax H3 Highspeed': [cast('imoth'), 'falena'],
  'MiniMax H3 Lite': [fermo('rerase'), 'falena'],
  'Grok Imagine 2.0': [volto('moth'), 'falena'],
  'MAGI-2': [cast('iant'), 'formica'],
  'Ideogram 4.0': [fermo('rant'), 'formica'],
  'Genjutsu': [volto('ant'), 'formica'],
};

// I modelli che arriveranno col catalogo nuovo: un volto del cast, sempre lo stesso per nome.
const RISERVA = [
  [cast('izack'), 'zack'],
  [cast('icat'), 'gatto'],
  [cast('iseagull'), 'gabbiano'],
  [cast('ipigeon'), 'piccione'],
  [cast('imoth'), 'falena'],
  [cast('iant'), 'formica'],
  [volto('tortoise-fronte'), 'tartaruga'],
];

function riserva(nome = '') {
  let h = 0;
  for (const c of nome) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return RISERVA[h % RISERVA.length];
}

/** `{ immagine, personaggio, nomePersonaggio }` per una famiglia (o un asset: si passa nomeModello). */
export function voltoDi(nome) {
  const [immagine, personaggio] = VOLTI[nome] ?? riserva(nome);
  return { immagine, personaggio, nomePersonaggio: PERSONAGGI[personaggio] };
}

/** La presentazione 3D del personaggio: il video in loop e il suo primo fotogramma. */
export function attesaDi(personaggio) {
  const p = PERSONAGGI[personaggio] ? personaggio : 'zack';
  return { video: `/zack/studio/attesa/${p}.mp4`, poster: `/zack/studio/attesa/${p}.webp` };
}
