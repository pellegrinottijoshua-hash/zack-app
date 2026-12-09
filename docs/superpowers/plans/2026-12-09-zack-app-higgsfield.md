# Zack App su Higgsfield — piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** uno studio personale che genera immagini e video con l'API di Higgsfield, pagati a generazione, con la pelle di Zack; resta lo scontorno della home.

**Architecture:** il server locale esistente (fastify, porta 5174, `/api` dal proxy di Vite) tiene la chiave e parla con Higgsfield; il catalogo dei modelli è un JSON generato da uno script che legge le pagine pubbliche; lo studio React nuovo (`src/studio/`) costruisce i moduli dallo schema di ogni modello.

**Tech Stack:** Node 22 (`node --test`, `--env-file-if-exists`), fastify 5, React 19, Vite 6, `fetch` nativo.

**Spec:** `docs/superpowers/specs/2026-12-09-zack-app-higgsfield-design.md`

## Global Constraints

- Chiave solo in `.env.local`: `HF_CREDENTIALS=id:secret`; header `Authorization: Key <id>:<secret>`; mai nel browser, mai nei log.
- Base API `https://api.higgsfield.ai`; stima `POST /estimate/<modello>` → `{ "usd": "0.094" }`; caricamento `POST /files/generate-upload-url` `{content_type}` → `{public_url, upload_url, upload_headers}`; stato `GET /requests/<id>/status`.
- Stati: `queued`, `in_progress` (non terminali); `completed`, `failed`, `nsfw`, `canceled` (terminali).
- Uscite: `images[].url`, `video.url`, `audio.url`/`audios[].url`.
- La parola «asset»; variabili CSS coi nomi dei ruoli (`--fondo`, `--inchiostro`, `--oro`); il colore non è mai l'unico segnale.
- Modelli visibili di partenza: `bytedance/seedance-2.5/text-to-video`, `bytedance/seedance-2.5/image-to-video`, `bytedance/seedance-2.5/reference-to-video`, `kling-video/v4.0/text-to-video`, `higgsfield-ai/soul/v2/standard`, `bytedance/seedream/v5.0/pro/text-to-image`.

## Review Focus

- Chiave mancante → `/api/hf/*` risponde 503 `{errore:'chiave-mancante'}` e lo studio lo dice, invece di rompersi.
- Generazione completata ma download fallito → il `.json` resta con `stato:'da-scaricare'` e gli URL; la galleria offre «riprova a scaricare».
- Stima che fallisce (rete, 4xx) → il tasto «genera» resta spento e si legge perché.
- Doppio clic su «genera» → una sola richiesta (`Idempotency-Key` per tentativo, tasto spento finché la richiesta è aperta).
- Schema con un campo media in array (`image_urls`) → si caricano più file, nell'ordine scelto.

---

### Task 1: Potatura

**Files:** delete `src/App.jsx`, `src/main.jsx`, `src/services.js`, `src/servizi/`, i componenti/engine/hooks/store non raggiunti dalla home, `worker/`, `server/jobs/`, `server/lib/library.js`, `py/`, `src/lib/api.js`, i test che li importano; modify `src/landing/Landing.jsx` (via le corsie Immagine e Video), `wrangler.jsonc` (solo asset statici), `package.json` (via `@supabase/supabase-js`, `@higgsfield/client`, `@stripe/*` se c'è, script `seedance:prova`), `server/index.js` (solo `/api/health`).

- [ ] Togli le corsie da `Landing.jsx`; ricalcola il grafo degli import da `src/landing/main.jsx`; cancella i file in `src/` che nessuno raggiunge (tieni `src/styles.css`, serve allo studio).
- [ ] Cancella i test che importano file cancellati; `npm test` verde.
- [ ] `npm run build` passa.
- [ ] Commit: `Potatura: via lo studio vecchio, il Worker e le corsie a pagamento`.

### Task 2: Catalogo dei modelli

**Files:** create `server/higgsfield/catalogo.js`, `scripts/catalogo-higgsfield.mjs`, `server/higgsfield/catalogo.json`, `test/fixtures/seedance-2.5.llms.txt`; test `test/catalogo.test.js`.

**Interfaces:**
- Produces: `estraiScheda(testo: string) → { id, nome, descrizione, endpoint, categoria, tipo: 'image'|'video'|'audio', schema: object, prezzo: string|null }`; `variantiDa(html: string, famiglia: string) → string[]` (id ordinati, senza `finalize-draft`); `catalogo.json` = `{ aggiornato: ISO, modelli: Scheda[] }`.

- [ ] Test: dalla fixture, `id === 'bytedance/seedance-2.5/text-to-video'`, `endpoint === 'https://api.higgsfield.ai/bytedance/seedance-2.5/text-to-video'`, `tipo === 'video'`, `schema.properties.duration.maximum === 30`, `prezzo` contiene `480p: $0.1177`; `variantiDa` su `'…bytedance/seedance-2.5/image-to-video…bytedance/seedance-2.5/finalize-draft…'` dà `['bytedance/seedance-2.5/image-to-video']`.
- [ ] `tipo` dalla categoria (`text2video`/`image2video` → video, `*2image` → image, `*audio*`/`*speech*` → audio).
- [ ] Script: famiglie dalla home `https://console.higgsfield.ai` (link `/models/<id>/playground`), varianti dalla pagina di ogni famiglia, scheda da `https://dash.higgsfield.ai/models/<id>/llms.txt`; salta chi non ha uno schema; scrive il JSON. Lancia e committa il risultato.
- [ ] Commit: `Catalogo: le schede dei modelli Higgsfield dalle pagine pubbliche`.

### Task 3: Client Higgsfield

**Files:** create `server/higgsfield/client.js`; test `test/hfClient.test.js`.

**Interfaces:**
- Produces: `creaClient({ credenziali: string, fetch? }) → { stima(id, parametri) → number (usd), genera(id, parametri, chiaveIdem) → { requestId, stato }, stato(requestId) → { stato, uscite: {url,tipo}[], errore? }, caricaUrl(contentType) → { publicUrl, uploadUrl, uploadHeaders } }`; `usciteDa(json) → {url, tipo}[]`; errori con `code` (`'chiave-mancante'`, `'http'` + `status`).

- [ ] Test con `fetch` finto: header `Authorization: Key a:b`; `stima` legge `usd` come numero; `genera` manda `Idempotency-Key`; `usciteDa` copre immagini, video, audio; `creaClient({credenziali:''})` lancia `chiave-mancante`; il messaggio d'errore non contiene mai la chiave.
- [ ] Commit: `Client Higgsfield: stima, genera, stato, caricamento`.

### Task 4: Galleria e preferenze su disco

**Files:** create `server/higgsfield/galleria.js`, `server/higgsfield/preferenze.js`; tests `test/galleria.test.js`, `test/preferenze.test.js`.

**Interfaces:**
- Produces: `registraRichiesta(dir, meta) → id`; `completaRichiesta(dir, id, uscite, fetch?) → Asset` (scarica i file, `stato:'pronto'`; se il download fallisce `stato:'da-scaricare'`); `elencaGalleria(dir) → Asset[]` (più recente primo). `Asset = { id, modello, tipo, prompt, parametri, prezzoStimato, creatoIl, stato, requestId, file: string[], urlRemoti: string[] }`. `leggiPreferenze(file) → { visibili: string[] }` (default i sei della Global Constraints), `salvaPreferenze(file, prefs)`.
- [ ] Test in cartella temporanea: registra → completa con `fetch` finto → elenca; download che fallisce lascia `da-scaricare`; preferenze di default e salvataggio.
- [ ] Commit: `Galleria e preferenze su disco`.

### Task 5: Le rotte del server

**Files:** create `server/higgsfield/rotte.js`; modify `server/index.js`, `server/lib/paths.js` (`GENERATI = LIBRARY/generati`, `PREFERENZE = LIBRARY/preferenze.json`), `package.json` (`dev:api`: `node --env-file-if-exists=.env.local server/index.js`); test `test/rotte.test.js`.

**Interfaces:**
- Consumes: Task 2–4.
- Produces: `GET /api/hf/catalogo` → `{ modelli, visibili }`; `PUT /api/hf/preferenze` `{visibili}`; `POST /api/hf/stima` `{modello, parametri}` → `{usd}`; `POST /api/hf/carica` (multipart, un file) → `{url}`; `POST /api/hf/genera` `{modello, parametri, prezzoStimato, chiaveIdem}` → `{id, requestId}`; `GET /api/hf/stato/:id` → `Asset`; `GET /api/hf/galleria` → `Asset[]`; `GET /api/hf/file/:nome` (solo nomi dentro `GENERATI`).
- [ ] Test con `app.inject` e client finto: senza chiave → 503 `chiave-mancante`; modello fuori catalogo → 400; `file/../x` → 400; il giro genera → stato `completed` → asset `pronto`.
- [ ] Commit: `Server: le rotte di Higgsfield`.

### Task 6: Lo studio

**Files:** create `src/studio/main.jsx`, `Studio.jsx`, `Crea.jsx`, `Galleria.jsx`, `Modelli.jsx`, `Scontorna.jsx`, `campi.js`, `api.js`, `studio.css`; modify `app/index.html` (entra `src/studio/main.jsx`); test `test/campi.test.js`.

**Interfaces:**
- Produces: `campiDaSchema(schema) → Campo[]` con `Campo = { nome, etichetta, tipo: 'testo'|'scelta'|'numero'|'interruttore'|'media', media?: 'image'|'video'|'audio', multiplo?: boolean, opzioni?, min?, max?, predefinito?, avanzato: boolean }`; `valoriIniziali(schema) → object`.
- [ ] Test: `prompt` → `testo`; `aspect_ratio` enum → `scelta`; `duration` → `numero` 4–30; `generate_audio` → `interruttore`; `image_url` → `media:'image'`; `image_urls` (array) → `multiplo:true`; `seed`, `bitrate_mode`, `output_format`, `draft` → `avanzato:true`.
- [ ] Studio: barra con Zack mascotte (`/zack/tasto-zack.webp`) e quattro schede; Crea = modello (solo visibili) → campi → stima (rifatta 600 ms dopo l'ultimo cambio) → «Genera · $x.xx» → attesa con polling 2 s→10 s → risultato; Galleria = griglia, apri, scarica, «riprova a scaricare»; Modelli = elenco per tipo con interruttore; Scontorna = `Ritaglio` della home.
- [ ] Verifica nel browser: avvio senza chiave mostra l'avviso; con una stima finta il tasto si accende; screenshot.
- [ ] Commit: `Studio: Crea, Galleria, Modelli, Scontorna`.

### Task 7: Documenti

- [ ] Riscrivi `RIPRENDI-QUI.md` (cos'è adesso, come si avvia, dove sta la chiave, cosa manca); aggiorna la memoria del progetto.
- [ ] Commit: `docs: riprendi-qui per lo studio Higgsfield`.
