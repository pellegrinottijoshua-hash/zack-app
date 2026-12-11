import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, fileUrl, usd } from './api.js';
import Crea from './Crea.jsx';
import Modelli from './Modelli.jsx';
import Occhi from './Occhi.jsx';
import Ingresso from './Ingresso.jsx';

// Lo scontorno porta con sé il modello ONNX e il foglio della home: si carica
// solo quando si apre la sua scheda.
const Scontorna = lazy(() => import('./Scontorna.jsx'));

const SCHEDE = [
  ['crea', 'Crea'],
  ['modelli', 'Modelli'],
  ['scontorna', 'Scontorna'],
];
const IN_ATTESA = new Set(['in-coda', 'in-corso']);
const schedaDaIndirizzo = () => {
  const h = location.hash.slice(1);
  return SCHEDE.some(([id]) => id === h) ? h : 'crea';
};

/** Ogni quanto chiedere a Higgsfield: spesso all'inizio, poi meno. */
function attesaPer(assets) {
  const piuVecchio = Math.min(...assets.map((a) => Date.parse(a.creatoIl)));
  const eta = Date.now() - piuVecchio;
  return eta < 60_000 ? 2500 : eta < 300_000 ? 5000 : 10_000;
}

export default function Studio() {
  const [scheda, setScheda] = useState(schedaDaIndirizzo);
  const [catalogo, setCatalogo] = useState(null);
  const [assets, setAssets] = useState([]);
  const [errore, setErrore] = useState('');
  const [bozza, setBozza] = useState(null);

  // Gli occhi del logo: annoiato per canone, concentrato mentre si genera,
  // stelle quando arriva qualcosa, i dollari sul tasto che costa.
  const [lampo, setLampo] = useState(null);
  const [sopraGenera, setSopraGenera] = useState(false);
  const tLampo = useRef(null);
  const lampeggia = useCallback((espressione, ms = 2600) => {
    setLampo(espressione);
    clearTimeout(tLampo.current);
    tLampo.current = setTimeout(() => setLampo(null), ms);
  }, []);

  const carica = useCallback(async () => {
    try {
      const c = await api.catalogo();
      setErrore('');
      setCatalogo(c);
      setAssets(c.chiave ? await api.galleria() : []);
    } catch {
      setErrore(
        location.hostname === 'localhost' || location.hostname === '127.0.0.1'
          ? 'Il server locale non risponde. Avvialo con npm run dev, poi ricarica.'
          : 'Lo studio non risponde. Riprova tra poco.',
      );
    }
  }, []);
  useEffect(() => {
    carica();
  }, [carica]);
  const esci = useCallback(async () => {
    await api.esci().catch(() => {});
    setCatalogo(null);
    carica();
  }, [carica]);

  useEffect(() => {
    const segui = () => setScheda(schedaDaIndirizzo());
    window.addEventListener('hashchange', segui);
    return () => window.removeEventListener('hashchange', segui);
  }, []);
  const vaiA = useCallback((id) => {
    history.replaceState(null, '', `#${id}`);
    setScheda(id);
    window.scrollTo(0, 0);
  }, []);

  // Le generazioni aperte si seguono da qui, per tutte le schede insieme.
  const attesi = useMemo(() => assets.filter((a) => IN_ATTESA.has(a.stato)), [assets]);
  const chiave = Boolean(catalogo?.chiave);
  // Online senza chiave si vede solo l'ingresso.
  const pronto = Boolean(catalogo && (catalogo.chiave || !catalogo.online));
  useEffect(() => {
    // Senza chiave non si può chiedere niente a Higgsfield: si aspetta il riavvio.
    if (!attesi.length || !chiave) return;
    const t = setTimeout(async () => {
      const nuovi = await Promise.all(attesi.map((a) => api.stato(a.id).catch(() => a)));
      if (nuovi.some((n) => n.stato === 'fallito')) lampeggia('dispiaciuto', 3500);
      else if (nuovi.some((n) => n.stato === 'pronto')) lampeggia('stelle');
      setAssets((prima) => prima.map((p) => nuovi.find((n) => n.id === p.id) ?? p));
    }, attesaPer(attesi));
    return () => clearTimeout(t);
  }, [attesi, chiave, lampeggia]);

  const azioni = useMemo(
    () => ({
      onRifai: (a) => {
        setBozza({ modello: a.modello, parametri: a.parametri });
        vaiA('crea');
      },
      onElimina: async (a) => {
        if (!window.confirm(`Eliminare questo asset? ${a.file.length ? 'I file spariscono dal disco.' : ''}`)) return false;
        try {
          await api.elimina(a.id);
          setAssets((prima) => prima.filter((x) => x.id !== a.id));
          return true;
        } catch (e) {
          window.alert(e.message);
          return false;
        }
      },
      onRiprova: async (a) => {
        const nuovo = await api.stato(a.id).catch(() => null);
        if (nuovo) setAssets((prima) => prima.map((x) => (x.id === nuovo.id ? nuovo : x)));
      },
      // Un'immagine della galleria torna su Higgsfield e finisce in Crea.
      onUsa: async (asset, file, scopo) => {
        try {
          const { url } = await api.riusa(file.nome);
          setBozza({ immagine: { url, src: fileUrl(file.nome), nome: file.nome }, scopo });
          vaiA('crea');
          return true;
        } catch (e) {
          window.alert(e.message);
          return false;
        }
      },
    }),
    [vaiA],
  );
  const bozzaUsata = useCallback(() => setBozza(null), []);
  const cambiaVisibili = useCallback(async (visibili) => {
    setCatalogo((c) => ({ ...c, visibili }));
    try {
      await api.preferenze(visibili);
    } catch (e) {
      setErrore(`Preferenze non salvate: ${e.message}`);
    }
  }, []);
  const nuovo = useCallback((a) => setAssets((prima) => [a, ...prima]), []);

  const spesa = assets.filter((a) => a.stato !== 'fallito').reduce((s, a) => s + (a.prezzoStimato ?? 0), 0);
  const umore = lampo ?? (sopraGenera ? 'soldi' : attesi.length ? 'concentrato' : 'annoiato');

  return (
    <div className="st">
      <header className="st-testa">
        <a className="st-marchio" href="/" aria-label="Zack App, la home">
          <Occhi espressione={umore} />
          <img className="st-scritta" src="/zack/studio/logo/scritta.svg" alt="" />
        </a>
        <nav className="st-schede" aria-label="Sezioni">
          {SCHEDE.map(([id, nome]) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={scheda === id ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                vaiA(id);
              }}
            >
              {nome}
              {id === 'crea' && attesi.length > 0 && <span className="st-contatore">{attesi.length}</span>}
            </a>
          ))}
        </nav>
        <p className="st-spesa" title="Somma delle stime delle generazioni riuscite o in corso">
          Spesi <strong>{usd(spesa) || '$0.00'}</strong>
        </p>
        {catalogo?.online && catalogo.chiave && (
          <button type="button" className="st-link st-esci" onClick={esci} title="Togli la chiave da questo browser">
            Esci
          </button>
        )}
      </header>

      <main className={`st-corpo st-corpo--${scheda}`}>
        {errore && <p className="st-avviso st-errore">{errore}</p>}
        {catalogo && !catalogo.chiave && catalogo.online && <Ingresso onEntrato={carica} />}
        {catalogo && !catalogo.chiave && !catalogo.online && (
          <div className="st-avviso">
            <p>
              <strong>Manca la chiave di Higgsfield.</strong> Creala su console.higgsfield.ai (API keys), poi scrivila nel file{' '}
              <code>.env.local</code> in questa cartella:
            </p>
            <pre>HF_CREDENTIALS=id-della-chiave:segreto</pre>
            <p>Poi riavvia npm run dev. La chiave resta sul Mac: il browser non la vede mai.</p>
          </div>
        )}
        {!catalogo && !errore && <p className="st-aiuto st-carico">Carico il catalogo…</p>}
        {pronto && scheda === 'crea' && (
          <Crea
            catalogo={catalogo}
            assets={assets}
            onNuovo={nuovo}
            bozza={bozza}
            onBozzaUsata={bozzaUsata}
            azioni={azioni}
            onVaiA={vaiA}
            onSopraGenera={setSopraGenera}
          />
        )}
        {pronto && scheda === 'modelli' && <Modelli catalogo={catalogo} onCambia={cambiaVisibili} />}
        {scheda === 'scontorna' && (
          <Suspense fallback={<p className="st-aiuto">Carico lo scontorno…</p>}>
            <Scontorna />
          </Suspense>
        )}
      </main>
    </div>
  );
}
