# RIPRENDI QUI — ZACK APP (9 dicembre 2026)

Zack App è un **Higgsfield semplificato** sull'API di Higgsfield, con la pelle di Zack. Genera immagini e video pagati a generazione, in dollari, dal saldo API. Il saldo è separato dai crediti dell'abbonamento. Lo usa Joshua sul suo Mac.

- **Ramo:** `higgsfield-studio`, non ancora su `main`. Su `main` push vuol dire deploy.
- **Tag:** `prima-di-higgsfield` contiene tutta l'app vecchia: studio, Worker, conto, Seedance BytePlus, Google.
- **Avvio:** `npm run dev`. `/app/` è lo studio, `/` la home con lo scontorno gratis.
- **Chiave:**
  - si crea su console.higgsfield.ai;
  - va in `.env.local` come `HF_CREDENTIALS=id:secret`;
  - la legge solo il server locale (porta 5174) e il browser non la vede.
- **Controlli:** `npm test` (318 verdi) e `npm run build` prima di ogni commit.

## Com'è fatto
- `server/higgsfield/`:
  - `client.js`: stima, genera, stato, caricamento;
  - `galleria.js`: asset in `library/generati/`, un `.json` per asset più i file;
  - `preferenze.js`: i modelli accesi;
  - `rotte.js`: le rotte `/api/hf/*`.
- `server/higgsfield/catalogo.json`: 59 modelli (15 immagine, 44 video) letti dalle pagine pubbliche. Si rifà con `npm run catalogo`.
- `src/studio/`, con quattro schede:
  - **Crea:** il modulo nasce dallo schema del modello (`campi.js`); la stima di Higgsfield sta sul tasto Genera.
  - **Galleria:** Scarica, Rifai, Elimina, Riprova a scaricare.
  - **Modelli:** gli interruttori.
  - **Scontorna:** il `Ritaglio` della home.

## Regole
- Le generazioni a pagamento le lancia Joshua.
- La parola è «asset».
- Il colore non è mai l'unico segnale.
- Su `main` push vuol dire deploy. Lì `wrangler.jsonc` pubblica solo i file statici, perché il Worker non c'è più.

## Cosa manca
1. Prima prova vera con la chiave: una Seedance 2.5 a 480p da 4 s costa circa $0.47.
2. Unire `higgsfield-studio` su `main` dopo la prova. Il deploy pubblica la home: lo studio, su un sito senza server, mostra «server locale non risponde».
3. Rimandati da Joshua: canone e prompt di Zack preimpostati, altri progetti, audio (oggi l'API non ha modelli audio), un'immagine della galleria come reference.
