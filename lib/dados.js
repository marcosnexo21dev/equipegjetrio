/*
 * Onde ficam os dados do site: um arquivo só, privado, no Vercel Blob (aba Storage do projeto).
 * Formato: { config, admin, reservas }. Quem abre o site nunca lê este arquivo direto.
 */
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { dangerouslyDeleteByTag } from '@vercel/functions';

process.env.VERCEL_BLOB_RETRIES ??= '2'; // o padrão da biblioteca insiste por tempo demais

const ARQUIVO = 'dados.json';
const DOIS_ANOS = 730 * 864e5;
/** Etiqueta da resposta guardada na rede da Vercel. Qualquer gravação joga essa cópia fora. */
export const ETIQUETA = 'equipe-g';

export const ligado = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

export async function ler() {
  const r = await get(ARQUIVO, { access: 'private', useCache: false });
  if (!r) return { dados: { config: null, admin: null, reservas: [] }, marca: '' };
  return { dados: await new Response(r.stream).json(), marca: r.blob.etag.replace(/^W\//, '') };
}

/** Lê, muda e grava. Se alguém gravou no meio do caminho, começa de novo com os dados novos. */
export async function mudar(fazer) {
  for (let vez = 0; vez < 6; vez++) {
    const { dados, marca } = await ler();
    const resposta = await fazer(dados);
    const limite = new Date(Date.now() - DOIS_ANOS).toISOString().slice(0, 10);
    dados.reservas = dados.reservas.filter((r) => r.data >= limite);
    try {
      await put(ARQUIVO, JSON.stringify(dados), { access: 'private', contentType: 'application/json', ...(marca ? { ifMatch: marca } : { allowOverwrite: false }) });
    } catch (e) {
      const chocou = e instanceof BlobPreconditionFailedError || (!marca && /already exists/i.test(e.message));
      if (!chocou) throw e;
      await new Promise((ok) => setTimeout(ok, 30 + Math.random() * 90 * (vez + 1)));
      continue;
    }
    await dangerouslyDeleteByTag(ETIQUETA).catch((e) => console.error('limpar cópia', e));
    return resposta;
  }
  throw new Error('muitas gravações ao mesmo tempo');
}
