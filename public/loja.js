/*
 * Loja: preços, regras de horário e pedidos.
 *
 * Dois jeitos de guardar:
 *   servidor  quando o site está numa hospedagem com o api.php do lado. Vale pra todo mundo.
 *   aparelho  quando não tem servidor. Fica salvo só no navegador de quem abriu.
 */
const Loja = (() => {
  const PADRAO = {
    whats: '5521997010058',
    insta: 'goirmc',
    local: '',
    abre: '09:00',
    fecha: '17:00',
    passo: 30,          // de quantos em quantos minutos dá pra sair
    antecedencia: 1,    // horas de aviso mínimo
    jets: 6,            // jets por horário
    dias: [0, 1, 2, 3, 4, 5, 6],
    bloqueados: [],
    // 1 hora = R$ 800. Menos tempo sai um pouco mais caro por minuto; mais tempo, mais barato.
    pacotes: [
      { id: '10m', nome: '10 minutos', min: 10, preco: 180, ativo: true },
      { id: '30m', nome: '30 minutos', min: 30, preco: 450, ativo: true },
      { id: '1h', nome: '1 hora', min: 60, preco: 800, ativo: true },
      { id: '2h', nome: '2 horas', min: 120, preco: 1500, ativo: true },
      { id: 'dia', nome: 'Dia todo', min: 480, preco: 3500, ativo: true },
    ],
  };
  // Quanto cada tempo custa em relação à hora cheia. Serve pro botão "calcular os outros" do painel.
  const PESO = { '10m': .225, '30m': .5625, '1h': 1, '2h': 1.875, dia: 4.375 };

  const API = document.querySelector('meta[name="api"]')?.content || '';
  // Login do modo aparelho, embaralhado. Só vai na prévia: nas versões com servidor a montagem troca por null.
  const ACESSO = null;

  let pronto = Promise.resolve(), modo = 'aparelho', motivo = '', cfg = clonar(PADRAO), ocupados = [], token = '', versao, primeiraSenha = false, reservas = [];
  const ouvintes = new Set();

  function clonar(o) { return JSON.parse(JSON.stringify(o)); }
  const cofre = {
    ler(k, falta) { try { const v = localStorage.getItem('eg.' + k); return v === null ? falta : JSON.parse(v); } catch { return falta; } },
    por(k, v) { try { localStorage.setItem('eg.' + k, JSON.stringify(v)); return true; } catch { return false; } },
    tirar(k) { try { localStorage.removeItem('eg.' + k); } catch { /* sem armazenamento */ } },
  };
  const avisar = () => ouvintes.forEach((f) => f());

  async function chamar(acao, corpo) {
    const op = corpo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify(corpo), keepalive: acao === 'pedido' };
    let r, j;
    try { r = await fetch(`${API}?a=${acao}`, { credentials: 'same-origin', cache: 'no-store', ...op }); }
    catch { throw new Error('Sem conexão. Confira a internet e tente de novo.'); }
    try { j = await r.json(); } catch { const e = new Error('O servidor não respondeu direito. Tente de novo.'); e.semServidor = r.status < 500; throw e; }
    if (!r.ok || !j.ok) { const e = new Error(j.erro === 'sem-banco' ? 'Falta ligar o banco do site.' : j.erro || 'Não deu certo. Tente de novo.'); e.codigo = r.status; e.semBanco = j.erro === 'sem-banco'; throw e; }
    return j;
  }

  /* ---------- datas, sempre no fuso do Rio ---------- */
  const fmtRio = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function agoraRio() {
    const p = Object.fromEntries(fmtRio.formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { data: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
  }
  const utc = (d) => { const [a, m, x] = d.split('-').map(Number); return new Date(Date.UTC(a, m - 1, x)); };
  const somarDias = (d, n) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const semana = (d) => utc(d).getUTCDay();
  const fmt = (op) => { const f = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', ...op }); return (d) => f.format(utc(d)); };
  const datas = {
    curta: (d) => `${fmt({ weekday: 'short' })(d).replace('.', '')} ${d.slice(8)}/${d.slice(5, 7)}`,
    longa: fmt({ weekday: 'long', day: 'numeric', month: 'long' }),
    cheia: (d) => `${fmt({ weekday: 'long' })(d)}, ${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`,
    dia: (d) => String(Number(d.slice(8))),
    sem: (d) => fmt({ weekday: 'short' })(d).replace('.', ''),
    mes: (d) => fmt({ month: 'short' })(d).replace('.', ''),
    mesLongo: fmt({ month: 'long' }),
    mesAno: fmt({ month: 'long', year: 'numeric' }),
  };
  const min = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const hora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const moeda = (v) => 'R$ ' + Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  const fone = (n) => {
    let d = String(n || '').replace(/\D/g, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
    return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d;
  };

  /* ---------- regras ---------- */
  const pacote = (id) => cfg.pacotes.find((p) => p.id === id);
  const ativos = () => cfg.pacotes.filter((p) => p.ativo);
  const diaTodo = (p) => p.min >= min(cfg.fecha) - min(cfg.abre);

  function usados(data, ini, fim, ignorar) {
    const lista = modo === 'servidor' && !token ? ocupados : reservas.filter((r) => ['confirmado', 'feito'].includes(r.status) && r.id !== ignorar);
    let maior = 0;
    for (let t = ini; t < fim; t += 10) {
      const n = lista.reduce((s, r) => s + (r.data === data && t >= min(r.hora) && t < min(r.hora) + r.min ? r.jets : 0), 0);
      maior = Math.max(maior, n);
    }
    return maior;
  }
  function diaAberto(d) { return cfg.dias.includes(semana(d)) && !cfg.bloqueados.includes(d); }

  /* Todos os horários de um dia pro tempo escolhido, com quantos jets sobram em cada um. */
  function horarios(data, p) {
    if (!p || !diaAberto(data)) return [];
    const a = min(cfg.abre), f = min(cfg.fecha), n = agoraRio(), lista = [];
    const ultimo = diaTodo(p) ? a : f - p.min;
    for (let t = a; t <= ultimo; t += cfg.passo) {
      const cedo = data < n.data || (data === n.data && t < n.min + cfg.antecedencia * 60);
      lista.push({ hora: hora(t), passou: cedo, livres: Math.max(0, cfg.jets - usados(data, t, Math.min(t + p.min, Math.max(f, t + 10)))) });
      if (diaTodo(p)) break;
    }
    return lista;
  }
  /* Próximos dias que aparecem pra escolher. */
  function dias(n = 45) {
    const hoje = agoraRio().data, r = [];
    for (let i = 0; i < n; i++) { const d = somarDias(hoje, i); r.push({ data: d, aberto: diaAberto(d) }); }
    return r;
  }

  /* ---------- mensagens do WhatsApp ---------- */
  function textoPedido(p) {
    const l = [
      'Fala, Equipe G! Quero marcar um rolê de jet ski.', '',
      `*Rolê:* ${p.pacoteNome}`, `*Dia:* ${datas.cheia(p.data)}`, `*Hora:* ${p.hora}`, `*Jets:* ${p.jets}`, `*Total:* ${moeda(p.total)}`, '',
      `*Nome:* ${p.nome}`,
    ];
    if (p.fone) l.push(`*WhatsApp:* ${fone(p.fone)}`);
    if (p.hab) l.push(`*Habilitação:* ${p.hab === 'tem' ? 'tenho' : 'não tenho'}`);
    if (p.obs) l.push(`*Recado:* ${p.obs.replace(/\s+/g, ' ')}`);
    l.push('', `Pedido EG-${p.codigo}`);
    return l.join('\n');
  }
  function textoConfirma(r) {
    const nome = r.nome.split(' ')[0];
    return `Fala, ${nome}! Seu rolê tá confirmado: ${r.pacoteNome}, ${datas.cheia(r.data)}, saindo às ${r.hora}, ${r.jets} ${r.jets > 1 ? 'jets' : 'jet'}. Total de ${moeda(r.total)}.${cfg.local ? ` Ponto de saída: ${cfg.local}.` : ''} Qualquer coisa é só chamar aqui. Equipe G`;
  }
  const linkZap = (numero, texto) => `https://wa.me/${numero}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
  const numeroZap = (n) => { const d = String(n || '').replace(/\D/g, ''); return d.length === 10 || d.length === 11 ? '55' + d : d; };

  /* Lê a mensagem que o cliente mandou no Zap e devolve o pedido pronto pra agenda. */
  function lerPedido(texto) {
    const t = String(texto).replace(/[*_~]/g, ''), pega = (re) => (t.match(re) || [])[1]?.trim() || '';
    const d = t.match(/Dia:\s*[^\n]*?(\d{2})\/(\d{2})\/(\d{4})/i), h = pega(/Hora:\s*(\d{1,2}:\d{2})/i), nomeP = pega(/Rol[eê]:\s*([^\n]+)/i);
    if (!d || !h || !nomeP) return null;
    const p = cfg.pacotes.find((x) => x.nome.toLowerCase() === nomeP.toLowerCase()) || PADRAO.pacotes.find((x) => x.nome.toLowerCase() === nomeP.toLowerCase());
    const hab = pega(/Habilita[cç][aã]o:\s*([^\n]+)/i).toLowerCase();
    return {
      codigo: pega(/Pedido\s+EG-?([A-Z0-9]{4})/i).toUpperCase(), pacote: p?.id || '', pacoteNome: p?.nome || nomeP, min: p?.min || 60,
      data: `${d[3]}-${d[2]}-${d[1]}`, hora: h.padStart(5, '0'), jets: Number(pega(/Jets?:\s*(\d+)/i)) || 1,
      total: Number(pega(/Total:\s*R\$\s*([\d.]+)/i).replace(/\./g, '')) || 0, nome: pega(/Nome:\s*([^\n]+)/i) || 'Cliente',
      fone: pega(/WhatsApp:\s*([^\n]+)/i).replace(/\D/g, ''), hab: !hab ? '' : /n[aã]o/.test(hab) ? 'nao' : 'tem', obs: pega(/Recado:\s*([^\n]+)/i), status: 'novo', origem: 'zap',
    };
  }

  const sortear = (n, letras = '23456789ABCDEFGHJKMNPQRSTUVWXYZ') => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => letras[b % letras.length]).join('');

  /* ---------- senha do modo aparelho ---------- */
  const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
  async function embaralhar(email, senha, sal) {
    if (!crypto.subtle) throw new Error('Abra o site pelo endereço com https pra entrar no painel.');
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(`${email.trim().toLowerCase()}:${senha}`), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 250000, salt: Uint8Array.from(sal.match(/../g), (x) => parseInt(x, 16)) }, k, 256));
  }

  const juntar = (salvo) => ({ ...clonar(PADRAO), ...(salvo && typeof salvo === 'object' ? salvo : {}) });

  /* Traz do servidor os preços e os horários já ocupados. Se a internet falhar, insiste mais um pouco. */
  async function buscar() { const j = await chamar('publico'); modo = 'servidor'; cfg = juntar(j.config); ocupados = j.ocupados; if (!token) versao = j.versao; avisar(); }
  const insistir = (n) => setTimeout(() => buscar().catch(() => { if (n < 4) insistir(n + 1); }), n * 3000);

  return {
    PADRAO, PESO, datas, min, hora, moeda, fone, somarDias, semana, agoraRio, pacote, ativos, diaTodo, diaAberto, horarios, dias,
    textoPedido, textoConfirma, linkZap, numeroZap, lerPedido, sortear, cofre,
    get cfg() { return cfg; }, get modo() { return modo; }, get primeiraSenha() { return primeiraSenha; }, get reservas() { return reservas; },
    mudou(f) { ouvintes.add(f); },

    iniciar() {
      cfg = juntar(cofre.ler('config')); reservas = cofre.ler('reservas', []);
      pronto = !API ? Promise.resolve() : buscar().then(() => { reservas = []; }, (e) => {
        // sem servidor ou sem armazenamento: os pedidos seguem pelo Zap. Queda passageira: segue com os preços do arquivo e tenta de novo.
        motivo = e.semBanco ? 'banco' : '';
        if (!e.semBanco && !e.semServidor) { modo = 'servidor'; cfg = clonar(PADRAO); reservas = []; insistir(1); }
      });
      return pronto;
    },
    /* Pra quem deixa o site aberto: confere de novo o que já foi ocupado. */
    async atualizar() { await pronto; if (modo === 'servidor' && !token) await buscar().catch(() => {}); else avisar(); },

    /* Registra o pedido. No modo aparelho fica só aqui; o Zap é quem leva pra Equipe G. */
    async pedir(p) {
      if (modo === 'servidor') { await chamar('pedido', p); return; }
      reservas = [...reservas, { ...p, id: sortear(12), status: 'novo', origem: 'site', criado: new Date().toISOString() }].slice(-500);
      cofre.por('reservas', reservas); avisar();
    },

    async entrar(email, senha, lembrar) {
      await pronto;
      if (modo === 'servidor') { token = (await chamar('entrar', { email, senha, lembrar: !!lembrar })).token; await this.carregar(); return; }
      if (!ACESSO) throw new Error(motivo === 'banco' ? 'Falta ligar o banco do painel. Instale o Upstash Redis em vercel.com/marketplace/upstash e conecte no projeto equipegjetrio.' : 'O painel precisa do servidor do site. Confira a hospedagem.');
      const a = cofre.ler('acesso', ACESSO);
      if ((await embaralhar(email, senha, a.sal)) !== a.h) throw new Error('E-mail ou senha não conferem.');
      try { (lembrar ? localStorage : sessionStorage).setItem('eg.dentro', '1'); } catch { /* segue sem lembrar */ }
    },
    async dentro() {
      await pronto;
      if (modo === 'servidor') { try { await this.carregar(); return true; } catch { return false; } }
      if (!ACESSO) return false;
      try { return localStorage.getItem('eg.dentro') === '1' || sessionStorage.getItem('eg.dentro') === '1'; } catch { return false; }
    },
    async carregar() {
      if (modo !== 'servidor') { reservas = cofre.ler('reservas', []); return; }
      const j = await chamar('painel'); token = j.token; versao = j.versao; primeiraSenha = !!j.primeiraSenha; cfg = juntar(j.config); reservas = j.reservas; avisar();
    },
    /* O painel aberto pergunta de tempo em tempo se mudou algo. Só baixa a agenda de novo quando mudou. */
    async espiar() { const j = await chamar('publico'); if (j.versao === undefined || j.versao !== versao) await this.carregar(); },
    async sair() {
      if (modo === 'servidor') { try { await chamar('sair', {}); } catch { /* sai mesmo assim */ } token = ''; reservas = []; return; }
      try { localStorage.removeItem('eg.dentro'); sessionStorage.removeItem('eg.dentro'); } catch { /* nada pra limpar */ }
    },
    async salvarConfig(muda) {
      const nova = { ...clonar(cfg), ...muda };
      if (modo === 'servidor') cfg = juntar((await chamar('config', nova)).config);
      else { if (!cofre.por('config', nova)) throw new Error('Este navegador não deixou salvar. Saia do modo anônimo e tente de novo.'); cfg = nova; }
      avisar();
    },
    async salvarReserva(r) {
      let nova = { criado: new Date().toISOString(), ...r, id: r.id || sortear(12) };
      if (modo === 'servidor') nova = (await chamar('reserva', nova)).reserva;
      const i = reservas.findIndex((x) => x.id === nova.id);
      reservas = i < 0 ? [...reservas, nova] : reservas.map((x) => (x.id === nova.id ? nova : x));
      if (modo !== 'servidor' && !cofre.por('reservas', reservas)) throw new Error('Este navegador não deixou salvar. Saia do modo anônimo e tente de novo.');
      avisar(); return nova;
    },
    async apagarReserva(id) {
      if (modo === 'servidor') await chamar('apagar', { id });
      reservas = reservas.filter((x) => x.id !== id);
      if (modo !== 'servidor') cofre.por('reservas', reservas);
      avisar();
    },
    async trocarSenha(email, atual, nova) {
      if (nova.length < 6) throw new Error('A senha nova precisa ter pelo menos 6 caracteres.');
      if (modo === 'servidor') { const j = await chamar('senha', { atual, nova }); token = j.token || token; primeiraSenha = false; return; }
      const a = cofre.ler('acesso', ACESSO);
      if ((await embaralhar(email, atual, a.sal)) !== a.h) throw new Error('O e-mail ou a senha atual não conferem.');
      const sal = hex(crypto.getRandomValues(new Uint8Array(12)));
      cofre.por('acesso', { sal, h: await embaralhar(email, nova, sal) });
    },
    livres: (data, h, p, ignorar) => cfg.jets - usados(data, min(h), Math.min(min(h) + p.min, Math.max(min(cfg.fecha), min(h) + 10)), ignorar),
  };
})();
