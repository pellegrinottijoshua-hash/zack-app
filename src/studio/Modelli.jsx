import { useMemo, useState } from 'react';
import { etichettaModo, famiglie as famiglieDa, prezzoBreve } from './campi.js';
import { voltoDi } from './zack.js';

const TIPI = [
  ['video', 'Video'],
  ['image', 'Immagine'],
  ['audio', 'Audio'],
  ['altro', 'Altro'],
];

/** I modelli del catalogo, a famiglie col loro personaggio: si accendono quelli che si usano. */
export default function Modelli({ catalogo, onCambia }) {
  const [cerca, setCerca] = useState('');
  const visibili = new Set(catalogo.visibili);
  const tutte = useMemo(() => famiglieDa(catalogo.modelli), [catalogo.modelli]);
  const filtrate = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    return q
      ? tutte.filter((f) => `${f.nome} ${f.descrizione} ${f.modi.map((m) => m.id).join(' ')}`.toLowerCase().includes(q))
      : tutte;
  }, [tutte, cerca]);
  const accese = tutte.filter((f) => f.modi.some((m) => visibili.has(m.id))).length;

  // Una famiglia si accende e si spegne intera: in Crea le modalità sono linguette.
  const commuta = (f, acceso) => {
    const ids = new Set(f.modi.map((m) => m.id));
    const dopo = acceso ? [...catalogo.visibili, ...ids] : catalogo.visibili.filter((x) => !ids.has(x));
    onCambia(catalogo.modelli.filter((m) => dopo.includes(m.id)).map((m) => m.id));
  };

  return (
    <div className="st-modelli">
      <div className="st-modelli-testa">
        <h1>I modelli</h1>
        <p>
          Accendi quelli che usi: solo loro compaiono in Crea. {accese} accesi su {tutte.length}.
        </p>
        <input type="search" placeholder="Cerca: Kling, Seedance, 4K…" value={cerca} onChange={(e) => setCerca(e.target.value)} aria-label="Cerca un modello" />
      </div>
      {TIPI.map(([tipo, nomeTipo]) => {
        const delTipo = filtrate.filter((f) => f.tipo === tipo);
        if (!delTipo.length) return null;
        return (
          <section key={tipo} className="st-tipo">
            <h2>{nomeTipo}</h2>
            <div className="st-carte">
              {delTipo.map((f) => {
                const acceso = f.modi.some((m) => visibili.has(m.id));
                const v = voltoDi(f.nome);
                return (
                  <label key={f.chiave} className={`st-carta${acceso ? ' st-carta--accesa' : ''}`}>
                    <img src={v.immagine} alt="" width="88" height="88" loading="lazy" />
                    <span className="st-carta-testo">
                      <strong>{f.nome}</strong>
                      <small>{f.descrizione}</small>
                      <span className="st-carta-modi">
                        {f.modi.length > 1 ? f.modi.map((m) => etichettaModo(m.id)).join(' · ') : ''}
                      </span>
                      <em>{prezzoBreve(f.modi[0].prezzo)}</em>
                    </span>
                    <span className="st-interruttore">
                      <input type="checkbox" role="switch" checked={acceso} onChange={(e) => commuta(f, e.target.checked)} />
                      <span>{acceso ? 'Acceso' : 'Spento'}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        );
      })}
      <p className="st-aiuto">
        Catalogo letto dalle pagine pubbliche di Higgsfield
        {catalogo.aggiornato ? ` il ${new Date(catalogo.aggiornato).toLocaleDateString('it-IT')}` : ''}. Per i modelli nuovi: npm run catalogo. Nano Banana
        non c’è: Higgsfield non lo apre all’API (risponde «model_disabled»).
      </p>
    </div>
  );
}
