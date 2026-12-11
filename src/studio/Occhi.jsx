import { useEffect, useState } from 'react';

/**
 * Gli occhi del logo, vivi. Le espressioni hanno tutte la stessa inquadratura
 * (loghi/README), quindi stanno una sopra l'altra e si passa dall'una
 * all'altra in dissolvenza. Ogni tanto sbatte le palpebre.
 */
export const ESPRESSIONI = [
  'annoiato',
  'chiusi',
  'concentrato',
  'soldi',
  'stelle',
  'dispiaciuto',
  'sorpreso',
  'originale',
  'al-cielo',
  'guarda-sx',
  'guarda-dx',
];

const fermo = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Occhi({ espressione = 'annoiato', className = '' }) {
  const [battito, setBattito] = useState(false);

  // Un battito ogni 3–7 s, solo quando gli occhi sono aperti e tranquilli.
  useEffect(() => {
    if (fermo() || !['annoiato', 'concentrato', 'originale'].includes(espressione)) return;
    let t;
    const prossimo = () => {
      t = setTimeout(() => {
        setBattito(true);
        t = setTimeout(() => {
          setBattito(false);
          prossimo();
        }, 140);
      }, 3000 + Math.random() * 4000);
    };
    prossimo();
    return () => clearTimeout(t);
  }, [espressione]);

  const attuale = battito ? 'chiusi' : espressione;
  return (
    <span className={`st-occhi ${className}`} aria-hidden="true">
      {ESPRESSIONI.map((e) => (
        <img key={e} src={`/zack/studio/logo/occhi-${e}.svg`} alt="" data-attivo={e === attuale || undefined} draggable="false" />
      ))}
    </span>
  );
}
