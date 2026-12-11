import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usd } from './api.js';
import Scheda, { rapporto } from './Scheda.jsx';
import Visore from './Visore.jsx';
import { attesaDi } from './zack.js';

const FILTRI = [
  ['tutti', 'Tutto'],
  ['image', 'Immagini'],
  ['video', 'Video'],
  ['audio', 'Audio'],
];
const MINIMA = 230;
const SPAZIO = 14;

/** Gli asset in schede: un file pronto è una scheda; un'attesa o un errore pure. */
function vociDa(assets) {
  const voci = [];
  for (const a of assets) {
    if (a.stato === 'pronto' && a.file.length) a.file.forEach((f) => voci.push({ chiave: f.nome, asset: a, file: f }));
    else voci.push({ chiave: a.id, asset: a, file: null });
  }
  return voci;
}

/**
 * Il flusso, come su Higgsfield: il più nuovo in alto a sinistra, a colonne
 * che si riempiono dalla più corta. Un clic apre il visore.
 */
export default function Flusso({ assets, azioni }) {
  const [filtro, setFiltro] = useState('tutti');
  const [aperta, setAperta] = useState(null);
  const [colonne, setColonne] = useState(3);
  const contenitore = useRef(null);

  useEffect(() => {
    // Sul telefono almeno due colonne, come nei feed.
    const ro = new ResizeObserver(([e]) => setColonne(Math.max(2, Math.floor((e.contentRect.width + SPAZIO) / (MINIMA + SPAZIO)))));
    ro.observe(contenitore.current);
    return () => ro.disconnect();
  }, []);

  const presenti = FILTRI.filter(([t]) => t === 'tutti' || assets.some((a) => a.tipo === t));
  const scelti = filtro === 'tutti' ? assets : assets.filter((a) => a.tipo === filtro);
  const voci = useMemo(() => vociDa(scelti), [scelti]);
  const daVedere = useMemo(() => voci.filter((x) => x.file), [voci]);
  const spesa = scelti.filter((a) => a.stato !== 'fallito').reduce((s, a) => s + (a.prezzoStimato ?? 0), 0);

  const pile = useMemo(() => {
    const p = Array.from({ length: colonne }, () => ({ altezza: 0, voci: [] }));
    voci.forEach((voce, i) => {
      const corta = p.reduce((a, b) => (b.altezza < a.altezza ? b : a));
      corta.voci.push({ voce, i });
      corta.altezza += 1 / rapporto(voce.asset) + 0.08;
    });
    return p;
  }, [voci, colonne]);

  const sposta = useCallback(
    (passo) =>
      setAperta((c) => {
        const i = daVedere.findIndex((x) => x.chiave === c);
        return i < 0 ? c : daVedere[(i + passo + daVedere.length) % daVedere.length].chiave;
      }),
    [daVedere],
  );
  const chiudi = useCallback(() => setAperta(null), []);
  const zack = attesaDi('zack');

  return (
    <section className="st-flusso" aria-label="I tuoi asset">
      <div className="st-flusso-testa">
        {presenti.length > 2 && (
          <div className="st-filtri" role="radiogroup" aria-label="Mostra">
            {presenti.map(([t, nome]) => (
              <button key={t} type="button" role="radio" aria-checked={filtro === t} onClick={() => setFiltro(t)}>
                {nome}
              </button>
            ))}
          </div>
        )}
        {assets.length > 0 && (
          <p className="st-aiuto">
            {scelti.length} asset{spesa > 0 && ` · ${usd(spesa)} spesi`}
          </p>
        )}
      </div>

      <div ref={contenitore} className="st-pile" style={{ '--colonne': colonne }}>
        {voci.length > 0 &&
          pile.map((pila, n) => (
            <div key={n} className="st-pila">
              {pila.voci.map(({ voce, i }) => (
                <Scheda key={voce.chiave} voce={voce} indice={i} onApri={(x) => setAperta(x.chiave)} {...azioni} />
              ))}
            </div>
          ))}
      </div>

      {!assets.length && (
        <div className="st-benvenuto">
          <video src={zack.video} poster={zack.poster} autoPlay muted loop playsInline aria-hidden="true" />
          <p>Scrivi cosa vuoi vedere, scegli il modello e premi Genera. Quello che fai arriva qui, e resta anche sul disco.</p>
        </div>
      )}

      {aperta && (
        <Visore
          voci={daVedere}
          chiave={aperta}
          onChiudi={chiudi}
          onSposta={sposta}
          onRifai={azioni.onRifai}
          onElimina={async (a) => {
            if (await azioni.onElimina(a)) chiudi();
          }}
          onUsa={azioni.onUsa}
        />
      )}
    </section>
  );
}
