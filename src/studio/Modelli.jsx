import { useMemo, useState } from 'react';
import { prezzoBreve, variante } from './campi.js';

const TIPI = [
  ['image', 'Immagine'],
  ['video', 'Video'],
  ['audio', 'Audio'],
  ['altro', 'Altro'],
];

/** I modelli del catalogo, a famiglie: si accendono quelli che si usano. */
export default function Modelli({ catalogo, onCambia }) {
  const [cerca, setCerca] = useState('');
  const visibili = new Set(catalogo.visibili);
  const filtrati = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    return q ? catalogo.modelli.filter((m) => `${m.nome} ${m.id} ${m.descrizione}`.toLowerCase().includes(q)) : catalogo.modelli;
  }, [catalogo.modelli, cerca]);

  const commuta = (id, acceso) => {
    const dopo = acceso ? [...catalogo.visibili, id] : catalogo.visibili.filter((x) => x !== id);
    onCambia(catalogo.modelli.filter((m) => dopo.includes(m.id)).map((m) => m.id));
  };

  return (
    <div className="st-modelli">
      <div className="st-barra-modelli">
        <input type="search" placeholder="Cerca un modello" value={cerca} onChange={(e) => setCerca(e.target.value)} aria-label="Cerca un modello" />
        <p className="st-aiuto">
          {catalogo.visibili.length} accesi su {catalogo.modelli.length}. Quelli spenti non compaiono in Crea.
        </p>
      </div>
      {TIPI.map(([tipo, nomeTipo]) => {
        const delTipo = filtrati.filter((m) => m.tipo === tipo);
        if (!delTipo.length) return null;
        const famiglie = [...new Set(delTipo.map((m) => m.nome))];
        return (
          <section key={tipo} className="st-tipo">
            <h2>{nomeTipo}</h2>
            {famiglie.map((nome) => {
              const membri = delTipo.filter((m) => m.nome === nome);
              return (
                <div key={nome} className="st-famiglia">
                  <div className="st-famiglia-testa">
                    <h3>{nome}</h3>
                    <p>{membri[0].descrizione}</p>
                  </div>
                  <ul>
                    {membri.map((m) => (
                      <li key={m.id}>
                        <label className="st-interruttore st-interruttore--modello">
                          <input
                            type="checkbox"
                            role="switch"
                            checked={visibili.has(m.id)}
                            onChange={(e) => commuta(m.id, e.target.checked)}
                          />
                          <span>{variante(m.id) || m.id.split('/').pop()}</span>
                        </label>
                        <span className="st-prezzo" title={m.prezzo ?? ''}>
                          {prezzoBreve(m.prezzo)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        );
      })}
      <p className="st-aiuto">
        Catalogo letto dalle pagine pubbliche di Higgsfield
        {catalogo.aggiornato ? ` il ${new Date(catalogo.aggiornato).toLocaleDateString('it-IT')}` : ''}. Per i modelli nuovi: npm run catalogo.
      </p>
    </div>
  );
}
