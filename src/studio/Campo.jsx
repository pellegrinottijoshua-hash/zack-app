import { useState } from 'react';
import { api } from './api.js';

const ACCETTA = { image: 'image/*', video: 'video/*', audio: 'audio/*', file: '.pdf,.docx,.xlsx,.pptx,.md' };
const NOME_MEDIA = { image: 'immagine', video: 'video', audio: 'audio', file: 'documento' };
const NOME_MEDIA_PLURALE = { image: 'immagini', video: 'video', audio: 'audio', file: 'documenti' };

/** Una descrizione utile; quella di serie del prompt non dice niente. */
const aiutoDi = (campo) => (campo.descrizione && !/write your prompt/i.test(campo.descrizione) ? campo.descrizione : '');

/** Il rettangolino del formato: si sceglie guardando la forma, non leggendo i numeri. */
function Formato({ valore }) {
  const m = /^(\d+):(\d+)$/.exec(String(valore));
  if (!m) return null;
  const [l, a] = [Number(m[1]), Number(m[2])];
  const scala = 14 / Math.max(l, a);
  return <i className="st-formato" style={{ width: l * scala, height: a * scala }} aria-hidden="true" />;
}

function Scelta({ campo, valore, onCambia }) {
  const corte = campo.opzioni.length <= 8 && campo.opzioni.every((o) => String(o).length <= 12);
  if (!corte) {
    return (
      <select id={`campo-${campo.nome}`} value={valore ?? ''} onChange={(e) => onCambia(campo.opzioni[e.target.selectedIndex - 1])}>
        <option value="">—</option>
        {campo.opzioni.map((o) => (
          <option key={String(o)} value={String(o)}>
            {String(o)}
          </option>
        ))}
      </select>
    );
  }
  return (
    <div className="st-pastiglie" role="radiogroup" aria-labelledby={`etichetta-${campo.nome}`}>
      {campo.opzioni.map((o) => (
        <label key={String(o)} className="st-pastiglia">
          <input type="radio" name={campo.nome} checked={valore === o} onChange={() => onCambia(o)} />
          <span>
            <Formato valore={o} />
            {String(o)}
          </span>
        </label>
      ))}
    </div>
  );
}

function Numero({ campo, valore, onCambia }) {
  const cursore = campo.passo === 1 && campo.min != null && campo.max != null && campo.max - campo.min <= 60;
  return (
    <div className="st-numero">
      {cursore && (
        <input
          type="range"
          min={campo.min}
          max={campo.max}
          step={1}
          value={valore ?? campo.min}
          onChange={(e) => onCambia(Number(e.target.value))}
          aria-label={campo.etichetta}
        />
      )}
      <input
        id={`campo-${campo.nome}`}
        type="number"
        min={campo.min ?? undefined}
        max={campo.max ?? undefined}
        step={campo.passo}
        value={valore ?? ''}
        onChange={(e) => onCambia(e.target.value === '' ? '' : Number(e.target.value))}
      />
      {!cursore && campo.min != null && campo.max != null && (
        <span className="st-aiuto">
          {campo.min}–{campo.max}
        </span>
      )}
    </div>
  );
}

function Caricamento({ campo, valore, onCambia, anteprime, onAnteprima }) {
  const lista = campo.multiplo ? valore || [] : valore ? [valore] : [];
  const [inViaggio, setInViaggio] = useState(0);
  const [errore, setErrore] = useState('');
  const posti = campo.multiplo ? (campo.massimo ?? 50) - lista.length : 1 - lista.length;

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
    if (nuovi.length) onCambia(campo.multiplo ? [...lista, ...nuovi] : nuovi[0]);
  }

  const togli = (url) => onCambia(campo.multiplo ? lista.filter((u) => u !== url) : '');
  const parola = campo.multiplo ? NOME_MEDIA_PLURALE[campo.media] : NOME_MEDIA[campo.media];

  return (
    <div className="st-carica">
      {lista.length > 0 && (
        <ul className="st-caricati">
          {lista.map((url, i) => {
            const a = anteprime[url];
            const src = a?.src ?? url;
            return (
              <li key={url}>
                {campo.media === 'image' ? (
                  <img src={src} alt={a?.nome ?? `${NOME_MEDIA.image} ${i + 1}`} />
                ) : campo.media === 'video' ? (
                  <video src={src} muted playsInline preload="metadata" aria-label={a?.nome ?? 'video'} />
                ) : (
                  <span className="st-caricato-nome">{a?.nome ?? url.split('/').pop()}</span>
                )}
                <button type="button" className="st-togli" onClick={() => togli(url)} aria-label={`Togli ${a?.nome ?? parola}`}>
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {posti > 0 && (
        <label
          className="st-zona"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            carica(e.dataTransfer.files);
          }}
        >
          <input
            id={`campo-${campo.nome}`}
            type="file"
            accept={ACCETTA[campo.media]}
            multiple={campo.multiplo}
            onChange={(e) => {
              carica(e.target.files);
              e.target.value = '';
            }}
          />
          <span>
            {inViaggio > 0
              ? `Carico ${inViaggio}…`
              : campo.multiplo
                ? `Trascina qui ${parola} o scegli i file`
                : `Trascina qui ${campo.media === 'image' ? "un'" : 'un '}${parola} o scegli il file`}
          </span>
          {campo.multiplo && campo.massimo && <span className="st-aiuto">fino a {campo.massimo}</span>}
        </label>
      )}
      {errore && <p className="st-errore">{errore}</p>}
    </div>
  );
}

export default function Campo({ campo, valore, onCambia, anteprime, onAnteprima, onInvio }) {
  const aiuto = aiutoDi(campo);
  const id = `campo-${campo.nome}`;
  let controllo;
  if (campo.tipo === 'testo') {
    controllo = campo.lungo ? (
      <textarea
        id={id}
        rows={campo.nome === 'prompt' ? 6 : 3}
        value={valore ?? ''}
        maxLength={campo.massimo ?? undefined}
        onChange={(e) => onCambia(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onInvio?.();
        }}
        placeholder={campo.nome === 'prompt' ? 'Cosa vuoi vedere?' : undefined}
      />
    ) : (
      <input id={id} type="text" value={valore ?? ''} onChange={(e) => onCambia(e.target.value)} />
    );
  } else if (campo.tipo === 'scelta') {
    controllo = <Scelta campo={campo} valore={valore} onCambia={onCambia} />;
  } else if (campo.tipo === 'numero') {
    controllo = <Numero campo={campo} valore={valore} onCambia={onCambia} />;
  } else if (campo.tipo === 'interruttore') {
    controllo = (
      <label className="st-interruttore">
        <input id={id} type="checkbox" role="switch" checked={Boolean(valore)} onChange={(e) => onCambia(e.target.checked)} />
        <span>{valore ? 'Sì' : 'No'}</span>
      </label>
    );
  } else if (campo.tipo === 'media') {
    controllo = <Caricamento campo={campo} valore={valore} onCambia={onCambia} anteprime={anteprime} onAnteprima={onAnteprima} />;
  } else {
    controllo = (
      <textarea id={id} className="st-json" rows={3} value={valore ?? ''} onChange={(e) => onCambia(e.target.value)} placeholder="JSON" />
    );
  }

  return (
    <div className={`st-campo st-campo--${campo.tipo}`}>
      <label className="st-etichetta" id={`etichetta-${campo.nome}`} htmlFor={campo.tipo === 'scelta' ? undefined : id}>
        {campo.etichetta}
        {campo.obbligatorio && <span className="st-obbligo"> · obbligatorio</span>}
      </label>
      {controllo}
      {aiuto && <p className="st-aiuto">{aiuto}</p>}
    </div>
  );
}
