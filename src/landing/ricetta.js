import { useCallback, useEffect, useState } from 'react';

/**
 * La ricetta del tasto Zack: i passi che lo scontorno fa da solo dopo aver
 * tolto il fondo (ingrandire, rimpicciolire, scaricare).
 *
 * Sta in `localStorage` sotto una chiave sola, così la home e lo studio
 * leggono la stessa scelta. Estratta da `Landing.jsx` il 2026-12-09, quando lo
 * scontorno è entrato anche nello studio.
 */
export const CHIAVE = 'jayl.zack.scontorna';

/**
 * Dalla pastiglia al passo scritto.
 *
 * Le pastiglie restano corte sullo schermo — `×4` sta in un ovale, non
 * `ridimensiona:x4` — ma sotto si scrive la parola intera.
 */
export const PASSO = {
  x4: 'ridimensiona:x4',
  x2: 'ridimensiona:x2',
  d2: 'ridimensiona:d2',
  d4: 'ridimensiona:d4',
  scarica: 'scarica',
};
const PASTIGLIA = Object.fromEntries(Object.entries(PASSO).map(([k, v]) => [v, k]));
const MISURE = ['x4', 'x2', 'd2', 'd4'];

/**
 * Legge la ricetta condivisa e tiene solo ciò che si sa mostrare. I passi
 * sconosciuti vanno **ignorati, non cancellati**: `commuta` li riscrive.
 */
export function leggiRicetta() {
  try {
    const v = JSON.parse(localStorage.getItem(CHIAVE) || '[]');
    if (!Array.isArray(v)) return [];
    return v.map((x) => PASTIGLIA[x]).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * La ricetta dopo aver acceso o spento `id`.
 *
 * Le quattro misure sono **radio, non caselle**: ×4 e :4 insieme farebbero
 * aspettare trenta secondi per tornare da dove si è partiti. `scarica` chiude
 * sempre la catena: scaricare a metà consegna un file che non è quello chiesto.
 */
export function prossimaRicetta(prima, id) {
  let dopo;
  if (prima.includes(id)) dopo = prima.filter((x) => x !== id);
  else if (MISURE.includes(id)) dopo = [...prima.filter((x) => !MISURE.includes(x)), id];
  else dopo = [...prima, id];
  return [...dopo.filter((x) => x !== 'scarica'), ...(dopo.includes('scarica') ? ['scarica'] : [])];
}

/** Scrive la ricetta DENTRO la catena salvata, lasciando i passi altrui. */
function salvaRicetta(dopo) {
  try {
    const esistente = JSON.parse(localStorage.getItem(CHIAVE) || '[]');
    const altrui = (Array.isArray(esistente) ? esistente : []).filter((x) => !PASTIGLIA[x]);
    const miei = dopo.map((x) => PASSO[x]).filter(Boolean);
    localStorage.setItem(CHIAVE, JSON.stringify([...altrui.filter((x) => x !== 'scarica'), ...miei]));
  } catch {
    /* archivio pieno o negato: la scelta vale per questa visita */
  }
}

/** `[ricetta, commuta]`: lo stato della ricetta, letto all'avvio e salvato a ogni cambio. */
export function useRicetta() {
  const [ricetta, setRicetta] = useState([]);
  useEffect(() => setRicetta(leggiRicetta()), []);
  const commuta = useCallback((id) => {
    setRicetta((prima) => {
      const dopo = prossimaRicetta(prima, id);
      salvaRicetta(dopo);
      return dopo;
    });
  }, []);
  return [ricetta, commuta];
}
