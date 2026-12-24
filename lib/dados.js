/*
 * Onde ficam os dados do site: um banco Upstash Redis, ligado no projeto pela aba Storage da Vercel.
 *   equipe-g:config    preços, horários e contato
 *   equipe-g:admin     login do painel, se a senha já foi trocada
 *   equipe-g:reservas  uma entrada por pedido
 *   equipe-g:vez       sobe a cada gravação; é como o painel percebe que algo mudou
 */
import { dangerouslyDeleteByTag } from '@vercel/functions';

const K = { config: 'equipe-g:config', admin: 'equipe-g:admin', reservas: 'equipe-g:reservas', vez: 'equipe-g:vez' };
const DOIS_ANOS = 730 * 864e5;
/** Etiqueta da resposta guardada na rede da Vercel. Qualquer gravação joga essa cópia fora. */
export const ETIQUETA = 'equipe-g';

/** Acha o endereço e a chave do banco, qualquer que seja o prefixo escolhido na Vercel. */
function acesso() {
  const e = process.env, nome = Object.keys(e).find((n) => /(^|_)(KV_REST_API_URL|REDIS_REST_URL)$/.test(n) && e[n] && e[n.replace(/_URL$/, '_TOKEN')]);
  return nome ? { url: e[nome].replace(/\/$/, ''), chave: e[nome.replace(/_URL$/, '_TOKEN')] } : null;
}
export const ligado = () => Boolean(acesso());

/** Manda os comandos juntos: ou todos valem, ou nenhum. */
async function redis(comandos) {
  const a = acesso();
  const r = await fetch(`${a.url}/multi-exec`, { method: 'POST', headers: { Authorization: `Bearer ${a.chave}`, 'Content-Type': 'application/json' }, body: JSON.stringify(comandos), cache: 'no-store', signal: AbortSignal.timeout(8000) });
  const dados = await r.json();
  const erro = !Array.isArray(dados) ? dados?.error || r.status : dados.find((d) => d.error)?.error;
  if (!r.ok || erro) throw new Error(`banco: ${erro || r.status}`);
  return dados.map((d) => d.result);
}

const abrir = (t) => (t ? JSON.parse(t) : null);

export async function ler() {
  const [config, admin, lista, vez] = await redis([['GET', K.config], ['GET', K.admin], ['HGETALL', K.reservas], ['GET', K.vez]]);
  const reservas = [];
  for (let i = 1; i < (lista || []).length; i += 2) reservas.push(JSON.parse(lista[i])); // vem como campo, valor, campo, valor...
  return { dados: { config: abrir(config), admin: abrir(admin), reservas }, marca: String(vez || 0) };
}

/** Lê, deixa mudar e grava só o que mudou. Cada pedido é uma entrada, então dois ao mesmo tempo não se apagam. */
export async function mudar(fazer) {
  const { dados } = await ler();
  const antes = { config: JSON.stringify(dados.config), admin: JSON.stringify(dados.admin), reservas: new Map(dados.reservas.map((r) => [r.id, JSON.stringify(r)])) };
  const resposta = await fazer(dados);
  const comandos = [];
  for (const k of ['config', 'admin']) { const t = JSON.stringify(dados[k]); if (t !== antes[k]) comandos.push(['SET', K[k], t]); }
  const limite = new Date(Date.now() - DOIS_ANOS).toISOString().slice(0, 10), agora = new Map(dados.reservas.filter((r) => r.data >= limite).map((r) => [r.id, JSON.stringify(r)]));
  const entram = [...agora].filter(([id, t]) => antes.reservas.get(id) !== t), saem = [...antes.reservas.keys()].filter((id) => !agora.has(id));
  if (entram.length) comandos.push(['HSET', K.reservas, ...entram.flat()]);
  if (saem.length) comandos.push(['HDEL', K.reservas, ...saem]);
  if (comandos.length) {
    await redis([...comandos, ['INCR', K.vez]]);
    await dangerouslyDeleteByTag(ETIQUETA).catch((e) => console.error('limpar cópia', e));
  }
  return resposta;
}
