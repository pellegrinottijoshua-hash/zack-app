/**
 * Quali modelli si vedono nello studio. Gli altri restano nel catalogo,
 * nascosti, e si riaccendono dalla scheda Modelli.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export { VISIBILI_DI_PARTENZA } from './visibili.js';
import { VISIBILI_DI_PARTENZA } from './visibili.js';

export async function leggiPreferenze(file) {
  try {
    const p = JSON.parse(await readFile(file, 'utf8'));
    if (Array.isArray(p.visibili)) return { visibili: p.visibili.filter((x) => typeof x === 'string') };
  } catch {
    /* nessun file ancora, o rovinato: si riparte dai sei */
  }
  return { visibili: [...VISIBILI_DI_PARTENZA] };
}

export async function salvaPreferenze(file, { visibili }) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify({ visibili }, null, 2)}\n`);
  await rename(tmp, file);
  return { visibili };
}
