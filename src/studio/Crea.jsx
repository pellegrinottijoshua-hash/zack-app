import { useEffect, useMemo, useRef, useState } from 'react';
import { api, usd } from './api.js';
import { campiDaSchema, valoriIniziali, parametriDaValori, mancanti, variante } from './campi.js';
import Campo from './Campo.jsx';
import Scheda from './Scheda.jsx';

const BOZZA = 'jayl.studio.bozza';
const GRUPPI = [
  ['image', 'Immagine'],
  ['video', 'Video'],
  ['audio', 'Audio'],
  ['altro', 'Altro'],
];

function leggiBozza() {
  try {
    return JSON.parse(localStorage.getItem(BOZZA) || 'null');
  } catch {
    return null;
  }
}

/** Cambiando modello si porta dietro ciò che il nuovo sa usare: il prompt, il formato, le reference. */
function travasa(vecchi, campi) {
  const v = valoriIniziali(campi);
  for (const c of campi) {
    const x = vecchi?.[c.nome];
    if (x === undefined || x === '' || (Array.isArray(x) && !x.length)) continue;
    if (c.tipo === 'scelta' && !c.opzioni.includes(x)) continue;
    if (c.tipo === 'numero' && ((c.min != null && x < c.min) || (c.max != null && x > c.max))) continue;
    if (c.tipo === 'media' && c.multiplo !== Array.isArray(x)) continue;
    v[c.nome] = x;
  }
  return v;
}

/** Dai parametri di un asset (Rifai) ai valori del modulo. */
function valoriDa(parametri, campi) {
  const v = valoriIniziali(campi);
  for (const c of campi) {
    if (!(c.nome in parametri)) continue;
    v[c.nome] = c.tipo === 'json' ? JSON.stringify(parametri[c.nome]) : parametri[c.nome];
  }
  return v;
}

export default function Crea({ catalogo, assets, onNuovo, bozza, onBozzaUsata, azioni, onVaiA }) {
  const visibili = useMemo(
    () => catalogo.modelli.filter((m) => catalogo.visibili.includes(m.id)),
    [catalogo.modelli, catalogo.visibili],
  );
  const salvata = useRef(leggiBozza());
  const [modelloId, setModelloId] = useState(() => salvata.current?.modello);
  const modello = visibili.find((m) => m.id === modelloId) ?? visibili[0];
  const campi = useMemo(() => (modello ? campiDaSchema(modello.schema) : []), [modello]);
  const [valori, setValori] = useState(() => travasa(salvata.current?.valori, campi));
  const [anteprime, setAnteprime] = useState({});
  const [stima, setStima] = useState({ stato: 'vuota' });
  const [invio, setInvio] = useState(false);
  const [erroreInvio, setErroreInvio] = useState('');
  const campiDi = useRef(campi);

  // Cambio di modello: si travasano i valori nel modulo nuovo.
  useEffect(() => {
    if (campiDi.current === campi) return;
    campiDi.current = campi;
    setValori((prima) => travasa(prima, campi));
  }, [campi]);

  // «Rifai» dalla galleria: stesso modello, stessi parametri.
  useEffect(() => {
    if (!bozza) return;
    const m = catalogo.modelli.find((x) => x.id === bozza.modello);
    if (m) {
      const nuovi = campiDaSchema(m.schema);
      campiDi.current = nuovi;
      setModelloId(m.id);
      setValori(valoriDa(bozza.parametri, nuovi));
    }
    onBozzaUsata();
  }, [bozza, catalogo.modelli, onBozzaUsata]);

  useEffect(() => {
    try {
      localStorage.setItem(BOZZA, JSON.stringify({ modello: modello?.id, valori }));
    } catch {
      /* archivio pieno: la bozza vale per questa visita */
    }
  }, [modello?.id, valori]);

  useEffect(
    () => () => {
      for (const a of Object.values(anteprime)) URL.revokeObjectURL(a.src);
    },
    // Le anteprime si revocano solo uscendo da Crea: servono finché il modulo c'è.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const mancano = mancanti(campi, valori);
  const lettura = useMemo(() => {
    try {
      return { parametri: parametriDaValori(campi, valori) };
    } catch (e) {
      return { errore: e.message };
    }
  }, [campi, valori]);
  const chiaveStima = modello && !lettura.errore ? `${modello.id} ${JSON.stringify(lettura.parametri)}` : '';

  // La stima è gratis ma è una chiamata: parte 600 ms dopo l'ultimo cambio.
  useEffect(() => {
    if (!modello || !catalogo.chiave) return setStima({ stato: 'vuota' });
    if (lettura.errore) return setStima({ stato: 'errore', messaggio: lettura.errore });
    if (mancano.length) return setStima({ stato: 'vuota' });
    let vivo = true;
    setStima({ stato: 'calcolo' });
    const t = setTimeout(() => {
      api
        .stima(modello.id, lettura.parametri)
        .then(({ usd: n }) => vivo && setStima({ stato: 'ok', usd: n }))
        .catch((e) => vivo && setStima({ stato: 'errore', messaggio: e.message }));
    }, 600);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
    // chiaveStima riassume modello e parametri
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chiaveStima, mancano.length, catalogo.chiave]);

  const pronto = catalogo.chiave && !invio && stima.stato === 'ok';

  async function genera() {
    if (!pronto) return;
    setInvio(true);
    setErroreInvio('');
    try {
      const r = await api.genera({
        modello: modello.id,
        parametri: lettura.parametri,
        prezzoStimato: stima.usd,
        chiaveIdem: crypto.randomUUID(),
      });
      onNuovo(r.asset);
    } catch (e) {
      setErroreInvio(e.message);
    } finally {
      setInvio(false);
    }
  }

  let motivo = '';
  if (!catalogo.chiave) motivo = 'Serve la chiave di Higgsfield: vedi sopra.';
  else if (erroreInvio) motivo = erroreInvio;
  else if (stima.stato === 'errore') motivo = stima.messaggio;
  else if (mancano.length) motivo = `Manca: ${mancano.join(', ')}.`;
  else if (stima.stato === 'calcolo') motivo = 'Chiedo il prezzo a Higgsfield…';
  else if (stima.stato === 'ok') motivo = 'Prezzo stimato da Higgsfield, addebitato sul saldo API. Se fallisce non si paga.';

  if (!modello) {
    return (
      <div className="st-vuoto">
        <img src="/zack/zack-disegna-360.webp" alt="" width="180" height="180" />
        <p>Nessun modello acceso.</p>
        <button type="button" className="st-link" onClick={() => onVaiA('modelli')}>
          Scegli i modelli
        </button>
      </div>
    );
  }

  const base = campi.filter((c) => !c.avanzato);
  const avanzati = campi.filter((c) => c.avanzato);
  const campo = (c) => (
    <Campo
      key={`${modello.id}:${c.nome}`}
      campo={c}
      valore={valori[c.nome]}
      onCambia={(x) => setValori((v) => ({ ...v, [c.nome]: x }))}
      anteprime={anteprime}
      onAnteprima={(url, src, nome) => setAnteprime((a) => ({ ...a, [url]: { src, nome } }))}
      onInvio={genera}
    />
  );
  const recenti = assets.slice(0, 12);

  return (
    <div className="st-crea">
      <form
        className="st-modulo"
        onSubmit={(e) => {
          e.preventDefault();
          genera();
        }}
      >
        <fieldset className="st-scelta-modello">
          <legend>Modello</legend>
          {GRUPPI.map(([tipo, nome]) => {
            const delTipo = visibili.filter((m) => m.tipo === tipo);
            if (!delTipo.length) return null;
            return (
              <div key={tipo} className="st-gruppo-modelli">
                <span className="st-gruppo-nome">{nome}</span>
                <div className="st-pastiglie">
                  {delTipo.map((m) => (
                    <label key={m.id} className="st-pastiglia st-pastiglia--modello">
                      <input type="radio" name="modello" checked={m.id === modello.id} onChange={() => setModelloId(m.id)} />
                      <span>
                        {m.nome}
                        {variante(m.id) && <small>{variante(m.id)}</small>}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </fieldset>

        {base.map(campo)}

        {avanzati.length > 0 && (
          <details className="st-avanzate">
            <summary>Avanzate ({avanzati.length})</summary>
            {avanzati.map(campo)}
          </details>
        )}

        <div className="st-invio">
          <button type="submit" className="st-genera" disabled={!pronto}>
            <span className="st-genera-parola">{invio ? 'Invio…' : 'Genera'}</span>
            <span className="st-genera-prezzo">{stima.stato === 'ok' ? usd(stima.usd) : stima.stato === 'calcolo' ? '…' : ''}</span>
          </button>
          <p className={`st-motivo${erroreInvio || stima.stato === 'errore' ? ' st-errore' : ''}`} role="status">
            {motivo}
          </p>
        </div>
      </form>

      <section className="st-recenti" aria-label="Ultimi asset">
        {recenti.length ? (
          <>
            <div className="st-griglia">
              {recenti.map((a) => (
                <Scheda key={a.id} asset={a} {...azioni} />
              ))}
            </div>
            {assets.length > recenti.length && (
              <button type="button" className="st-link" onClick={() => onVaiA('galleria')}>
                Tutta la galleria ({assets.length})
              </button>
            )}
          </>
        ) : (
          <div className="st-vuoto">
            <img src="/zack/zack-disegna-360.webp" alt="" width="220" height="220" />
            <p>Qui arrivano immagini e video appena Higgsfield li finisce. Restano anche sul disco, in library/generati.</p>
          </div>
        )}
      </section>
    </div>
  );
}
