/*
 * Equipe G Jet Ski: servidor do site na Vercel.
 *
 * Recebe os pedidos, cuida do login do painel e entrega preços e horários. Os dados ficam em lib/dados.js.
 * O login inicial vem das variáveis ADMIN_EMAIL, ADMIN_SAL e ADMIN_HASH do projeto; nada de senha no código.
 * Se o armazenamento falhar, o site continua: o pedido abre no WhatsApp do mesmo jeito.
 */
import crypto from 'node:crypto';
import { ETIQUETA, ler, ligado, mudar } from '../../lib/dados';

export const config = { api: { bodyParser: { sizeLimit: '64kb' } } };

/* ---------- valores de fábrica ---------- */

const CONFIG_INICIAL = {
  whats: '5521997010058',
  insta: 'goirmc',
  local: '',
  abre: '09:00',
  fecha: '17:00',
  passo: 30,
  antecedencia: 1,
  jets: 6,
  dias: [0, 1, 2, 3, 4, 5, 6],
  bloqueados: [],
  pacotes: [
    { id: '10m', nome: '10 minutos', min: 10, preco: 180, ativo: true },
    { id: '30m', nome: '30 minutos', min: 30, preco: 450, ativo: true },
    { id: '1h', nome: '1 hora', min: 60, preco: 800, ativo: true },
    { id: '2h', nome: '2 horas', min: 120, preco: 1500, ativo: true },
    { id: 'dia', nome: 'Dia todo', min: 480, preco: 3500, ativo: true },
  ],
};
const DIAS_CONECTADO = 30;
const PEDIDOS_POR_DIA = 60; // acima disso o pedido vai só pelo Zap, pra ninguém encher o armazenamento de propósito

class Erro extends Error {
  constructor(codigo, mensagem) { super(mensagem); this.codigo = codigo; }
}
const juntar = (salvo) => ({ ...CONFIG_INICIAL, ...(salvo || {}) });
const ocupa = (r) => r.status === 'confirmado' || r.status === 'feito';

/* ---------- login ---------- */

const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const iguais = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
const embaralhar = (senha, sal) => crypto.scryptSync(senha, Buffer.from(sal, 'hex'), 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('hex');

/**
 * O login salvo pelo painel vale mais que o inicial. A versão sobe a cada troca de senha.
 * Esqueceu a senha? Trocar ADMIN_SAL e ADMIN_HASH na Vercel e publicar de novo faz o login inicial voltar a valer.
 */
const base = () => sha(process.env.ADMIN_HASH).slice(0, 16);
function dono(dados) {
  const { ADMIN_EMAIL: email, ADMIN_SAL: sal, ADMIN_HASH: hash } = process.env;
  if (!email || !sal || !hash) throw new Erro(503, 'O login do painel ainda não foi configurado na Vercel.');
  return dados.admin?.base === base() ? dados.admin : { email: email.toLowerCase(), sal, hash, versao: 0 };
}
const assinar = (t) => crypto.createHmac('sha256', `${process.env.ADMIN_SAL}${process.env.ADMIN_HASH}`).update(t).digest('base64url');

/** A sessão é um cookie assinado, com prazo e com a versão da senha. Trocou a senha, os outros aparelhos saem. */
function abrirSessao(req, res, versao, fica) {
  const dura = fica ? DIAS_CONECTADO * 86400 : 12 * 3600;
  const corpo = Buffer.from(JSON.stringify({ versao, fica, ate: Date.now() + dura * 1000, n: crypto.randomBytes(9).toString('base64url') })).toString('base64url');
  porCookie(req, res, `${corpo}.${assinar(corpo)}`, fica ? dura : null);
  return assinar(`token:${corpo}`);
}
/** Sem prazo, o navegador esquece o login quando fecha. */
function porCookie(req, res, valor, segundos) {
  const seguro = process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `equipeg=${valor}; Path=/; HttpOnly; SameSite=Strict${segundos === null ? '' : `; Max-Age=${segundos}`}${seguro}`);
}
/** Confere a assinatura antes de ler qualquer dado, pra cookie falso não gastar armazenamento. */
function sessao(req, grava) {
  const [, corpo, selo] = /(?:^|;\s*)equipeg=([\w-]+)\.([\w-]+)/.exec(req.headers.cookie || '') || [];
  if (!corpo || !process.env.ADMIN_HASH || !iguais(selo, assinar(corpo))) throw new Erro(401, 'Entre no painel de novo.');
  const s = JSON.parse(Buffer.from(corpo, 'base64url'));
  if (!(s.ate > Date.now())) throw new Erro(401, 'Entre no painel de novo.');
  s.token = assinar(`token:${corpo}`);
  if (grava && !iguais(s.token, req.headers['x-token'] || '')) throw new Erro(403, 'Entre no painel de novo.');
  return s;
}
const valer = (s, dados) => { if (s.versao !== dono(dados).versao) throw new Erro(401, 'Entre no painel de novo.'); };

/* ---------- freio de tentativas, na memória do servidor ---------- */

const vezes = new Map();
const deQuem = (req, tipo) => `${tipo}:${sha(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || '')}`;
function dentroDoLimite(req, tipo, maximo, segundos) {
  const chave = deQuem(req, tipo), agora = Date.now();
  if (vezes.size > 5000) for (const [k, v] of vezes) if (v.ate < agora) vezes.delete(k);
  const v = vezes.get(chave);
  if (!v || v.ate < agora) { vezes.set(chave, { n: 1, ate: agora + segundos * 1000 }); return true; }
  v.n += 1; return v.n <= maximo;
}

/* ---------- regras de horário, sempre no fuso do Rio ---------- */

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/, DATA = /^\d{4}-\d{2}-\d{2}$/;
const min = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function agora() { const p = Object.fromEntries(fmt.formatToParts(new Date()).map((x) => [x.type, x.value])); return { data: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) }; }
const utc = (d) => new Date(`${d}T00:00:00Z`);
const valida = (d) => DATA.test(d) && !Number.isNaN(utc(d).getTime()) && utc(d).toISOString().slice(0, 10) === d;

function naAgua(ocupados, data, ini, fim) {
  let maior = 0;
  for (let t = ini; t < fim; t += 10) {
    const n = ocupados.reduce((s, r) => s + (r.data === data && t >= min(r.hora) && t < min(r.hora) + r.min ? r.jets : 0), 0);
    maior = Math.max(maior, n);
  }
  return maior;
}

function problema(c, ocupados, p, data, hora, jets) {
  if (!valida(data)) return 'Escolha um dia válido.';
  const a = agora(), distancia = (utc(data) - utc(a.data)) / 864e5;
  if (distancia < 0 || distancia > 180) return 'Escolha um dia válido.';
  if (!c.dias.includes(utc(data).getUTCDay()) || c.bloqueados.includes(data)) return 'Não tem rolê nesse dia. Escolha outro.';
  if (!HORA.test(hora)) return 'Escolha uma hora válida.';
  const ini = min(hora), abre = min(c.abre), fecha = min(c.fecha), diaTodo = p.min >= fecha - abre;
  if (ini < abre || (diaTodo ? ini !== abre : ini + p.min > fecha)) return 'Esse horário não está disponível.';
  if (distancia * 1440 + ini < a.min + c.antecedencia * 60 - 1) return 'Esse horário já passou. Escolha outro.';
  if (!Number.isInteger(jets) || jets < 1 || jets > c.jets) return 'Quantidade de jets inválida.';
  if (naAgua(ocupados, data, ini, Math.min(ini + p.min, Math.max(fecha, ini + 10))) + jets > c.jets) return 'Esse horário acabou de lotar. Escolha outro.';
  return '';
}

/* ---------- limpeza do que chega ---------- */

const texto = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, n) : '');
const digitos = (v, n) => String(v ?? '').replace(/\D/g, '').slice(0, n);
const entre = (v, a, b, falta) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : falta; };
const um = (v, op, falta) => (op.includes(v) ? v : falta);

function limparConfig(n, atual) {
  const c = { ...atual };
  if ('whats' in n) { const w = digitos(n.whats, 20); if (w.length < 12 || w.length > 13) throw new Erro(422, 'Confira o número do WhatsApp: precisa ter DDD e o número completo.'); c.whats = w; }
  if ('insta' in n) c.insta = String(n.insta ?? '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 30);
  if ('local' in n) c.local = texto(n.local, 160);
  for (const k of ['abre', 'fecha']) if (HORA.test(n[k] || '')) c[k] = n[k];
  if (min(c.fecha) - min(c.abre) < 60) throw new Erro(422, 'O horário de fechar precisa ser depois do de abrir.');
  c.passo = um(Number(n.passo), [10, 15, 20, 30, 60], c.passo);
  if ('antecedencia' in n) c.antecedencia = entre(n.antecedencia, 0, 72, c.antecedencia);
  if ('jets' in n) c.jets = Math.round(entre(n.jets, 1, 50, c.jets));
  if (Array.isArray(n.dias)) c.dias = [...new Set(n.dias.map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (Array.isArray(n.bloqueados)) c.bloqueados = [...new Set(n.bloqueados.filter((d) => typeof d === 'string' && valida(d)))].sort().slice(0, 400);
  if (Array.isArray(n.pacotes)) c.pacotes = c.pacotes.map((p) => { const m = n.pacotes.find((x) => x && x.id === p.id); return m ? { ...p, nome: texto(m.nome, 24) || p.nome, min: Math.round(entre(m.min, 5, 1440, p.min)), preco: Math.round(entre(m.preco, 0, 100000, p.preco)), ativo: 'ativo' in m ? !!m.ativo : p.ativo } : p; });
  return c;
}

/* ---------- ações ---------- */

const versaoDe = (marca) => sha(marca).slice(0, 12);

const acoes = {
  /* O que o site público precisa. Nunca nome nem telefone de cliente. Fica guardado na rede da Vercel até alguém gravar. */
  async 'GET publico'(req, res) {
    const { dados, marca } = await ler(), hoje = agora().data;
    res.setHeader('Vercel-CDN-Cache-Control', 'max-age=600');
    res.setHeader('Vercel-Cache-Tag', ETIQUETA);
    return { config: juntar(dados.config), ocupados: dados.reservas.filter((r) => r.data >= hoje && ocupa(r)).map(({ data, hora, min: m, jets }) => ({ data, hora, min: m, jets })), versao: versaoDe(marca) };
  },

  async 'POST pedido'(req) {
    const p = req.body, id = crypto.randomBytes(8).toString('hex'), nome = texto(p.nome, 60), jets = Number(p.jets ?? 1), codigo = String(p.codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (p.site) return {}; // campo invisível: só robô preenche
    if (!CONFIG_INICIAL.pacotes.some((x) => x.id === p.pacote)) throw new Erro(422, 'Escolha o tempo do rolê.');
    if (nome.length < 2) throw new Erro(422, 'Escreva seu nome.');
    if (!dentroDoLimite(req, 'pedido', 12, 3600)) throw new Erro(429, 'Muitos pedidos seguidos. Chame a gente direto no Zap.');
    return mudar((dados) => {
      const c = juntar(dados.config), pac = c.pacotes.find((x) => x.id === p.pacote && x.ativo), ontem = new Date(Date.now() - 864e5).toISOString();
      if (!pac) throw new Erro(422, 'Escolha o tempo do rolê.');
      const erro = problema(c, dados.reservas.filter(ocupa), pac, String(p.data || ''), String(p.hora || ''), jets);
      if (erro) throw new Erro(409, erro);
      if (dados.reservas.filter((r) => r.origem === 'site' && r.criado > ontem).length >= PEDIDOS_POR_DIA) throw new Erro(429, 'Muitos pedidos seguidos. Chame a gente direto no Zap.');
      const r = {
        id, codigo: codigo.length === 4 ? codigo : id.slice(0, 4).toUpperCase(), pacote: pac.id, pacoteNome: pac.nome, min: pac.min, data: p.data, hora: p.hora, jets,
        nome, fone: digitos(p.fone, 13), hab: um(p.hab, ['tem', 'nao'], ''), obs: texto(p.obs, 300), total: pac.preco * jets, status: 'novo', origem: 'site', criado: new Date().toISOString(),
      };
      if (!dados.reservas.some((x) => x.id === id)) dados.reservas.push(r);
      return { codigo: r.codigo };
    });
  },

  async 'POST entrar'(req, res) {
    if (!dentroDoLimite(req, 'login', 8, 900)) throw new Erro(429, 'Muitas tentativas. Espere 15 minutos e tente de novo.');
    const a = dono((await ler()).dados), senha = typeof req.body.senha === 'string' ? req.body.senha.slice(0, 200) : '';
    const certa = iguais(embaralhar(senha, a.sal), a.hash);
    if (!certa || !iguais(texto(req.body.email, 120).toLowerCase(), a.email)) throw new Erro(401, 'E-mail ou senha não conferem.');
    vezes.delete(deQuem(req, 'login'));
    return { token: abrirSessao(req, res, a.versao, req.body.lembrar !== false) };
  },

  async 'POST sair'(req, res) { porCookie(req, res, '', 0); return {}; },

  async 'GET painel'(req) {
    const s = sessao(req, false), { dados, marca } = await ler();
    valer(s, dados);
    return { token: s.token, config: juntar(dados.config), reservas: dados.reservas, versao: versaoDe(marca), primeiraSenha: s.versao === 0 };
  },

  async 'POST config'(req) {
    const s = sessao(req, true);
    return mudar((dados) => { valer(s, dados); dados.config = limparConfig(req.body, juntar(dados.config)); return { config: dados.config }; });
  },

  async 'POST reserva'(req) {
    const s = sessao(req, true), p = req.body;
    if (!valida(String(p.data || '')) || !HORA.test(p.hora || '')) throw new Erro(422, 'Confira o dia e a hora.');
    const r = {
      id: /^[A-Za-z0-9]{6,32}$/.test(p.id || '') ? p.id : crypto.randomBytes(8).toString('hex'), codigo: String(p.codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6),
      pacote: texto(p.pacote, 12), pacoteNome: texto(p.pacoteNome, 24), min: Math.round(entre(p.min, 5, 1440, 60)), data: p.data, hora: p.hora, jets: Math.round(entre(p.jets, 1, 50, 1)),
      nome: texto(p.nome, 60), fone: digitos(p.fone, 13), hab: um(p.hab, ['tem', 'nao'], ''), obs: texto(p.obs, 300), total: Math.round(entre(p.total, 0, 1e6, 0)),
      status: um(p.status, ['novo', 'confirmado', 'feito', 'cancelado'], 'novo'), origem: um(p.origem, ['site', 'zap', 'manual'], 'manual'), criado: texto(p.criado, 40) || new Date().toISOString(),
    };
    return mudar((dados) => {
      valer(s, dados); const i = dados.reservas.findIndex((x) => x.id === r.id);
      if (i < 0) dados.reservas.push(r); else dados.reservas[i] = r;
      return { reserva: r };
    });
  },

  async 'POST apagar'(req) {
    const s = sessao(req, true);
    return mudar((dados) => { valer(s, dados); dados.reservas = dados.reservas.filter((r) => r.id !== req.body.id); return {}; });
  },

  async 'POST senha'(req, res) {
    const s = sessao(req, true), { atual, nova } = req.body;
    if (!dentroDoLimite(req, 'senha', 8, 900)) throw new Erro(429, 'Muitas tentativas. Espere 15 minutos e tente de novo.');
    if (typeof nova !== 'string' || nova.length < 6 || nova.length > 200) throw new Erro(422, 'A senha nova precisa ter pelo menos 6 caracteres.');
    const sal = crypto.randomBytes(16).toString('hex'), hash = embaralhar(nova, sal);
    const versao = await mudar((dados) => {
      valer(s, dados); const a = dono(dados);
      if (!iguais(embaralhar(String(atual ?? '').slice(0, 200), a.sal), a.hash)) throw new Erro(422, 'A senha atual não confere.');
      dados.admin = { email: a.email, sal, hash, versao: a.versao + 1, base: base() };
      return dados.admin.versao;
    });
    return { token: abrirSessao(req, res, versao, s.fica) };
  },
};

/* Só o endereço exato fica guardado na rede da Vercel. Qualquer enfeite nele não passa daqui, pra ninguém gastar leitura à toa. */
const enfeitado = (req) => Object.keys(req.query).length > 1 || req.headers.authorization || req.headers.range || /_vercel_no_cache/.test(req.headers.cookie || '');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const f = acoes[`${req.method} ${req.query.a}`];
    if (!f || (req.method === 'GET' && enfeitado(req))) throw new Erro(404, 'Endereço inválido.');
    if (req.method === 'POST') {
      if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) throw new Erro(415, 'Formato inválido.');
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new Erro(400, 'Formato inválido.');
    }
    if (!ligado()) throw new Erro(503, 'sem-banco');
    res.status(200).json({ ok: true, ...(await f(req, res)) });
  } catch (e) {
    if (!(e instanceof Erro)) console.error('site', req.query.a, e);
    res.status(e.codigo || 502).json({ ok: false, erro: e instanceof Erro ? e.message : 'O servidor não respondeu. Tente de novo.' });
  }
}
