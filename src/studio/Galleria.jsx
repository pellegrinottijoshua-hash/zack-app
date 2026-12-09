import { useState } from 'react';
import Scheda from './Scheda.jsx';
import { usd } from './api.js';

const FILTRI = [
  ['tutti', 'Tutti'],
  ['image', 'Immagini'],
  ['video', 'Video'],
  ['audio', 'Audio'],
];

export default function Galleria({ assets, azioni, onVaiA }) {
  const [filtro, setFiltro] = useState('tutti');
  const presenti = FILTRI.filter(([t]) => t === 'tutti' || assets.some((a) => a.tipo === t));
  const lista = filtro === 'tutti' ? assets : assets.filter((a) => a.tipo === filtro);
  const spesa = lista.filter((a) => a.stato !== 'fallito').reduce((s, a) => s + (a.prezzoStimato ?? 0), 0);

  if (!assets.length) {
    return (
      <div className="st-vuoto">
        <img src="/zack/zack-disegna-360.webp" alt="" width="220" height="220" />
        <p>La galleria è vuota.</p>
        <button type="button" className="st-link" onClick={() => onVaiA('crea')}>
          Crea il primo asset
        </button>
      </div>
    );
  }

  return (
    <div className="st-galleria">
      <div className="st-barra-galleria">
        <div className="st-pastiglie" role="radiogroup" aria-label="Mostra">
          {presenti.map(([t, nome]) => (
            <label key={t} className="st-pastiglia">
              <input type="radio" name="filtro" checked={filtro === t} onChange={() => setFiltro(t)} />
              <span>{nome}</span>
            </label>
          ))}
        </div>
        <p className="st-aiuto">
          {lista.length} asset · {usd(spesa)} stimati
        </p>
      </div>
      <div className="st-griglia">
        {lista.map((a) => (
          <Scheda key={a.id} asset={a} {...azioni} />
        ))}
      </div>
    </div>
  );
}
