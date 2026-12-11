import { useState } from 'react';
import { api, fileUrl } from './api.js';
import Tendina from './Tendina.jsx';

const ACCETTA = { image: 'image/*', video: 'video/*', audio: 'audio/*', file: '.pdf,.docx,.xlsx,.pptx,.md' };
const NOME_MEDIA = { image: 'immagine', video: 'video', audio: 'audio', file: 'documento' };
const ESTENSIONI = { image: /\.(png|jpe?g|webp|gif)$/i, video: /\.(mp4|mov|webm)$/i, audio: /\.(mp3|wav)$/i };

/** Una descrizione utile; quella di serie del prompt non dice niente. */
const aiutoDi = (campo) => (campo.descrizione && !/write your prompt/i.test(campo.descrizione) ? campo.descrizione : '');

/** Il rettangolino del formato: si sceglie guardando la forma, non leggendo i numeri. */
export function Formato({ valore }) {
  const m = /^(\d+):(\d+)$/.exec(String(valore));
  if (!m) return <i className="st-formato st-formato--auto" aria-hidden="true" />;
  const [l, a] = [Number(m[1]), Number(m[2])];
  const scala = 16 / Math.max(l, a);
  return <i className="st-formato" style={{ width: l * scala, height: a * scala }} aria-hidden="true" />;
}

export const Freccia = () => (
  <svg className="st-freccia" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const Spunta = () => (
  <svg className="st-spunta" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path d="M3 7.5 6 10.5 11 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/* ─── le pillole: le regolazioni sotto il prompt ─────────────────────────── */

// Questi si capiscono dal valore («16:9», «720p», «5 s»): niente nome davanti.
const SOLO_VALORE = new Set(['aspect_ratio', 'resolution', 'duration', 'batch_size']);

function testoValore(campo, v) {
  if (v == null || v === '') return '—';
  if (campo.nome === 'duration') return `${v} s`;
  if (campo.nome === 'batch_size') return `×${v}`;
  return String(v);
}

/** Le scelte di un campo: l'elenco dello schema, o i numeri interi di un intervallo corto. */
function opzioniDi(campo) {
  if (campo.tipo === 'scelta') return campo.opzioni;
  if (campo.tipo === 'numero' && campo.passo === 1 && campo.min != null && campo.max != null && campo.max - campo.min <= 40) {
    return Array.from({ length: campo.max - campo.min + 1 }, (_, i) => campo.min + i);
  }
  return null;
}

/** Una regolazione compatta: formato, risoluzione, durata, audio… come le pillole di Higgsfield. */
export function Regolazione({ campo, valore, onCambia }) {
  const nudo = SOLO_VALORE.has(campo.nome);
  const opzioni = opzioniDi(campo);

  if (opzioni) {
    return (
      <Tendina
        className="st-pillola"
        etichetta={`${campo.etichetta}: ${testoValore(campo, valore)}`}
        bottone={
          <>
            {campo.nome === 'aspect_ratio' && <Formato valore={valore} />}
            {!nudo && <span className="st-pillola-nome">{campo.etichetta}</span>}
            <span>{testoValore(campo, valore)}</span>
            <Freccia />
          </>
        }
      >
        {(chiudi) => (
          <>
            <p className="st-tendina-titolo">{campo.etichetta}</p>
            <div className={opzioni.length > 8 ? 'st-voci st-voci--fitte' : 'st-voci'}>
              {opzioni.map((o) => (
                <button
                  key={String(o)}
                  type="button"
                  role="menuitemradio"
                  aria-checked={valore === o}
                  className="st-voce"
                  onClick={() => {
                    onCambia(o);
                    chiudi();
                  }}
                >
                  {campo.nome === 'aspect_ratio' && <Formato valore={o} />}
                  <span>{testoValore(campo, o)}</span>
                  {valore === o && <Spunta />}
                </button>
              ))}
            </div>
          </>
        )}
      </Tendina>
    );
  }

  if (campo.tipo === 'interruttore') {
    return (
      <button type="button" className="st-pillola st-pillola--interruttore" aria-pressed={Boolean(valore)} onClick={() => onCambia(!valore)}>
        <span className="st-spia" aria-hidden="true" />
        {campo.etichetta}
        <span className="st-pillola-stato">{valore ? 'sì' : 'no'}</span>
      </button>
    );
  }

  // Un numero libero (seed, pesi): un campo piccolo dentro la pillola.
  return (
    <label className="st-pillola st-pillola--numero">
      <span className="st-pillola-nome">{campo.etichetta}</span>
      <input
        type="number"
        min={campo.min ?? undefined}
        max={campo.max ?? undefined}
        step={campo.passo}
        value={valore ?? ''}
        onChange={(e) => onCambia(e.target.value === '' ? '' : Number(e.target.value))}
      />
    </label>
  );
}

/* ─── i caricamenti: primo fotogramma, reference ─────────────────────────── */

/**
 * Le caselle dei file. Si clicca, si trascina un file dal Finder, o si
 * trascina un asset dal flusso qui accanto: torna su Higgsfield da solo.
 */
export function Caricamento({ campo, valore, onCambia, anteprime, onAnteprima }) {
  const lista = campo.multiplo ? valore || [] : valore ? [valore] : [];
  const [inViaggio, setInViaggio] = useState(0);
  const [errore, setErrore] = useState('');
  const [sopra, setSopra] = useState(false);
  const posti = campo.multiplo ? (campo.massimo ?? 50) - lista.length : 1 - lista.length;

  const aggiungi = (nuovi) => onCambia(campo.multiplo ? [...lista, ...nuovi] : nuovi[0]);

  async function carica(files) {
    setErrore('');
    const scelti = [...files].slice(0, Math.max(0, posti));
    if (!scelti.length) return;
    setInViaggio((n) => n + scelti.length);
    const nuovi = [];
    for (const f of scelti) {
      try {
        const { url } = await api.carica(f);
        onAnteprima(url, URL.createObjectURL(f), f.name);
        nuovi.push(url);
      } catch (e) {
        setErrore(`${f.name}: ${e.message}`);
      } finally {
        setInViaggio((n) => n - 1);
      }
    }
    if (nuovi.length) aggiungi(nuovi);
  }

  /** Un asset trascinato dal flusso: porta con sé l'indirizzo del file locale. */
  async function daGalleria(testo) {
    const m = /\/api\/hf\/file\/([\w.-]+)/.exec(testo ?? '');
    if (!m) return false;
    const nome = m[1];
    if (ESTENSIONI[campo.media] && !ESTENSIONI[campo.media].test(nome)) {
      setErrore(`Qui va ${campo.media === 'image' ? "un'immagine" : `un ${NOME_MEDIA[campo.media]}`}.`);
      return true;
    }
    if (posti <= 0) return true;
    setErrore('');
    setInViaggio((n) => n + 1);
    try {
      const { url } = await api.riusa(nome);
      onAnteprima(url, fileUrl(nome), nome);
      aggiungi([url]);
    } catch (e) {
      setErrore(e.message);
    } finally {
      setInViaggio((n) => n - 1);
    }
    return true;
  }

  const togli = (url) => onCambia(campo.multiplo ? lista.filter((u) => u !== url) : '');
  const parola = NOME_MEDIA[campo.media];

  return (
    <div className={`st-slot${campo.multiplo ? ' st-slot--tanti' : ''}`}>
      <p className="st-slot-nome" id={`etichetta-${campo.nome}`}>
        {campo.etichetta}
        <span>{campo.obbligatorio ? ' · serve' : ' · facoltativo'}</span>
      </p>
      <ul className="st-slot-lista" aria-labelledby={`etichetta-${campo.nome}`}>
        {lista.map((url, i) => {
          const a = anteprime[url];
          const src = a?.src ?? url;
          return (
            <li key={`${url}-${i}`} className="st-slot-pieno">
              {campo.media === 'image' ? (
                <img src={src} alt={a?.nome ?? `${parola} ${i + 1}`} />
              ) : campo.media === 'video' ? (
                <video src={src} muted playsInline preload="metadata" aria-label={a?.nome ?? parola} />
              ) : (
                <span className="st-caricato-nome">{a?.nome ?? url.split('/').pop()}</span>
              )}
              <button type="button" className="st-togli" onClick={() => togli(url)} aria-label={`Togli ${a?.nome ?? parola}`}>
                ×
              </button>
            </li>
          );
        })}
        {posti > 0 && (
          <li>
            <label
              className={`st-slot-piu${sopra ? ' st-slot-piu--sopra' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setSopra(true);
              }}
              onDragLeave={() => setSopra(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setSopra(false);
                if (e.dataTransfer.files.length) return carica(e.dataTransfer.files);
                await daGalleria(e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain'));
              }}
            >
              <input
                type="file"
                accept={ACCETTA[campo.media]}
                multiple={campo.multiplo}
                onChange={(e) => {
                  carica(e.target.files);
                  e.target.value = '';
                }}
              />
              <span className="st-piu" aria-hidden="true">
                +
              </span>
              <span>{inViaggio > 0 ? 'Carico…' : campo.multiplo && lista.length ? 'Aggiungi' : `Aggiungi ${parola}`}</span>
            </label>
          </li>
        )}
      </ul>
      {campo.multiplo && campo.massimo && lista.length > 0 && (
        <p className="st-aiuto">
          {lista.length} di {campo.massimo}
        </p>
      )}
      {errore && <p className="st-errore">{errore}</p>}
    </div>
  );
}

/* ─── il campo intero, per le impostazioni avanzate ──────────────────────── */

function Scelta({ campo, valore, onCambia }) {
  return (
    <select id={`campo-${campo.nome}`} value={valore == null ? '' : String(valore)} onChange={(e) => onCambia(e.target.selectedIndex ? campo.opzioni[e.target.selectedIndex - 1] : undefined)}>
      <option value="">—</option>
      {campo.opzioni.map((o) => (
        <option key={String(o)} value={String(o)}>
          {String(o)}
        </option>
      ))}
    </select>
  );
}

export default function Campo({ campo, valore, onCambia, anteprime, onAnteprima }) {
  if (campo.tipo === 'media') {
    return <Caricamento campo={campo} valore={valore} onCambia={onCambia} anteprime={anteprime} onAnteprima={onAnteprima} />;
  }
  const aiuto = aiutoDi(campo);
  const id = `campo-${campo.nome}`;
  let controllo;
  if (campo.tipo === 'testo') {
    controllo = campo.lungo ? (
      <textarea id={id} rows={3} value={valore ?? ''} maxLength={campo.massimo ?? undefined} onChange={(e) => onCambia(e.target.value)} />
    ) : (
      <input id={id} type="text" value={valore ?? ''} onChange={(e) => onCambia(e.target.value)} />
    );
  } else if (campo.tipo === 'scelta') {
    controllo = <Scelta campo={campo} valore={valore} onCambia={onCambia} />;
  } else if (campo.tipo === 'numero') {
    controllo = (
      <input
        id={id}
        type="number"
        min={campo.min ?? undefined}
        max={campo.max ?? undefined}
        step={campo.passo}
        value={valore ?? ''}
        onChange={(e) => onCambia(e.target.value === '' ? '' : Number(e.target.value))}
      />
    );
  } else if (campo.tipo === 'interruttore') {
    controllo = (
      <label className="st-interruttore">
        <input id={id} type="checkbox" role="switch" checked={Boolean(valore)} onChange={(e) => onCambia(e.target.checked)} />
        <span>{valore ? 'Sì' : 'No'}</span>
      </label>
    );
  } else {
    controllo = <textarea id={id} className="st-json" rows={3} value={valore ?? ''} onChange={(e) => onCambia(e.target.value)} placeholder="JSON" />;
  }

  return (
    <div className={`st-campo st-campo--${campo.tipo}`}>
      <label className="st-etichetta" htmlFor={id}>
        {campo.etichetta}
        {campo.obbligatorio && <span className="st-obbligo"> · serve</span>}
      </label>
      {controllo}
      {aiuto && <p className="st-aiuto">{aiuto}</p>}
    </div>
  );
}
