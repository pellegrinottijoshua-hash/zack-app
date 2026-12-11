import { useEffect, useId, useRef, useState } from 'react';

/**
 * Una tendina: un bottone e un pannello che si apre accanto.
 *
 * Il pannello è un `popover`: sta sopra a tutto (il pannello di Crea scorre e
 * lo taglierebbe), si chiude con Esc o cliccando fuori. Si posiziona a mano
 * sotto il bottone, o sopra se sotto non c'è posto.
 */
export default function Tendina({ bottone, etichetta, className = '', larga = false, children }) {
  const id = useId();
  const bottoneRef = useRef(null);
  const listaRef = useRef(null);
  const chiusaIl = useRef(0);
  const [aperta, setAperta] = useState(false);

  useEffect(() => {
    const l = listaRef.current;
    const segui = (e) => {
      const ora = e.newState === 'open';
      setAperta(ora);
      if (!ora) {
        chiusaIl.current = performance.now();
        if (l.contains(document.activeElement)) bottoneRef.current?.focus();
      }
    };
    l.addEventListener('toggle', segui);
    return () => l.removeEventListener('toggle', segui);
  }, []);

  // Aperta: chi scorre la pagina o cambia la finestra la chiude, che resterebbe appesa nel vuoto.
  useEffect(() => {
    if (!aperta) return;
    const l = listaRef.current;
    const via = (e) => {
      if (!l.contains(e.target)) l.hidePopover();
    };
    window.addEventListener('scroll', via, true);
    window.addEventListener('resize', via);
    (l.querySelector('[aria-checked="true"]') ?? l.querySelector('button'))?.focus();
    return () => {
      window.removeEventListener('scroll', via, true);
      window.removeEventListener('resize', via);
    };
  }, [aperta]);

  function apri() {
    const l = listaRef.current;
    if (l.matches(':popover-open')) return l.hidePopover();
    // Il clic sul bottone ha appena chiuso la tendina «da fuori»: non riaprirla.
    if (performance.now() - chiusaIl.current < 250) return;
    l.showPopover();
    const b = bottoneRef.current.getBoundingClientRect();
    l.style.minWidth = `${Math.round(b.width)}px`;
    const { offsetHeight: h, offsetWidth: w } = l;
    const sotto = innerHeight - b.bottom;
    const top = sotto >= h + 12 || sotto >= b.top ? b.bottom + 6 : b.top - h - 6;
    l.style.top = `${Math.round(Math.max(8, Math.min(top, innerHeight - h - 8)))}px`;
    l.style.left = `${Math.round(Math.max(8, Math.min(b.left, innerWidth - w - 8)))}px`;
  }

  const chiudi = () => listaRef.current?.hidePopover();

  return (
    <>
      <button
        ref={bottoneRef}
        type="button"
        className={className}
        onClick={apri}
        aria-expanded={aperta}
        aria-haspopup="menu"
        aria-controls={id}
        aria-label={etichetta}
      >
        {bottone}
      </button>
      <div ref={listaRef} id={id} popover="auto" role="menu" className={`st-tendina${larga ? ' st-tendina--larga' : ''}`}>
        {children(chiudi)}
      </div>
    </>
  );
}
