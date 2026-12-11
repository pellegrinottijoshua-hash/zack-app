import { useState } from 'react';
import { api } from './api.js';

/**
 * L'ingresso dello studio online: si entra con la propria chiave di Higgsfield.
 * Ognuno paga dal suo saldo API; la chiave resta in un cookie che la pagina
 * non può leggere.
 */
export default function Ingresso({ onEntrato }) {
  const [chiave, setChiave] = useState('');
  const [stato, setStato] = useState({ invio: false, errore: '' });

  async function entra(e) {
    e.preventDefault();
    setStato({ invio: true, errore: '' });
    try {
      await api.entra(chiave.trim());
      setChiave('');
      onEntrato();
    } catch (err) {
      setStato({ invio: false, errore: err.message });
    }
  }

  return (
    <section className="st-ingresso">
      <video src="/zack/studio/attesa/zack.mp4" poster="/zack/studio/attesa/zack.webp" autoPlay muted loop playsInline aria-hidden="true" />
      <h1>Entra con la tua chiave di Higgsfield</h1>
      <p>
        Ogni immagine e ogni video si pagano dal tuo saldo API di Higgsfield, a generazione. La chiave la crei su{' '}
        <a href="https://console.higgsfield.ai" target="_blank" rel="noreferrer">
          console.higgsfield.ai
        </a>{' '}
        (API keys): è fatta così, <code>id:segreto</code>.
      </p>
      <form onSubmit={entra}>
        <label htmlFor="st-chiave">Chiave API</label>
        <input
          id="st-chiave"
          type="password"
          autoComplete="off"
          spellCheck="false"
          placeholder="id-della-chiave:segreto"
          value={chiave}
          onChange={(e) => setChiave(e.target.value)}
          required
        />
        <button type="submit" className="st-bottone st-bottone--pieno" disabled={stato.invio || !chiave.includes(':')}>
          {stato.invio ? 'Controllo la chiave…' : 'Entra'}
        </button>
        {stato.errore && <p className="st-errore">{stato.errore}</p>}
      </form>
      <p className="st-aiuto">
        La chiave resta in questo browser, in un cookie che la pagina non può leggere. Le tue generazioni stanno su zack-app.com, visibili solo con la
        tua chiave, e le scarichi quando vuoi.
      </p>
    </section>
  );
}
