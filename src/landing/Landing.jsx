import { useCallback, useEffect, useRef, useState } from 'react';
import { COPY } from './copy.js';
import HomeVideo from './HomeVideo.jsx';
import Ritaglio from './Ritaglio.jsx';
import { useRicetta } from './ricetta.js';
import Pocket from '../components/Pocket.jsx';
import { usePocket } from '../hooks/usePocket.js';
import { setLang as setLangStudio } from '../i18n/index.js';

const APP_URL = '/app/';

/*
 * I cinque cerchi dei servizi sono usciti dalla home il 2026-08-31.
 *
 * Il primo schermo e' lo scontorno gratuito e basta: cinque facce in fondo
 * invitavano ad andarsene altrove proprio mentre si stava per portare un
 * file. I servizi si raccontano piu' sotto, a chi ha gia' capito.
 */

/**
 * I sei del cast, con la faccia che hanno nel prodotto.
 *
 * Fino al 2026-08-27 esistevano solo come canone scritto: sette file in
 * `public/zack/` ed erano tutti Zack. Tutta la tesi — «Zack è la campagna,
 * non la mascotte» — poggiava su un cast che nel prodotto non si era mai
 * visto.
 */
const CAST = ['izack', 'ipigeon', 'iseagull', 'imoth', 'icat', 'iant'];


/**
 * Le cinque clip della home, in ordine.
 *
 * Ognuna riprende dall'ultimo fotogramma della precedente: il passaggio non si
 * vede, e chi scorre vede Zack fare una cosa sola per tutta la pagina. Se ne
 * mancano, i blocchi rimasti restano sull'ultima girata invece di mostrare un
 * riquadro vuoto — quindi si possono aggiungere una alla volta, man mano che
 * si generano, senza toccare il resto.
 */
const CLIP = [
  {
    // Due sorgenti perché lo sfondo è tolto: VP9 con alfa non lo legge
    // Safari, HEVC con alfa non lo legge Firefox. Chi non legge nessuno dei
    // due resta sul .mp4 col fondo panna, che sul panna della pagina è
    // comunque invisibile.
    fonti: [
      { src: '/hero/zack-1a.mov', type: 'video/quicktime' },
      { src: '/hero/zack-1a.webm', type: 'video/webm' },
      { src: '/hero/zack-1.mp4', type: 'video/mp4' },
    ],
    poster: '/hero/zack-1.webp',
  },
];

/**
 * I blocchi del racconto, in ordine.
 *
 * Uno per ogni pezzo del video: il primo blocco vede i primi secondi, il
 * secondo i successivi, e così via. Aggiungerne uno senza allungare il video
 * non rompe niente — i blocchi si dividono la durata che c'è — ma il gesto
 * non corrisponderà più alla frase, che è il motivo per cui questa lista sta
 * qui in vista e non sparsa nel JSX.
 */
const BLOCCHI = [
  {
    id: 'problema',
    render: (c) => (
      <>
        <p className="kicker">{c.problem.kicker}</p>
        <h2>{c.problem.title}</h2>
        <p>{c.problem.body}</p>
      </>
    ),
  },
  {
    id: 'strumenti',
    render: (c) => (
      <>
        <p className="kicker">{c.tools.kicker}</p>
        <h2>{c.tools.title}</h2>
        <p>{c.tools.body}</p>
        <ul className="lp-list">
          {c.tools.items.map((it) => (
            <li key={it.name}>
              <b>{it.name}</b>
              <span>{it.note}</span>
            </li>
          ))}
        </ul>
      </>
    ),
  },
  {
    id: 'libreria',
    render: (c) => (
      <>
        <p className="kicker">{c.library.kicker}</p>
        <h2>{c.library.title}</h2>
        <p>{c.library.body}</p>
        <p className="lp-quote">{c.library.quote}</p>
      </>
    ),
  },
  {
    id: 'generazione',
    render: (c) => (
      <>
        <p className="kicker">{c.generate.kicker}</p>
        <h2>{c.generate.title}</h2>
        <p>{c.generate.body}</p>
        <p className="lp-receipt">{c.generate.example}</p>
        <p className="lp-note">{c.generate.note}</p>
      </>
    ),
  },
  {
    id: 'privacy',
    render: (c) => (
      <>
        <p className="kicker">{c.privacy.kicker}</p>
        <h2>{c.privacy.title}</h2>
        <p>{c.privacy.body}</p>
      </>
    ),
  },
];

/**
 * La pagina che deve convincere.
 *
 * Il video sta a schermo intero e non si muove mai; scorrono solo le parole,
 * sulla metà sinistra, perché Zack vive sulla destra dell'inquadratura. Le
 * clip sono cinque e si susseguono: ognuna riprende dall'ultimo fotogramma
 * della precedente, quindi il passaggio non si vede.
 *
 * Regole JAYL rispettate: niente televendita, niente giustificazioni, mostrare
 * invece di dichiarare. E il payoff chiude, in corsivo.
 */
export default function Landing() {
  const [lang, setLang] = useState('it');
  const [ricetta, commuta] = useRicetta();
  const sezioni = useRef([]);
  const c = COPY[lang];
  const pocketStato = usePocket();
  const [assetsPocket, setAssetsPocket] = useState([]);
  // Le parole del pocket vengono dal dizionario dello studio: è lo stesso
  // componente, e deve parlare la lingua della home.
  setLangStudio(lang);

  /*
   * La libreria si apre SOLO se il pocket ha qualcosa: la home non deve
   * caricare l'archivio di chi arriva la prima volta. Import dinamico: il
   * modulo non entra nel pacchetto della pagina che deve aprirsi subito.
   */
  const libreria = useRef(null);
  useEffect(() => {
    if (pocketStato.pocket.ids.length === 0) return;
    let vivo = true;
    import('../store/library.js')
      .then(async (lib) => {
        libreria.current = lib;
        if (!(await lib.isSupported())) return;
        const { assets } = await lib.snapshot();
        // Solo i vivi: un file nel cestino non si offre dal pocket (fase 5a).
        if (vivo) setAssetsPocket(assets.filter((a) => !a.cestinatoIl));
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [pocketStato.pocket.ids.length]);
  const leggiAsset = useCallback((id) => libreria.current.readAsset(id), []);

  useEffect(() => {
    const nav = (navigator.languages || []).map((l) => l.slice(0, 2));
    setLang(nav.includes('it') ? 'it' : 'en');
  }, []);

  return (
    <div className="landing">
      <header className="lp-nav">
        {/* Il marchio JAYL in alto a sinistra, al posto della scritta. Il
            prodotto e' Zack App e lo dice il tasto al centro; qui sta il
            marchio di chi lo fa. */}
        <a className="lp-marchio" href="/" aria-label="JAYL">
          <img src="/jayl-mark-oro.svg" alt="" aria-hidden="true" width="46" height="46" />
        </a>
        <span className="spacer" />
        <div className="langswitch">
          {['it', 'en'].map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <a className="lp-cta small" href={APP_URL}>
          {c.nav.app}
        </a>
        {/* Il pocket anche sulla home (committente, 2026-09-27): ogni
            destinazione è un collegamento allo studio, che esegue il gesto. */}
        <Pocket
          className="lp-pocket"
          pocket={pocketStato.pocket}
          assets={assetsPocket}
          leggi={leggiAsset}
          onTogli={pocketStato.togli}
          onScegli={() => {}}
          hrefDi={(d, a) => `${APP_URL}?asset=${encodeURIComponent(a.id)}&dest=${encodeURIComponent(d)}`}
        />
      </header>

      {/* ─── il primo schermo: lo strumento, non il racconto ──────────────
          Quasi vuoto, e non per gusto: il tasto è grosso perché intorno non
          c'è nient'altro. Chi arriva trascina un file prima di aver letto una
          riga; il racconto sta sotto, per chi ha già capito. */}
      {/* ─── il banco: lo scontorno gratis e la mascotte ──────────────
          Le corsie Immagine e Video sono uscite il 2026-12-09: generare ora
          si fa nello studio, con l'API di Higgsfield. */}
      <section className="lp-primo banco">
        <div className="banco-sinistra">
          <p className="corsia-free">{c.corsie.free}</p>
          <Ritaglio c={c} ricetta={ricetta} onRicetta={commuta} />
        </div>
        <div className="banco-centro" aria-hidden="true">
          {/* La mascotte scontornata di Ritaglio, non la clip del racconto:
              quella avanza con lo scorrimento e, ferma, mostra il poster
              col fondo. La mascotte in video è un minore (serve una clip
              in loop con l'alfa). */}
          <img
            className="banco-mascotte"
            src="/zack/zack-disegna.webp"
            srcSet="/zack/zack-disegna-360.webp 360w, /zack/zack-disegna.webp 720w"
            sizes="360px"
            alt=""
            width="720"
            height="720"
          />
        </div>
      </section>

      {/* ─── apertura ────────────────────────────────────────────────── */}
      <section className="lp-hero">
        <p className="kicker">{c.hero.kicker}</p>
        <h1>
          {c.hero.title.split('\n').map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </h1>
        <p className="lead">{c.hero.note}</p>
        <div className="lp-actions">
          <a className="lp-cta" href={APP_URL}>
            {c.hero.cta}
          </a>
          <span className="lp-price">{c.nav.price}</span>
        </div>
      </section>

      {/* ─── il racconto: il video sta fermo, le informazioni scorrono ──
          Zack fa una cosa sola per tutta la pagina; le uniche cose che si
          muovono davvero sono le parole. */}
      <div className="home-racconto">
        <HomeVideo clip={CLIP} sezioni={sezioni} />

        <div className="home-testi" data-alterna>
          {BLOCCHI.map((b, i) => (
            <section
              key={b.id}
              className="home-blocco"
              id={b.id}
              /* Si alterna: il vuoto dell'inquadratura c'è da tutte e due le
                 parti, e tenere tutto a sinistra farebbe sembrare i testi una
                 barra laterale invece che scritte dentro la scena. */
              data-lato={i % 2 ? 'destra' : 'sinistra'}
              ref={(el) => {
                sezioni.current[i] = el;
              }}
            >
              {b.render(c)}
            </section>
          ))}
        </div>
      </div>

      {/* ─── il confronto ────────────────────────────────────────────── */}
      <section className="lp-compare">
        <p className="kicker">{c.compare.kicker}</p>
        <h2>{c.compare.title}</h2>
        <div className="lp-rows">
          {c.compare.rows.map((r, i) => (
            <div key={r.name} className="lp-row" data-us={i === c.compare.rows.length - 1}>
              <b>{r.name}</b>
              <span className="lp-row-price">{r.price}</span>
              <span className="lp-row-note">{r.note}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ─── Brain: la cosa che nessuno può copiare ───────────────────── */}
      <section className="lp-brain">
        <img src="/zack/ebrain.webp" alt="" aria-hidden="true" width="800" height="800" loading="lazy" />
        <div>
          <p className="kicker">{c.brain.kicker}</p>
          <h2>{c.brain.title}</h2>
          <p>{c.brain.body}</p>
          <p className="lp-quote">{c.brain.pitch}</p>
          <p className="lp-note">{c.brain.note}</p>
        </div>
      </section>

      {/* ─── il cast ─────────────────────────────────────────────────── */}
      <section className="lp-cast">
        <p className="kicker">{c.cast.kicker}</p>
        <h2>{c.cast.title}</h2>
        <p>{c.cast.body}</p>
        <ul className="lp-facce">
          {CAST.map((n) => (
            <li key={n}>
              <img
                src={`/zack/cast/${n}-96.webp`}
                srcSet={`/zack/cast/${n}-96.webp 96w, /zack/cast/${n}.webp 512w`}
                sizes="88px"
                alt=""
                aria-hidden="true"
                width="96"
                height="96"
                loading="lazy"
              />
            </li>
          ))}
        </ul>
      </section>

      {/* ─── chiusura ────────────────────────────────────────────────── */}
      <section className="lp-final">
        <span className="rule" />
        <h2>{c.final.title}</h2>
        <p>{c.final.body}</p>
        <a className="lp-cta" href={APP_URL}>
          {c.final.cta}
        </a>
        {/* La firma di chi lo fa. JAYL non è il nome del prodotto: è il
            marchio dello studio, e un marchio sta in fondo, piccolo. */}
        <p className="lp-firma">
          <img src="/jayl-mark.svg" alt="JAYL" width="28" height="28" loading="lazy" />
          <span>{c.firma.studio}</span>
        </p>
        <p className="payoff">{c.final.payoff}</p>
      </section>
    </div>
  );
}
