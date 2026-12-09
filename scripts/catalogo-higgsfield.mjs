#!/usr/bin/env node
/**
 * Rifà `server/higgsfield/catalogo.json` dalle pagine pubbliche di Higgsfield.
 *
 *   npm run catalogo
 *
 * Non serve la chiave e non costa niente: legge la vetrina della console, la
 * pagina di ogni modello (per trovarne le varianti) e la sua `llms.txt` (per lo
 * schema). Si rilancia quando escono modelli nuovi.
 */
import { writeFile } from 'node:fs/promises';
import { estraiScheda, famiglieDa, variantiDa } from '../server/higgsfield/catalogo.js';

const CONSOLE = 'https://console.higgsfield.ai';
const DASH = 'https://dash.higgsfield.ai';
const USCITA = new URL('../server/higgsfield/catalogo.json', import.meta.url);

async function testo(url) {
  const res = await fetch(url, { redirect: 'follow' });
  return res.ok ? res.text() : null;
}

const famiglie = famiglieDa((await testo(CONSOLE)) || '');
if (!famiglie.length) {
  console.error('La vetrina della console non elenca modelli: la pagina è cambiata?');
  process.exit(1);
}

const candidati = new Set(famiglie);
for (const id of famiglie) {
  const html = await testo(`${CONSOLE}/models/${id}/playground`);
  if (html) for (const v of variantiDa(html, id)) candidati.add(v);
}

const modelli = [];
const saltati = [];
for (const id of candidati) {
  const scheda = estraiScheda((await testo(`${DASH}/models/${id}/llms.txt`)) || '');
  if (scheda) modelli.push(scheda);
  else saltati.push(id);
}

const ORDINE = { image: 0, video: 1, audio: 2, altro: 3 };
modelli.sort((a, b) => ORDINE[a.tipo] - ORDINE[b.tipo] || a.nome.localeCompare(b.nome) || a.id.localeCompare(b.id));

await writeFile(USCITA, `${JSON.stringify({ aggiornato: new Date().toISOString(), modelli }, null, 2)}\n`);
console.log(`${modelli.length} modelli scritti in server/higgsfield/catalogo.json`);
if (saltati.length) console.log(`Senza schema, saltati: ${saltati.join(', ')}`);
