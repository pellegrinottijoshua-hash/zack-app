import { useEffect, useState } from 'react';
import { fileUrl, usd } from './api.js';
import { variante } from './campi.js';

const ATTESA = { 'in-coda': 'In coda su Higgsfield', 'in-corso': 'In lavorazione' };

/** «16:9» → 16/9, per tenere il posto con la forma giusta mentre si aspetta. */
function proporzione(asset) {
  const m = /^(\d+):(\d+)$/.exec(asset.parametri?.aspect_ratio ?? '');
  return m ? `${m[1]} / ${m[2]}` : '1 / 1';
}

function Trascorso({ da }) {
  const [ora, setOra] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setOra(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.round((ora - Date.parse(da)) / 1000));
  return <span className="st-trascorso">{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}</span>;
}

function Media({ file, asset }) {
  const src = fileUrl(file.nome);
  if (file.tipo === 'video') return <video src={src} controls playsInline preload="metadata" />;
  if (file.tipo === 'audio') return <audio src={src} controls preload="metadata" />;
  if (file.tipo === 'image') {
    return (
      <a href={src} target="_blank" rel="noreferrer">
        <img src={src} alt={asset.prompt || asset.nomeModello} loading="lazy" />
      </a>
    );
  }
  return (
    <a href={src} download>
      {file.nome}
    </a>
  );
}

/** Un asset: l'attesa, il risultato o il perché non c'è. */
export default function Scheda({ asset, onRifai, onElimina, onRiprova }) {
  const inAttesa = asset.stato === 'in-coda' || asset.stato === 'in-corso';
  const data = new Date(asset.creatoIl).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <article className={`st-scheda st-scheda--${asset.stato}`} aria-busy={inAttesa}>
      {asset.stato === 'pronto' ? (
        <div className={`st-scheda-media${asset.file.length > 1 ? ' st-scheda-media--tante' : ''}`}>
          {asset.file.map((f) => (
            <Media key={f.nome} file={f} asset={asset} />
          ))}
        </div>
      ) : (
        <div className="st-scheda-vuota" style={{ aspectRatio: proporzione(asset) }}>
          {inAttesa ? (
            <p>
              <span className="st-punto" aria-hidden="true" />
              {ATTESA[asset.stato]} · <Trascorso da={asset.creatoIl} />
            </p>
          ) : (
            <p>{asset.stato === 'da-scaricare' ? 'Pronto su Higgsfield, non ancora qui' : 'Non riuscita'}</p>
          )}
        </div>
      )}
      <div className="st-scheda-testo">
        <p className="st-scheda-modello">
          {asset.nomeModello} <span>{variante(asset.modello)}</span>
        </p>
        {asset.prompt && (
          <p className="st-scheda-prompt" title={asset.prompt}>
            {asset.prompt}
          </p>
        )}
        <p className="st-scheda-meta">
          <time dateTime={asset.creatoIl}>{data}</time>
          {asset.prezzoStimato != null && asset.stato !== 'fallito' && <span>{usd(asset.prezzoStimato)}</span>}
        </p>
        {asset.errore && <p className="st-errore">{asset.errore}</p>}
        <div className="st-azioni">
          {asset.stato === 'pronto' &&
            asset.file.map((f, i) => (
              <a key={f.nome} href={fileUrl(f.nome)} download>
                {asset.file.length > 1 ? `Scarica ${i + 1}` : 'Scarica'}
              </a>
            ))}
          {asset.stato === 'da-scaricare' && (
            <button type="button" onClick={() => onRiprova(asset)}>
              Riprova a scaricare
            </button>
          )}
          <button type="button" onClick={() => onRifai(asset)}>
            Rifai
          </button>
          {!inAttesa && (
            <button type="button" onClick={() => onElimina(asset)}>
              Elimina
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
