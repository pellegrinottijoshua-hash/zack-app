import { useEffect, useRef, useState } from 'react';
import { fileUrl, usd } from './api.js';
import { attesaDi, voltoDi } from './zack.js';

const fermo = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** «16:9» → «16 / 9», per tenere il posto con la forma giusta mentre si aspetta. */
export function proporzione(asset) {
  const m = /^(\d+):(\d+)$/.exec(asset.parametri?.aspect_ratio ?? '');
  return m ? `${m[1]} / ${m[2]}` : '1 / 1';
}

/** Larghezza su altezza: serve al flusso per mettere ogni scheda nella colonna più corta. */
export function rapporto(asset) {
  const m = /^(\d+):(\d+)$/.exec(asset.parametri?.aspect_ratio ?? '');
  return m ? Number(m[1]) / Number(m[2]) : 1;
}

export function Trascorso({ da }) {
  const [ora, setOra] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setOra(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.round((ora - Date.parse(da)) / 1000));
  return <span className="st-trascorso">{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}</span>;
}

const maiuscola = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Mentre Higgsfield lavora: il personaggio del modello, in 3D, in loop. */
function Attesa({ asset }) {
  const v = voltoDi(asset.nomeModello);
  const { video, poster } = attesaDi(v.personaggio);
  const quante = Number(asset.parametri?.batch_size) > 1 ? ` · ×${asset.parametri.batch_size}` : '';
  return (
    <div className="st-tessera-attesa" style={{ aspectRatio: proporzione(asset) }}>
      {fermo() ? <img src={poster} alt="" /> : <video src={video} poster={poster} autoPlay muted loop playsInline aria-hidden="true" />}
      <p className="st-tessera-stato" role="status">
        <span className="st-punto" aria-hidden="true" />
        {asset.stato === 'in-coda' ? 'In coda' : `${maiuscola(v.nomePersonaggio)} ci lavora`}
        {quante} · <Trascorso da={asset.creatoIl} />
      </p>
    </div>
  );
}

/**
 * Una scheda del flusso: un file pronto, un'attesa, o il perché non c'è.
 * Un asset con quattro immagini dà quattro schede.
 */
export default function Scheda({ voce, indice = 0, onApri, onRifai, onElimina, onRiprova, onUsa }) {
  const { asset, file } = voce;
  const video = useRef(null);
  const v = voltoDi(asset.nomeModello);
  const stile = { '--ritardo': `${Math.min(indice, 14) * 35}ms` };

  if (!file) {
    const inAttesa = asset.stato === 'in-coda' || asset.stato === 'in-corso';
    return (
      <article className={`st-tessera st-tessera--${asset.stato}`} style={stile} aria-busy={inAttesa}>
        {inAttesa ? (
          <Attesa asset={asset} />
        ) : (
          <div className="st-tessera-vuota" style={{ aspectRatio: proporzione(asset) }}>
            <img className="st-tessera-occhi" src="/zack/studio/logo/occhi-nero-dispiaciuto.svg" alt="" />
            <p>{asset.stato === 'da-scaricare' ? 'Pronto su Higgsfield, non ancora qui.' : (asset.errore ?? 'Non riuscita.')}</p>
            <div className="st-tessera-bottoni">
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
        )}
        <p className="st-tessera-didascalia">
          <img src={v.immagine} alt="" width="20" height="20" />
          {asset.nomeModello}
        </p>
      </article>
    );
  }

  const src = fileUrl(file.nome);
  const assoluto = () => new URL(src, location.href).href;
  return (
    <article
      className="st-tessera st-tessera--pronto"
      style={stile}
      onMouseEnter={() => !fermo() && video.current?.play().catch(() => {})}
      onMouseLeave={() => {
        if (!video.current) return;
        video.current.pause();
        video.current.currentTime = 0.1;
      }}
    >
      <button
        type="button"
        className="st-tessera-media"
        onClick={() => onApri(voce)}
        draggable
        onDragStart={(e) => {
          // Si trascina nelle caselle di Crea: primo fotogramma, reference.
          e.dataTransfer.setData('text/uri-list', assoluto());
          e.dataTransfer.setData('text/plain', assoluto());
        }}
        aria-label={`Apri ${file.tipo === 'video' ? 'il video' : "l'immagine"}: ${asset.prompt || asset.nomeModello}`}
      >
        {file.tipo === 'video' ? (
          <video ref={video} src={`${src}#t=0.1`} muted loop playsInline preload="metadata" />
        ) : file.tipo === 'image' ? (
          <img src={src} alt="" loading="lazy" draggable="false" />
        ) : (
          <span className="st-tessera-file">{file.nome}</span>
        )}
        {file.tipo === 'video' && (
          <span className="st-bollino" aria-hidden="true">
            ▶ {asset.parametri?.duration ? `${asset.parametri.duration} s` : 'video'}
          </span>
        )}
      </button>
      <div className="st-tessera-velo">
        <p>
          <img src={v.immagine} alt="" width="22" height="22" />
          <span>{asset.nomeModello}</span>
          {asset.prezzoStimato != null && <strong>{usd(asset.prezzoStimato)}</strong>}
        </p>
        <div className="st-tessera-bottoni">
          <a href={src} download>
            Scarica
          </a>
          {file.tipo === 'image' && (
            <button type="button" onClick={() => onUsa(asset, file, 'anima')}>
              Anima
            </button>
          )}
          <button type="button" onClick={() => onRifai(asset)}>
            Rifai
          </button>
        </div>
      </div>
    </article>
  );
}
