# Zack App su Higgsfield — design

Data: 2026-12-09. Approvato da Joshua in chat («Sì, parti»).

## Intento

Un Higgsfield semplificato e personale. Si generano immagini e video, e audio se
il catalogo lo offre, con l'**API di Higgsfield**. Ogni generazione si paga a
parte, in dollari, dal saldo API di Joshua, che è separato dall'abbonamento e
dai suoi crediti. La pelle è quella di Zack: panna, nero e oro, con Zack come
mascotte. Il primo utente è Joshua, sul suo Mac.

## Obiettivi

- **Crea**: scegli il modello; il modulo nasce dallo schema del modello; aggiungi
  le reference se il modello le accetta; vedi la stima del prezzo; generi,
  aspetti e vedi il risultato.
- **Galleria**: ogni risultato viene scaricato sul disco con i suoi dati
  (modello, prompt, parametri, prezzo, data).
- **Modelli**: il catalogo dell'API, con un interruttore per nascondere i
  modelli che non usi.
- **Scontorna**: resta, ed è quello della home (`Ritaglio`).

## Fuori, per ora

- Il canone per progetto (prompt, personaggi, reference preimpostate): si
  aggiunge dopo.
- Account, crediti, Stripe, Supabase, il pubblico, la pubblicazione online.
- Brain, Vettoriale con l'editor SVG, Filmato, Vocale, Effetti.
- Google (Nano Banana), BytePlus, ElevenLabs.

## Da non fare mai

- La chiave nel browser.
- Pagare senza aver visto il prezzo.
- Perdere un file pagato: Higgsfield tiene i risultati circa 7 giorni, quindi
  si scaricano subito.

## Vincoli

- La chiave sta in `.env.local` come `HF_CREDENTIALS=id:secret`, ignorato da
  git, e la legge soltanto il server locale.
- La stima arriva da `POST https://api.higgsfield.ai/estimate/<modello>` con gli
  stessi parametri della generazione.
- Restano le regole del progetto: la parola «asset», la palette con i nomi dei
  ruoli (`--fondo`, `--inchiostro`), il colore che non è mai l'unico segnale.

## Approcci

1. **Ripulire `App.jsx`** (4.178 righe, sei servizi e il conto intrecciati).
   Scartato: si spenderebbe di più a districare che a scrivere da capo.
2. **Uno studio nuovo e piccolo accanto alla home**, che riusa lo scontorno
   della home. **Scelto.**
3. **Le chiamate dal Worker di Cloudflare.** Scartato per ora: serve solo
   online. Per un utente solo, sul suo Mac, basta il server locale che esiste
   già (fastify, porta 5174, `/api` passa dal proxy di Vite).

## Il disegno

- **Catalogo.** `scripts/catalogo-higgsfield.mjs` legge le pagine pubbliche dei
  modelli (`console.higgsfield.ai/models/<id>/playground` per trovare le varianti,
  `dash.higgsfield.ai/models/<id>/llms.txt` per ognuna) e scrive
  `server/higgsfield/catalogo.json`: id, nome, descrizione, endpoint, tipo,
  schema degli input e prezzo pubblico, se c'è. Si rilancia quando escono
  modelli nuovi; non serve la chiave.
- **Server locale.** Rotte: `/api/hf/catalogo`, `/api/hf/preferenze` (i
  modelli visibili, salvati su disco), `/api/hf/stima`, `/api/hf/carica`
  (l'URL presigned di Higgsfield per le reference), `/api/hf/genera`,
  `/api/hf/stato/:id` (a `completed` scarica in galleria), `/api/hf/galleria`
  e i file della galleria.
- **Galleria su disco.** Nella libreria esistente (`server/lib/paths.js`),
  cartella `generati/`: il file e un `.json` accanto con modello, prompt,
  parametri, prezzo stimato, data e `request_id`.
- **Studio** (`app/index.html` → `src/studio/`). Schede: Crea · Galleria ·
  Modelli · Scontorna. Il modulo si genera dallo schema: `prompt` → area di
  testo; `enum` → bottoni; interi e numeri → campo con minimo e massimo;
  booleani → interruttore; i campi media (`*_url`, `*_urls`, `image*`,
  `video*`, `audio*`) → caricamento.
- **Potatura.** Il tag `prima-di-higgsfield` conserva tutto. Si tolgono
  `App.jsx` e ciò che non raggiungono né la home né lo studio nuovo: servizi,
  componenti, engine e test; il Worker (conto, video, voce, fornitori);
  Supabase e Stripe; nella home le corsie Immagine e Video. Restano lo
  scontorno e il racconto.

## Lasciato a chi costruisce

- La disposizione dentro la pelle e quali campi vanno sotto «avanzati».
- Il ritmo dell'attesa durante la generazione (polling con pause crescenti).
