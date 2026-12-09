/**
 * Quali modelli si vedono nello studio. Gli altri restano nel catalogo,
 * nascosti, e si riaccendono dalla scheda Modelli.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** I sei di partenza: quelli che Joshua usa davvero (2026-12-09). */
export const VISIBILI_DI_PARTENZA = [
  'bytedance/seedance-2.5/text-to-video',
  'bytedance/seedance-2.5/image-to-video',
  'bytedance/seedance-2.5/reference-to-video',
  'kling-video/v4.0/text-to-video',
  'higgsfield-ai/soul/v2/standard',
  'bytedance/seedream/v5.0/pro/text-to-image',
];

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
