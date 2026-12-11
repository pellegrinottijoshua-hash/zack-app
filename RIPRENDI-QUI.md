# RIPRENDI QUI — ZACK APP (11 dicembre 2026)

Zack App è un **Higgsfield semplificato** sull'API di Higgsfield, con la pelle di Zack. Genera immagini e video pagati a generazione, in dollari, dal saldo API. Il saldo è separato dai crediti dell'abbonamento. Lo usa Joshua sul suo Mac.

- **Ramo:** `higgsfield-studio`, non ancora su `main`. Su `main` push vuol dire deploy.
- **Tag:** `prima-di-higgsfield` contiene tutta l'app vecchia.
- **Avvio:** `npm run dev`. `/app/` è lo studio, `/` la home con lo scontorno gratis.
- **Chiave:** è in `.env.local` (`HF_CREDENTIALS=id:secret`, fuori da git), verificata l'11/12 con stime gratis. La legge solo il server locale (5174).
- **Controlli:** `npm test` (323 verdi) e `npm run build` prima di ogni commit.
- **Nano Banana:** Higgsfield non lo apre all'API (`nano-banana-pro` → 503 `model_disabled`, gli altri 404). Da qui non si accende.

## Com'è fatto
- `server/higgsfield/`: `client.js` (stima, genera, stato, caricamento), `prezzo.js` (prezzo dei video dal listino al secondo), `galleria.js` (asset in `library/generati/`), `preferenze.js`, `rotte.js` (`/api/hf/*`, con `riusa` che ricarica un asset come reference).
- `src/studio/`, tre schede:
  - **Crea:** pannello a sinistra (tipo, modello col suo personaggio, modalità, caselle, prompt, pillole, Genera in fondo) e flusso a destra a colonne. Tessere: in attesa il personaggio del modello in 3D, pronte con Scarica/Anima/Rifai; un clic apre il visore. Trascinare una tessera su una casella la usa come reference.
  - **Modelli:** carte per famiglia con volto e interruttore.
  - **Scontorna:** il `Ritaglio` della home.
- `zack.js` assegna i personaggi ai modelli; `Occhi.jsx` sono gli occhi del logo in testa (annoiato, concentrato quando genera, soldi sul Genera, stelle a fine lavoro, dispiaciuto se fallisce).
- Gli asset di Zack in `public/zack/studio/` si rifanno con `scripts/prepara-zack-studio.sh` (clip 3D d'attesa, volti, logo, occhi).

## Regole
- Le generazioni a pagamento le lancia Joshua.
- La parola è «asset». Il colore non è mai l'unico segnale.
- Zack si prende dalle tavole e dai video ufficiali, mai ridisegnato in codice.

## Cosa manca
1. Prima prova vera con la chiave (la lancia Joshua): Seedance 2.5 a 480p da 4 s ≈ $0.47.
2. Unire `higgsfield-studio` su `main` dopo la prova.
3. Rimandati: canone e prompt di Zack preimpostati, altri progetti, audio.
