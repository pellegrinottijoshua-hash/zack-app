import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { api, usd } from './api.js';
import Crea from './Crea.jsx';
import Galleria from './Galleria.jsx';
import Modelli from './Modelli.jsx';

// Lo scontorno porta con sé il modello ONNX e il foglio della home: si carica
// solo quando si apre la sua scheda.
const Scontorna = lazy(() => import('./Scontorna.jsx'));

const SCHEDE = [
  ['crea', 'Crea'],
  ['galleria', 'Galleria'],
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

  useEffect(() => {
    Promise.all([api.catalogo(), api.galleria()])
      .then(([c, g]) => {
        setCatalogo(c);
        setAssets(g);
      })
      .catch(() => setErrore('Il server locale non risponde. Avvialo con npm run dev, poi ricarica.'));
  }, []);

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
  useEffect(() => {
    // Senza chiave non si può chiedere niente a Higgsfield: si aspetta il riavvio.
    if (!attesi.length || !chiave) return;
    const t = setTimeout(async () => {
      const nuovi = await Promise.all(attesi.map((a) => api.stato(a.id).catch(() => a)));
      setAssets((prima) => prima.map((p) => nuovi.find((n) => n.id === p.id) ?? p));
    }, attesaPer(attesi));
    return () => clearTimeout(t);
  }, [attesi, chiave]);

  const azioni = useMemo(
    () => ({
      onRifai: (a) => {
        setBozza({ modello: a.modello, parametri: a.parametri });
        vaiA('crea');
      },
      onElimina: async (a) => {
        if (!window.confirm(`Eliminare questo asset? ${a.file.length ? 'I file spariscono dal disco.' : ''}`)) return;
        try {
          await api.elimina(a.id);
          setAssets((prima) => prima.filter((x) => x.id !== a.id));
        } catch (e) {
          window.alert(e.message);
        }
      },
      onRiprova: async (a) => {
        const nuovo = await api.stato(a.id).catch(() => null);
        if (nuovo) setAssets((prima) => prima.map((x) => (x.id === nuovo.id ? nuovo : x)));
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

  const spesa = assets.filter((a) => a.stato !== 'fallito').reduce((s, a) => s + (a.prezzoStimato ?? 0), 0);

  return (
    <div className="st">
      <header className="st-testa">
        <a className="st-marchio" href="/" aria-label="Zack App, la home">
          <img src="/zack/tasto-zack-600.webp" alt="" width="84" height="48" />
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
              {id === 'galleria' && attesi.length > 0 && <span className="st-contatore"> {attesi.length} in corso</span>}
            </a>
          ))}
        </nav>
        <p className="st-spesa" title="Somma delle stime delle generazioni riuscite o in corso">
          Spesa stimata <strong>{usd(spesa) || '$0.00'}</strong>
        </p>
      </header>

      <main className="st-corpo">
        {errore && <p className="st-avviso st-errore">{errore}</p>}
        {catalogo && !catalogo.chiave && (
          <div className="st-avviso">
            <p>
              <strong>Manca la chiave di Higgsfield.</strong> Creala su console.higgsfield.ai (API keys), poi scrivila nel file{' '}
              <code>.env.local</code> in questa cartella:
            </p>
            <pre>HF_CREDENTIALS=id-della-chiave:segreto</pre>
            <p>Poi riavvia npm run dev. La chiave resta sul Mac: il browser non la vede mai.</p>
          </div>
        )}
        {!catalogo && !errore && <p className="st-aiuto">Carico il catalogo…</p>}
        {catalogo && scheda === 'crea' && (
          <Crea
            catalogo={catalogo}
            assets={assets}
            onNuovo={(a) => setAssets((prima) => [a, ...prima])}
            bozza={bozza}
            onBozzaUsata={bozzaUsata}
            azioni={azioni}
            onVaiA={vaiA}
          />
        )}
        {catalogo && scheda === 'galleria' && <Galleria assets={assets} azioni={azioni} onVaiA={vaiA} />}
        {catalogo && scheda === 'modelli' && <Modelli catalogo={catalogo} onCambia={cambiaVisibili} />}
        {scheda === 'scontorna' && (
          <Suspense fallback={<p className="st-aiuto">Carico lo scontorno…</p>}>
            <Scontorna />
          </Suspense>
        )}
      </main>
    </div>
  );
}
