import { useEffect, useMemo, useRef, useState } from 'react';
import { api, usd } from './api.js';
import {
  campiDaSchema,
  valoriIniziali,
  parametriDaValori,
  mancanti,
  famiglie as famiglieDa,
  etichettaModo,
  prezzoBreve,
  postoPerImmagine,
} from './campi.js';
import Campo, { Caricamento, Regolazione, Freccia, Spunta } from './Campo.jsx';
import Tendina from './Tendina.jsx';
import Flusso from './Flusso.jsx';
import { voltoDi } from './zack.js';

const BOZZA = 'jayl.studio.bozza';
const TIPI = [
  ['image', 'Immagine'],
  ['video', 'Video'],
  ['audio', 'Audio'],
  ['altro', 'Altro'],
];
const SEGNAPOSTO = {
  video: 'Descrivi la scena: chi c’è, cosa fa, come si muove la camera…',
  image: 'Descrivi l’immagine: soggetto, luce, inquadratura, colori…',
};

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

const coda = (id) => id.slice(id.lastIndexOf('/') + 1);

/** Il modello scelto: il volto del suo personaggio, il nome, il listino. Si apre l'elenco. */
function SceltaModello({ famiglie, famiglia, modello, onScegli, onGestisci }) {
  const v = voltoDi(famiglia.nome);
  return (
    <Tendina
      larga
      className="st-modello"
      etichetta={`Modello: ${famiglia.nome}. Cambia modello`}
      bottone={
        <>
          <img className="st-volto" src={v.immagine} alt="" width="56" height="56" />
          <span className="st-modello-testo">
            <small>Modello</small>
            <strong>{famiglia.nome}</strong>
            <span>{prezzoBreve(modello.prezzo)}</span>
          </span>
          <Freccia />
        </>
      }
    >
      {(chiudi) => (
        <>
          <p className="st-tendina-titolo">Scegli il modello</p>
          <div className="st-modelli-lista">
            {famiglie.map((f) => {
              const vf = voltoDi(f.nome);
              const scelta = f.chiave === famiglia.chiave;
              return (
                <button
                  key={f.chiave}
                  type="button"
                  role="menuitemradio"
                  aria-checked={scelta}
                  className="st-modello-voce"
                  onClick={() => {
                    // Stessa modalità se il nuovo ce l'ha: da immagine resta da immagine.
                    onScegli((f.modi.find((m) => coda(m.id) === coda(modello.id)) ?? f.modi[0]).id);
                    chiudi();
                  }}
                >
                  <img src={vf.immagine} alt="" width="52" height="52" />
                  <span>
                    <strong>{f.nome}</strong>
                    <small>{f.descrizione}</small>
                    <em>{prezzoBreve(f.modi[0].prezzo)}</em>
                  </span>
                  {scelta && <Spunta />}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="st-tendina-piede"
            onClick={() => {
              chiudi();
              onGestisci();
            }}
          >
            Scegli quali modelli vedere →
          </button>
        </>
      )}
    </Tendina>
  );
}

export default function Crea({ catalogo, assets, onNuovo, bozza, onBozzaUsata, azioni, onVaiA, onSopraGenera }) {
  const tutte = useMemo(() => famiglieDa(catalogo.modelli), [catalogo.modelli]);
  const salvata = useRef(leggiBozza());
  const [modelloId, setModelloId] = useState(() => salvata.current?.modello);
  const [ultimi, setUltimi] = useState(() => salvata.current?.ultimi ?? {});
  // «Rifai» di un modello spento: la sua famiglia resta finché non se ne sceglie un'altra.
  const [ospite, setOspite] = useState(null);
  const accese = useMemo(() => {
    const v = new Set(catalogo.visibili);
    return tutte.filter((f) => f.chiave === ospite || f.modi.some((m) => v.has(m.id)));
  }, [tutte, catalogo.visibili, ospite]);

  const famiglia = accese.find((f) => f.modi.some((m) => m.id === modelloId)) ?? accese[0];
  const modello = famiglia?.modi.find((m) => m.id === modelloId) ?? famiglia?.modi[0];
  const campi = useMemo(() => (modello ? campiDaSchema(modello.schema) : []), [modello]);
  const [valori, setValori] = useState(() => travasa(salvata.current?.valori, campi));
  const [anteprime, setAnteprime] = useState({});
  const [stima, setStima] = useState({ stato: 'vuota' });
  const [invio, setInvio] = useState(false);
  const [avviso, setAvviso] = useState('');
  const campiDi = useRef(campi);

  function scegliModello(id) {
    const f = tutte.find((x) => x.modi.some((m) => m.id === id));
    if (f && f.chiave !== ospite) setOspite(null);
    setModelloId(id);
    if (f) setUltimi((u) => ({ ...u, [f.tipo]: id }));
    setAvviso('');
  }

  function scegliTipo(t) {
    const f = accese.find((x) => x.tipo === t && x.modi.some((m) => m.id === ultimi[t])) ?? accese.find((x) => x.tipo === t);
    if (f) scegliModello(f.modi.some((m) => m.id === ultimi[t]) ? ultimi[t] : f.modi[0].id);
  }

  // Cambio di modello: si travasano i valori nel modulo nuovo.
  useEffect(() => {
    if (campiDi.current === campi) return;
    campiDi.current = campi;
    setValori((prima) => travasa(prima, campi));
  }, [campi]);

  /** Mette un modello e i suoi valori insieme, senza che il travaso li rifaccia. */
  function porta(m, valoriNuovi) {
    const nuovi = campiDaSchema(m.schema);
    campiDi.current = nuovi;
    scegliModello(m.id);
    setValori(valoriNuovi(nuovi));
  }

  // Dalla galleria: «Rifai» (stesso modello, stessi parametri) o un'immagine da usare.
  useEffect(() => {
    if (!bozza) return;
    onBozzaUsata();
    if (bozza.modello) {
      const f = tutte.find((x) => x.modi.some((m) => m.id === bozza.modello));
      const m = f?.modi.find((x) => x.id === bozza.modello);
      if (!m) return setAvviso('Quel modello non è più nel catalogo.');
      if (!catalogo.visibili.includes(m.id)) setOspite(f.chiave);
      porta(m, (nuovi) => valoriDa(bozza.parametri, nuovi));
      return;
    }
    if (!bozza.immagine) return;
    const { url, src, nome } = bozza.immagine;
    setAnteprime((a) => ({ ...a, [url]: { src, nome } }));
    const inserisci = (m, posto) =>
      porta(m, (nuovi) => {
        const v = travasa(valori, nuovi);
        v[posto.nome] = posto.multiplo ? [...(Array.isArray(v[posto.nome]) ? v[posto.nome] : []), url] : url;
        return v;
      });

    if (bozza.scopo === 'anima') {
      // Un modello video che parte da un'immagine: quello usato l'ultima volta, se sa farlo.
      const video = accese.filter((f) => f.tipo === 'video');
      const ultima = video.find((f) => f.modi.some((m) => m.id === ultimi.video));
      for (const f of [ultima, ...video].filter(Boolean)) {
        const m = f.modi.find((x) => coda(x.id) === 'image-to-video');
        const posto = m && postoPerImmagine(campiDaSchema(m.schema), 'anima');
        if (posto) return inserisci(m, posto);
      }
      return setAvviso('Nessun modello video acceso parte da un’immagine: accendine uno in Modelli.');
    }
    // Reference: nel modello di adesso se ha dove metterla, se no in una modalità vicina.
    const qui = postoPerImmagine(campi, 'reference');
    if (qui) return inserisci(modello, qui);
    const vicini = [famiglia, ...accese.filter((f) => f.tipo === famiglia?.tipo), ...accese].filter(Boolean);
    for (const f of vicini) {
      for (const m of f.modi) {
        const posto = postoPerImmagine(campiDaSchema(m.schema), 'reference');
        if (posto) return inserisci(m, posto);
      }
    }
    setAvviso('Nessun modello acceso accetta un’immagine.');
    // Si reagisce solo alla bozza nuova: il resto è lo stato di quel momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bozza]);

  useEffect(() => {
    try {
      localStorage.setItem(BOZZA, JSON.stringify({ modello: modello?.id, valori, ultimi }));
    } catch {
      /* archivio pieno: la bozza vale per questa visita */
    }
  }, [modello?.id, valori, ultimi]);

  useEffect(
    () => () => {
      for (const a of Object.values(anteprime)) if (a.src.startsWith('blob:')) URL.revokeObjectURL(a.src);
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

  // La stima è gratis ma è una chiamata: parte 500 ms dopo l'ultimo cambio.
  useEffect(() => {
    if (!modello || !catalogo.chiave) return setStima({ stato: 'vuota' });
    if (lettura.errore) return setStima({ stato: 'errore', messaggio: lettura.errore });
    if (mancano.length) return setStima({ stato: 'vuota' });
    let vivo = true;
    setStima((s) => ({ ...s, stato: 'calcolo' }));
    const t = setTimeout(() => {
      api
        .stima(modello.id, lettura.parametri)
        .then((r) => vivo && setStima({ stato: 'ok', usd: r.usd, listino: r.listino }))
        .catch((e) => vivo && setStima({ stato: 'errore', messaggio: e.message }));
    }, 500);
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
    setAvviso('');
    try {
      const r = await api.genera({
        modello: modello.id,
        parametri: lettura.parametri,
        prezzoStimato: stima.usd,
        chiaveIdem: crypto.randomUUID(),
      });
      onNuovo(r.asset);
    } catch (e) {
      setAvviso(e.message);
    } finally {
      setInvio(false);
    }
  }

  if (!famiglia) {
    return (
      <div className="st-crea st-crea--vuota">
        <div className="st-benvenuto">
          <img src="/zack/zack-disegna-360.webp" alt="" width="200" height="200" />
          <p>Nessun modello acceso.</p>
          <button type="button" className="st-bottone st-bottone--pieno" onClick={() => onVaiA('modelli')}>
            Scegli i modelli
          </button>
        </div>
      </div>
    );
  }

  let motivo = '';
  let motivoErrore = false;
  if (!catalogo.chiave) motivo = 'Serve la chiave di Higgsfield: vedi sopra.';
  else if (avviso) [motivo, motivoErrore] = [avviso, true];
  else if (stima.stato === 'errore') [motivo, motivoErrore] = [stima.messaggio, true];
  else if (mancano.length) motivo = `Manca: ${mancano.join(', ').toLowerCase()}.`;
  else if (stima.stato === 'calcolo') motivo = 'Chiedo il prezzo a Higgsfield…';
  else if (stima.stato === 'ok' && stima.usd == null) motivo = `Prezzo secondo il video in ingresso: ${prezzoBreve(stima.listino)}.`;
  else if (stima.stato === 'ok') motivo = 'Dal saldo API di Higgsfield. Se la generazione fallisce non paghi.';

  const prezzo = stima.usd != null && stima.stato !== 'errore' ? usd(stima.usd) : '';
  const base = campi.filter((c) => !c.avanzato);
  const avanzati = campi.filter((c) => c.avanzato);
  const prompt = base.find((c) => c.nome === 'prompt');
  const media = base.filter((c) => c.tipo === 'media');
  const regolazioni = base.filter((c) => ['scelta', 'numero', 'interruttore'].includes(c.tipo));
  const altri = base.filter((c) => c !== prompt && (c.tipo === 'testo' || c.tipo === 'json'));
  const cambia = (nome) => (x) => setValori((v) => ({ ...v, [nome]: x }));
  const anteprima = (url, src, nome) => setAnteprime((a) => ({ ...a, [url]: { src, nome } }));
  const tipi = TIPI.filter(([t]) => accese.some((f) => f.tipo === t));
  const lunghezza = String(valori.prompt ?? '').length;

  return (
    <div className="st-crea">
      <form
        className="st-pannello"
        onSubmit={(e) => {
          e.preventDefault();
          genera();
        }}
      >
        <div className="st-pannello-corpo">
          {tipi.length > 1 && (
            <div className="st-tipi" role="radiogroup" aria-label="Cosa vuoi creare">
              {tipi.map(([t, nome]) => (
                <button key={t} type="button" role="radio" aria-checked={famiglia.tipo === t} onClick={() => scegliTipo(t)}>
                  {nome}
                </button>
              ))}
            </div>
          )}

          <SceltaModello
            famiglie={accese.filter((f) => f.tipo === famiglia.tipo)}
            famiglia={famiglia}
            modello={modello}
            onScegli={scegliModello}
            onGestisci={() => onVaiA('modelli')}
          />

          {famiglia.modi.length > 1 && (
            <div className="st-modi" role="radiogroup" aria-label="Modalità">
              {famiglia.modi.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={m.id === modello.id} onClick={() => scegliModello(m.id)}>
                  {etichettaModo(m.id)}
                </button>
              ))}
            </div>
          )}

          {media.length > 0 && (
            <div className="st-slots">
              {media.map((c) => (
                <Caricamento
                  key={`${modello.id}:${c.nome}`}
                  campo={c}
                  valore={valori[c.nome]}
                  onCambia={cambia(c.nome)}
                  anteprime={anteprime}
                  onAnteprima={anteprima}
                />
              ))}
            </div>
          )}

          {prompt && (
            <div className="st-prompt">
              <label htmlFor="campo-prompt">
                Prompt{!prompt.obbligatorio && <span> · facoltativo</span>}
              </label>
              <textarea
                id="campo-prompt"
                rows={6}
                value={valori.prompt ?? ''}
                maxLength={prompt.massimo ?? undefined}
                placeholder={SEGNAPOSTO[famiglia.tipo] ?? 'Cosa vuoi vedere?'}
                onChange={(e) => cambia('prompt')(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) genera();
                }}
              />
              <p className="st-prompt-piede">
                <span>⌘ + Invio per generare</span>
                {prompt.massimo && lunghezza > prompt.massimo * 0.7 && (
                  <span>
                    {lunghezza}/{prompt.massimo}
                  </span>
                )}
              </p>
            </div>
          )}

          {regolazioni.length > 0 && (
            <div className="st-regolazioni" role="group" aria-label="Regolazioni">
              {regolazioni.map((c) => (
                <Regolazione key={`${modello.id}:${c.nome}`} campo={c} valore={valori[c.nome]} onCambia={cambia(c.nome)} />
              ))}
            </div>
          )}

          {altri.map((c) => (
            <Campo key={`${modello.id}:${c.nome}`} campo={c} valore={valori[c.nome]} onCambia={cambia(c.nome)} />
          ))}

          {avanzati.length > 0 && (
            <details className="st-avanzate">
              <summary>
                Altre impostazioni <span>{avanzati.length}</span>
              </summary>
              <div className="st-avanzate-corpo">
                {avanzati.map((c) => (
                  <Campo
                    key={`${modello.id}:${c.nome}`}
                    campo={c}
                    valore={valori[c.nome]}
                    onCambia={cambia(c.nome)}
                    anteprime={anteprime}
                    onAnteprima={anteprima}
                  />
                ))}
              </div>
            </details>
          )}
        </div>

        <div className="st-invio">
          <button
            type="submit"
            className="st-genera"
            disabled={!pronto}
            onPointerEnter={() => pronto && onSopraGenera(true)}
            onPointerLeave={() => onSopraGenera(false)}
            onFocus={() => pronto && onSopraGenera(true)}
            onBlur={() => onSopraGenera(false)}
          >
            <span className="st-genera-parola">{invio ? 'Invio…' : 'Genera'}</span>
            {prezzo && <span className="st-genera-prezzo">{prezzo}</span>}
            {stima.stato === 'calcolo' && !prezzo && <span className="st-genera-prezzo">…</span>}
          </button>
          <p className={`st-motivo${motivoErrore ? ' st-errore' : ''}`} role="status">
            {motivo}
          </p>
        </div>
      </form>

      <Flusso assets={assets} azioni={azioni} />
    </div>
  );
}
