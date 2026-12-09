import Ritaglio from '../landing/Ritaglio.jsx';
import { COPY } from '../landing/copy.js';
import { useRicetta } from '../landing/ricetta.js';
// Il foglio della home porta gli stili dello scontorno. Sta in un pezzo
// caricato a parte: entra solo quando si apre questa scheda.
import '../landing/landing.css';

/** Lo scontorno gratuito della home, lo stesso componente. Gira tutto nel browser. */
export default function Scontorna() {
  const [ricetta, commuta] = useRicetta();
  return (
    <section className="st-scontorna" aria-label="Scontorna">
      <Ritaglio c={COPY.it} ricetta={ricetta} onRicetta={commuta} />
    </section>
  );
}
