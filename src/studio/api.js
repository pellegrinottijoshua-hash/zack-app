/** Le chiamate al server (locale sul Mac, il Worker online). Ogni errore porta il messaggio del server. */
async function chiama(url, init) {
  const res = await fetch(url, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(json.messaggio || `Errore ${res.status}`);
    e.codice = json.errore;
    throw e;
  }
  return json;
}

const json = (metodo, corpo) => ({
  method: metodo,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(corpo),
});

export const api = {
  catalogo: () => chiama('/api/hf/catalogo'),
  entra: (chiave) => chiama('/api/hf/chiave', json('POST', { chiave })),
  esci: () => chiama('/api/hf/chiave', { method: 'DELETE' }),
  preferenze: (visibili) => chiama('/api/hf/preferenze', json('PUT', { visibili })),
  stima: (modello, parametri) => chiama('/api/hf/stima', json('POST', { modello, parametri })),
  genera: (corpo) => chiama('/api/hf/genera', json('POST', corpo)),
  stato: (id) => chiama(`/api/hf/stato/${id}`),
  galleria: () => chiama('/api/hf/galleria'),
  elimina: (id) => chiama(`/api/hf/asset/${id}`, { method: 'DELETE' }),
  riusa: (nome) => chiama('/api/hf/riusa', json('POST', { nome })),
  carica(file) {
    const dati = new FormData();
    dati.append('file', file);
    return chiama('/api/hf/carica', { method: 'POST', body: dati });
  },
};

export const fileUrl = (nome) => `/api/hf/file/${nome}`;

/** Dollari leggibili: due decimali, tre quando sotto il dollaro il terzo conta ($0.094). */
export function usd(n) {
  if (n == null || !Number.isFinite(n)) return '';
  const due = n.toFixed(2);
  return n < 1 && Math.abs(Number(due) - n) > 1e-9 ? `$${Number(n.toFixed(3))}` : `$${due}`;
}
