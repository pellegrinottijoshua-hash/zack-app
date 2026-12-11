import { useEffect, useRef, useState } from 'react';
import { fileUrl, usd } from './api.js';
import { etichettaModo, variante } from './campi.js';
import { voltoDi } from './zack.js';

const DETTAGLI = [
  ['aspect_ratio', 'Formato'],
  ['resolution', 'Risoluzione'],
  ['duration', 'Durata', (v) => `${v} s`],
  ['batch_size', 'Quante'],
  ['quality', 'Qualità'],
  ['generate_audio', 'Audio', (v) => (v ? 'sì' : 'no')],
  ['seed', 'Seed'],
];

/** Un asset a tutto schermo: il file grande, cosa l'ha fatto, e cosa farne. */
export default function Visore({ voci, chiave, onChiudi, onSposta, onRifai, onElimina, onUsa }) {
  const dialogo = useRef(null);
  const [copiato, setCopiato] = useState(false);
  const [lavoro, setLavoro] = useState('');
  const indice = voci.findIndex((x) => x.chiave === chiave);
  const voce = voci[indice];

  useEffect(() => {
    const d = dialogo.current;
    if (!d.open) d.showModal();
  }, []);

  useEffect(() => {
    if (!voce) onChiudi();
  }, [voce, onChiudi]);

  useEffect(() => {
    const tasti = (e) => {
      if (e.target.closest?.('input, textarea')) return;
      if (e.key === 'ArrowLeft') onSposta(-1);
      if (e.key === 'ArrowRight') onSposta(1);
    };
    window.addEventListener('keydown', tasti);
    return () => window.removeEventListener('keydown', tasti);
  }, [onSposta]);

  if (!voce) return null;
  const { asset, file } = voce;
  const src = fileUrl(file.nome);
  const v = voltoDi(asset.nomeModello);
  const modo = variante(asset.modello) ? etichettaModo(asset.modello) : '';
  const data = new Date(asset.creatoIl).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  async function usa(scopo) {
    setLavoro(scopo);
    try {
      if (await onUsa(asset, file, scopo)) dialogo.current?.close();
    } finally {
      setLavoro('');
    }
  }

  return (
    <dialog
      ref={dialogo}
      className="st-visore"
      aria-label={asset.prompt || asset.nomeModello}
      onClose={onChiudi}
      onClick={(e) => e.target === dialogo.current && dialogo.current.close()}
    >
      <div className="st-visore-media">
        {file.tipo === 'video' ? (
          <video key={src} src={src} controls autoPlay loop playsInline />
        ) : (
          <img key={src} src={src} alt={asset.prompt || asset.nomeModello} />
        )}
        {voci.length > 1 && (
          <>
            <button type="button" className="st-visore-freccia st-visore-freccia--prima" onClick={() => onSposta(-1)} aria-label="Precedente">
              ‹
            </button>
            <button type="button" className="st-visore-freccia st-visore-freccia--dopo" onClick={() => onSposta(1)} aria-label="Successivo">
              ›
            </button>
          </>
        )}
      </div>

      <aside className="st-visore-info">
        <header>
          <img src={v.immagine} alt="" width="52" height="52" />
          <p>
            <strong>{asset.nomeModello}</strong>
            {modo && <span>{modo}</span>}
          </p>
          <button type="button" className="st-chiudi" onClick={() => dialogo.current.close()} aria-label="Chiudi">
            ×
          </button>
        </header>

        {asset.prompt && (
          <section className="st-visore-prompt">
            <p>{asset.prompt}</p>
            <button
              type="button"
              className="st-link"
              onClick={async () => {
                await navigator.clipboard?.writeText(asset.prompt);
                setCopiato(true);
                setTimeout(() => setCopiato(false), 1500);
              }}
            >
              {copiato ? 'Copiato ✓' : 'Copia il prompt'}
            </button>
          </section>
        )}

        <dl className="st-visore-dati">
          {DETTAGLI.filter(([k]) => asset.parametri?.[k] != null).map(([k, nome, f]) => (
            <div key={k}>
              <dt>{nome}</dt>
              <dd>{f ? f(asset.parametri[k]) : String(asset.parametri[k])}</dd>
            </div>
          ))}
          {asset.prezzoStimato != null && (
            <div>
              <dt>Costo</dt>
              <dd className="st-oro">{usd(asset.prezzoStimato)}</dd>
            </div>
          )}
          <div>
            <dt>Creato</dt>
            <dd>{data}</dd>
          </div>
        </dl>

        <div className="st-visore-azioni">
          <a className="st-bottone st-bottone--pieno" href={src} download>
            Scarica
          </a>
          {file.tipo === 'image' && (
            <button type="button" className="st-bottone" onClick={() => usa('anima')} disabled={Boolean(lavoro)}>
              {lavoro === 'anima' ? 'Preparo…' : 'Anima in video'}
            </button>
          )}
          {file.tipo === 'image' && (
            <button type="button" className="st-bottone" onClick={() => usa('reference')} disabled={Boolean(lavoro)}>
              {lavoro === 'reference' ? 'Preparo…' : 'Usa come reference'}
            </button>
          )}
          <button
            type="button"
            className="st-bottone"
            onClick={() => {
              onRifai(asset);
              dialogo.current.close();
            }}
          >
            Rifai con gli stessi parametri
          </button>
          <button type="button" className="st-link st-link--piano" onClick={() => onElimina(asset)}>
            Elimina
          </button>
        </div>

        {voci.length > 1 && (
          <p className="st-aiuto">
            {indice + 1} di {voci.length} · frecce ← → per scorrere
          </p>
        )}
      </aside>
    </dialog>
  );
}
