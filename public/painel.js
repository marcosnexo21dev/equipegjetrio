/* Painel da equipe: login, agenda, preços, horários e dados do site. */
{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const { moeda, datas, min, hora } = Loja;
  const raiz = $('#painel');
  const P = { aba: 'agenda', dia: '', dentro: false };
  const STATUS = { novo: 'Pra responder', confirmado: 'Confirmado', feito: 'Feito', cancelado: 'Cancelado' };
  const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const icone = {
    agenda: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>',
    precos: '<path d="M3 12V4h8l10 10-8 7zM7.5 8.5h.01"/>',
    horarios: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2.5"/>',
    site: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5"/>',
  };
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const hoje = () => Loja.agoraRio().data;
  const plural = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;

  /* Roda uma ação do botão, mostra que está trabalhando e avisa se der errado. */
  async function agir(botao, f, certo) {
    if (botao?.dataset.ocupado) return false;
    if (botao) { botao.dataset.ocupado = 1; botao.setAttribute('aria-busy', 'true'); }
    try { await f(); if (certo) recado(certo); return true; }
    catch (e) { recado(e.message); if (e.codigo === 401 || e.codigo === 403) { P.dentro = false; pintar(); } return false; }
    finally { if (botao) { delete botao.dataset.ocupado; botao.removeAttribute('aria-busy'); } }
  }

  /* ---------- login ---------- */
  function telaLogin() {
    raiz.innerHTML = `<main class="entrada">
      <img class="jet" src="img/jet.webp" width="1500" height="547" alt="">
      <form id="f-login" novalidate>
        <h1>Painel da Equipe&nbsp;G</h1>
        <label class="campo" for="l-email"><span>E-mail</span><input id="l-email" type="email" autocomplete="username" inputmode="email" autocapitalize="none" required></label>
        <label class="campo" for="l-senha"><span>Senha</span><span class="olho"><input id="l-senha" type="password" autocomplete="current-password" required><button type="button" id="ver-senha" aria-pressed="false">Mostrar</button></span></label>
        <label class="marca-caixa" for="l-fica"><input id="l-fica" type="checkbox" checked><span>Continuar conectado neste aparelho</span></label>
        <p class="erro" id="l-erro" role="alert"></p>
        <button class="botao" type="submit"><span>Entrar</span></button>
        <a class="link" href="#inicio">Voltar pro site</a>
      </form></main>`;
    $('#ver-senha').addEventListener('click', (e) => { const i = $('#l-senha'), v = i.type === 'password'; i.type = v ? 'text' : 'password'; e.target.textContent = v ? 'Esconder' : 'Mostrar'; e.target.setAttribute('aria-pressed', v); });
    $('#f-login').addEventListener('submit', async (e) => {
      e.preventDefault(); const b = $('button[type=submit]', e.target), er = $('#l-erro'), em = $('#l-email').value, se = $('#l-senha').value; er.textContent = '';
      if (!em.trim() || !se) { er.textContent = 'Preencha o e-mail e a senha.'; return; }
      b.setAttribute('aria-busy', 'true');
      try { await Loja.entrar(em, se, $('#l-fica').checked); P.dentro = true; P.dia = hoje(); trocar(pintar); }
      catch (erro) { er.textContent = erro.message; e.target.classList.remove('treme'); e.target.offsetWidth; e.target.classList.add('treme'); }
      finally { b.removeAttribute('aria-busy'); }
    });
  }
  const trocar = (f) => (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches ? document.startViewTransition(f) : f());

  /* ---------- moldura ---------- */
  function pintar() {
    if (!P.dentro) { telaLogin(); return; }
    const abas = [['agenda', 'Agenda'], ['precos', 'Preços'], ['horarios', 'Horários'], ['site', 'Site']];
    raiz.innerHTML = `<header class="p-topo"><span class="marca">Equipe <b>G</b></span>
        <nav class="p-abas" aria-label="Partes do painel">${abas.map(([k, t]) => `<button type="button" data-aba="${k}" aria-current="${P.aba === k ? 'page' : 'false'}">${svg(icone[k])}<span>${t}</span></button>`).join('')}</nav>
        <div class="p-sair"><a class="link" href="#inicio">Ver site</a><button type="button" class="link" id="sair">Sair</button></div></header>
      ${Loja.modo === 'aparelho' ? '<p class="p-aviso">Prévia: o que você muda aqui fica salvo só neste aparelho. Os clientes passam a ver as mudanças quando o site estiver no ar.</p>' : Loja.primeiraSenha ? '<p class="p-aviso">Você ainda usa a primeira senha. Troque na aba Site, em Trocar senha.</p>' : ''}
      <main class="p-miolo" id="p-miolo"></main><dialog id="folha"></dialog>`;
    $('.p-abas').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.aba !== P.aba) { P.aba = b.dataset.aba; $$('.p-abas button').forEach((x) => x.setAttribute('aria-current', x.dataset.aba === P.aba ? 'page' : 'false')); trocar(miolo); scrollTo(0, 0); } });
    $('#sair').addEventListener('click', async () => { await Loja.sair(); P.dentro = false; trocar(pintar); });
    $('#folha').addEventListener('click', (e) => { if (e.target.id === 'folha') e.target.close(); });
    miolo();
  }
  const miolo = () => ({ agenda: abaAgenda, precos: abaPrecos, horarios: abaHorarios, site: abaSite })[P.aba]();

  /* ---------- agenda ---------- */
  const doDia = (d) => Loja.reservas.filter((r) => r.data === d && r.status !== 'cancelado').sort((a, b) => a.hora.localeCompare(b.hora));
  const quando = (r) => `${datas.curta(r.data)}, ${r.hora}`;
  const jetsTxt = (n) => plural(n, 'jet', 'jets');

  function abaAgenda() {
    const h = hoje(); if (!P.dia || P.dia < Loja.somarDias(h, -60)) P.dia = h;
    const R = Loja.reservas, novos = R.filter((r) => r.status === 'novo').sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
    const fim = Loja.somarDias(h, 7), semana = R.filter((r) => r.data >= h && r.data < fim && ['confirmado', 'feito'].includes(r.status)).length;
    const mes = R.filter((r) => r.data.slice(0, 7) === h.slice(0, 7) && ['confirmado', 'feito'].includes(r.status)).reduce((s, r) => s + r.total, 0);
    $('#p-miolo').innerHTML = `
      <div class="p-cabeca"><h1>Agenda</h1><div class="p-acoes"><button type="button" class="botao menor" id="colar"><span>Colar pedido do Zap</span></button><button type="button" class="botao menor vazado" id="novo"><span>Novo rolê</span></button></div></div>
      <dl class="p-numeros"><div><dt>Hoje</dt><dd>${doDia(h).filter((r) => r.status !== 'novo').length}</dd></div><div><dt>Próximos 7 dias</dt><dd>${semana}</dd></div><div><dt>Confirmado em ${esc(datas.mesLongo(h))}</dt><dd>${esc(moeda(mes))}</dd></div></dl>
      <section class="p-novos" aria-label="Pedidos pra responder">${novos.length ? `<h2>${plural(novos.length, 'pedido', 'pedidos')} pra responder</h2><ul>${novos.map(cartao).join('')}</ul>` : !R.length ? `<div class="p-vazio"><h2>Nenhum pedido ainda</h2><p>Quando chegar um pedido no Zap, copie a mensagem inteira e toque em “Colar pedido do Zap”. O painel lê o dia, a hora, o nome e o valor sozinho.</p></div>` : ''}</section>
      <section aria-label="Agenda do dia"><div class="p-dias" id="p-dias">${tiraDias()}</div><div id="p-linha">${linhaDoDia()}</div></section>`;
    $('#colar').addEventListener('click', folhaColar); $('#novo').addEventListener('click', () => folhaReserva({ data: P.dia >= h ? P.dia : h, status: 'confirmado', origem: 'manual' }));
    $('#p-dias').addEventListener('change', (e) => { P.dia = e.target.value; $('#p-linha').innerHTML = linhaDoDia(); });
    $('.p-novos').addEventListener('click', clicarReserva); $('#p-linha').addEventListener('click', clicarReserva);
    const s = $('#p-dias input:checked')?.closest('label'); if (s) $('#p-dias').scrollLeft = s.offsetLeft - 16;
  }
  function tiraDias() {
    const h = hoje(), l = []; for (let i = -7; i < 45; i++) l.push(Loja.somarDias(h, i)); if (!l.includes(P.dia)) l.push(P.dia);
    return l.sort().map((d) => { const n = doDia(d).length; return `<label class="ficha${Loja.diaAberto(d) ? '' : ' fechado'}"><input type="radio" name="p-dia" id="pd-${d}" value="${d}"${d === P.dia ? ' checked' : ''} aria-label="${esc(datas.longa(d))}, ${n ? plural(n, 'rolê', 'rolês') : 'livre'}"><span><small>${d === h ? 'hoje' : esc(datas.sem(d))}</small><b>${datas.dia(d)}</b><small>${n ? plural(n, 'rolê', 'rolês') : Loja.diaAberto(d) ? '' : 'fechado'}</small></span></label>`; }).join('');
  }
  function cartao(r) {
    const p = { min: r.min }, lota = Loja.livres(r.data, r.hora, p, r.id) < r.jets, passou = r.data < hoje();
    const zap = Loja.numeroZap(r.fone), link = r.fone ? Loja.linkZap(zap, Loja.textoConfirma(r)) : '';
    return `<li class="p-cartao" data-id="${esc(r.id)}"><div><h3>${esc(r.nome)}</h3><p><b>${esc(r.pacoteNome)}, ${esc(quando(r))}</b></p><p>${jetsTxt(r.jets)}, ${esc(moeda(r.total))}${r.hab ? `, ${r.hab === 'tem' ? 'tem habilitação' : 'sem habilitação'}` : ''}</p>${r.obs ? `<p>“${esc(r.obs)}”</p>` : ''}${lota ? '<p class="p-alerta">Esse horário já está lotado de confirmados.</p>' : passou ? '<p class="p-alerta">Esse dia já passou.</p>' : ''}</div>
      <div class="p-botoes">${link ? `<a class="botao menor" data-faz="confirmar" href="${esc(link)}" target="_blank" rel="noopener"><span>Confirmar no Zap</span></a>` : '<button type="button" class="botao menor" data-faz="confirmar"><span>Confirmar</span></button>'}<button type="button" class="link" data-faz="editar">Mudar</button><button type="button" class="link" data-faz="recusar">Recusar</button></div></li>`;
  }
  /* Linha do tempo: cada rolê ocupa a altura do seu tempo; os que batem ficam lado a lado. */
  function linhaDoDia() {
    const l = doDia(P.dia), a = Math.min(min(Loja.cfg.abre), ...l.map((r) => min(r.hora))), f = Math.max(min(Loja.cfg.fecha), ...l.map((r) => Math.min(1440, min(r.hora) + r.min)));
    const ini = Math.floor(a / 60) * 60, px = 1.25, alt = (Math.ceil(f / 60) * 60 - ini) * px, faixas = [];
    const blocos = l.map((r) => { const s = min(r.hora), e = s + Math.max(r.min, 44); let c = faixas.findIndex((x) => x <= s); if (c < 0) c = faixas.push(0) - 1; faixas[c] = e; return { r, s, e, c }; });
    const n = Math.max(1, faixas.length), horas = []; for (let t = ini; t <= Math.ceil(f / 60) * 60; t += 60) horas.push(t);
    const soma = l.filter((r) => r.status !== 'novo').reduce((s, r) => s + r.total, 0);
    return `<p class="p-resumo"><b>${esc(datas.longa(P.dia))}</b> ${l.length ? `${plural(l.length, 'rolê', 'rolês')}${soma ? `, ${esc(moeda(soma))} confirmados` : ''}` : Loja.diaAberto(P.dia) ? 'sem rolê marcado' : 'dia fechado'}</p>
      <div class="p-tempo" style="height:${alt}px">${horas.map((t) => `<i style="top:${(t - ini) * px}px"><span>${hora(t % 1440)}</span></i>`).join('')}<div class="p-blocos">${blocos.map(({ r, s, e, c }) => `<button type="button" class="p-bloco ${esc(r.status)}" data-id="${esc(r.id)}" data-faz="abrir" style="top:${(s - ini) * px}px;height:${(e - s) * px - 4}px;left:${c / n * 100}%;width:calc(${100 / n}% - 6px)"><b>${esc(r.hora)} ${esc(r.nome)}</b><span>${esc(r.pacoteNome)}, ${jetsTxt(r.jets)}</span></button>`).join('')}</div></div>`;
  }
  async function clicarReserva(e) {
    const b = e.target.closest('[data-faz]'), id = e.target.closest('[data-id]')?.dataset.id, r = Loja.reservas.find((x) => x.id === id); if (!b || !r) return;
    const faz = b.dataset.faz;
    if (faz === 'abrir') folhaDetalhe(r);
    if (faz === 'editar') folhaReserva(r);
    if (faz === 'recusar') agir(b, () => Loja.salvarReserva({ ...r, status: 'cancelado' }), 'Pedido recusado.');
    if (faz === 'confirmar') confirmar(b, r);
  }
  /* O link do Zap abre pelo próprio toque; aqui só muda o estado. Sem telefone, copia a mensagem. */
  async function confirmar(b, r) {
    const copiou = r.fone ? false : await copiarTexto(Loja.textoConfirma(r));
    await agir(b, () => Loja.salvarReserva({ ...r, status: 'confirmado' }), r.fone ? 'Confirmado. Aperte enviar no Zap do cliente.' : copiou ? 'Confirmado. Mensagem copiada, cole na conversa do cliente.' : 'Confirmado.');
  }

  /* ---------- folhas (janelas) ---------- */
  const abrirFolha = (html) => { const f = $('#folha'); f.innerHTML = `<div class="p-folha">${html}</div>`; if (!f.open) f.showModal(); $('[data-fecha]', f)?.addEventListener('click', () => f.close()); return f; };

  function folhaDetalhe(r) {
    const zap = r.fone ? Loja.linkZap(Loja.numeroZap(r.fone)) : '';
    const f = abrirFolha(`<h2>${esc(r.nome)}</h2><p class="p-etiqueta ${esc(r.status)}">${STATUS[r.status]}</p>
      <dl class="p-ficha"><div><dt>Rolê</dt><dd>${esc(r.pacoteNome)}, ${jetsTxt(r.jets)}</dd></div><div><dt>Saída</dt><dd>${esc(datas.longa(r.data))}, ${esc(r.hora)}</dd></div><div><dt>Total</dt><dd>${esc(moeda(r.total))}</dd></div>
      ${r.fone ? `<div><dt>WhatsApp</dt><dd><a href="${esc(zap)}" target="_blank" rel="noopener">${esc(Loja.fone(r.fone))}</a></dd></div>` : ''}${r.hab ? `<div><dt>Habilitação</dt><dd>${r.hab === 'tem' ? 'Tem' : 'Não tem'}</dd></div>` : ''}${r.obs ? `<div><dt>Recado</dt><dd>${esc(r.obs)}</dd></div>` : ''}${r.codigo ? `<div><dt>Pedido</dt><dd>EG-${esc(r.codigo)}</dd></div>` : ''}</dl>
      <div class="p-botoes">${r.status === 'novo' ? (r.fone ? `<a class="botao menor" data-faz="confirmar" href="${esc(Loja.linkZap(Loja.numeroZap(r.fone), Loja.textoConfirma(r)))}" target="_blank" rel="noopener"><span>Confirmar no Zap</span></a>` : '<button type="button" class="botao menor" data-faz="confirmar"><span>Confirmar</span></button>') : ''}${r.status === 'confirmado' ? '<button type="button" class="botao menor" data-faz="feito"><span>Marcar como feito</span></button>' : ''}<button type="button" class="botao menor vazado" data-faz="editar"><span>Mudar</span></button>${r.status !== 'cancelado' ? '<button type="button" class="link" data-faz="cancelar">Cancelar rolê</button>' : ''}<button type="button" class="link" data-fecha>Fechar</button></div>`);
    $('.p-folha', f).addEventListener('click', async (e) => {
      const b = e.target.closest('[data-faz]'); if (!b) return; const faz = b.dataset.faz;
      if (faz === 'editar') { folhaReserva(r); return; }
      if (faz === 'confirmar') await confirmar(b, r);
      if (faz === 'feito') await agir(b, () => Loja.salvarReserva({ ...r, status: 'feito' }), 'Rolê marcado como feito.');
      if (faz === 'cancelar') await agir(b, () => Loja.salvarReserva({ ...r, status: 'cancelado' }), 'Rolê cancelado.');
      f.close();
    });
  }

  function folhaColar() {
    const f = abrirFolha(`<h2>Colar pedido do Zap</h2><p>No WhatsApp, segure a mensagem do cliente, toque em copiar e cole aqui.</p>
      <label class="campo" for="c-texto"><span>Mensagem do cliente</span><textarea id="c-texto" rows="7" placeholder="Fala, Equipe G! Quero marcar um rolê..."></textarea></label><div id="c-lido" aria-live="polite"></div>
      <div class="p-botoes"><button type="button" class="botao menor" id="c-salvar" disabled><span>Pôr na agenda</span></button><button type="button" class="link" data-fecha>Fechar</button></div>`);
    let lido = null;
    $('#c-texto').addEventListener('input', (e) => {
      lido = Loja.lerPedido(e.target.value); $('#c-salvar').disabled = !lido;
      const igual = lido?.codigo && Loja.reservas.find((r) => r.codigo === lido.codigo && r.data === lido.data);
      $('#c-lido').innerHTML = !e.target.value.trim() ? '' : lido ? `<dl class="p-ficha"><div><dt>Cliente</dt><dd>${esc(lido.nome)}</dd></div><div><dt>Rolê</dt><dd>${esc(lido.pacoteNome)}, ${jetsTxt(lido.jets)}</dd></div><div><dt>Saída</dt><dd>${esc(datas.longa(lido.data))}, ${esc(lido.hora)}</dd></div><div><dt>Total</dt><dd>${esc(moeda(lido.total))}</dd></div></dl>${igual ? '<p class="p-alerta">Esse pedido já está na agenda. Se salvar, ele é atualizado.</p>' : ''}` : '<p class="p-alerta">Não achei o pedido nesse texto. Copie a mensagem inteira que o cliente mandou pelo site.</p>';
      if (lido && igual) lido.id = igual.id, lido.status = igual.status;
    });
    $('#c-salvar').addEventListener('click', async (e) => { if (lido && await agir(e.currentTarget, () => Loja.salvarReserva(lido), 'Pedido na agenda.')) { P.dia = lido.data; f.close(); abaAgenda(); } });
    $('#c-texto').focus();
  }

  function folhaReserva(r) {
    const pacotes = Loja.cfg.pacotes, atual = r.pacote || '1h', novo = !r.id;
    const f = abrirFolha(`<h2>${novo ? 'Novo rolê' : 'Mudar rolê'}</h2><form id="f-reserva" class="p-form" novalidate>
      <label class="campo" for="r-nome"><span>Cliente</span><input id="r-nome" maxlength="60" autocomplete="off" value="${esc(r.nome)}"></label>
      <label class="campo" for="r-fone"><span>WhatsApp</span><input id="r-fone" type="tel" maxlength="20" autocomplete="off" value="${esc(Loja.fone(r.fone))}"></label>
      <label class="campo" for="r-pacote"><span>Tempo</span><select id="r-pacote">${pacotes.map((p) => `<option value="${esc(p.id)}"${p.id === atual ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label>
      <label class="campo" for="r-jets"><span>Jets</span><input id="r-jets" type="number" inputmode="numeric" min="1" max="50" value="${esc(r.jets || 1)}"></label>
      <label class="campo" for="r-data"><span>Dia</span><input id="r-data" type="date" value="${esc(r.data)}"></label>
      <label class="campo" for="r-hora"><span>Saída</span><input id="r-hora" type="time" step="300" value="${esc(r.hora || Loja.cfg.abre)}"></label>
      <label class="campo" for="r-total"><span>Total (R$)</span><input id="r-total" type="number" inputmode="numeric" min="0" step="10" value="${esc(r.total ?? Loja.pacote(atual)?.preco ?? 0)}"></label>
      <label class="campo" for="r-status"><span>Situação</span><select id="r-status">${Object.entries(STATUS).map(([k, t]) => `<option value="${k}"${k === (r.status || 'novo') ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="campo largo" for="r-obs"><span>Recado</span><input id="r-obs" maxlength="300" autocomplete="off" value="${esc(r.obs)}"></label>
      <p class="p-alerta largo" id="r-alerta" role="alert"></p>
      <div class="p-botoes largo"><button type="submit" class="botao menor"><span>Salvar</span></button><button type="button" class="link" data-fecha>Fechar</button>${novo ? '' : '<button type="button" class="link perigo" id="r-apagar">Apagar</button>'}</div></form>`);
    const ler = () => { const p = Loja.pacote($('#r-pacote').value); return { ...r, nome: $('#r-nome').value.trim() || 'Cliente', fone: $('#r-fone').value.replace(/\D/g, ''), pacote: p.id, pacoteNome: p.nome, min: p.min, jets: Math.max(1, Number($('#r-jets').value) || 1), data: $('#r-data').value, hora: $('#r-hora').value, total: Math.max(0, Number($('#r-total').value) || 0), status: $('#r-status').value, obs: $('#r-obs').value.trim() }; };
    const conferir = () => { const x = ler(); $('#r-alerta').textContent = x.data && x.hora && Loja.livres(x.data, x.hora, { min: x.min }, x.id) < x.jets ? 'Nesse horário não sobra jet pra essa quantidade.' : ''; };
    const conta = () => { const x = ler(); $('#r-total').value = (Loja.pacote(x.pacote)?.preco || 0) * x.jets; };
    $('#r-pacote').addEventListener('change', conta); $('#r-jets').addEventListener('input', conta); $('#f-reserva').addEventListener('input', conferir); conferir();
    $('#f-reserva').addEventListener('submit', async (e) => {
      e.preventDefault(); const x = ler(); if (!x.data || !x.hora) { $('#r-alerta').textContent = 'Preencha o dia e a hora.'; return; }
      if (await agir($('[type=submit]', e.target), () => Loja.salvarReserva(x), 'Rolê salvo.')) { P.dia = x.data; f.close(); abaAgenda(); }
    });
    let certeza = false;
    $('#r-apagar')?.addEventListener('click', async (e) => { if (!certeza) { certeza = true; e.target.textContent = 'Apagar de vez? Toque de novo'; return; } if (await agir(e.target, () => Loja.apagarReserva(r.id), 'Rolê apagado.')) f.close(); });
  }

  /* ---------- preços ---------- */
  function abaPrecos() {
    const c = Loja.cfg, hr = Loja.pacote('1h')?.preco || 800;
    $('#p-miolo').innerHTML = `<div class="p-cabeca"><h1>Preços</h1></div>
      <form id="f-precos" novalidate><div class="p-calculo"><label class="campo" for="v-hora"><span>Valor de 1 hora (R$)</span><input id="v-hora" type="number" inputmode="numeric" min="0" step="10" value="${hr}"></label><button type="button" class="botao menor vazado" id="calcular"><span>Calcular os outros</span></button><p class="nota">Faz a conta dos outros tempos a partir da hora. Depois dá pra ajustar um por um.</p></div>
      <ul class="p-precos">${c.pacotes.map((p) => `<li data-id="${esc(p.id)}"><label class="chave" for="a-${esc(p.id)}"><input type="checkbox" id="a-${esc(p.id)}"${p.ativo ? ' checked' : ''}><span>${esc(p.nome)}</span></label><label class="campo" for="v-${esc(p.id)}"><span class="so-voz">Preço de ${esc(p.nome)}</span><span class="cifra"><i>R$</i><input id="v-${esc(p.id)}" type="number" inputmode="numeric" min="0" step="10" value="${p.preco}"></span></label><output class="nota"></output></li>`).join('')}</ul>
      <div class="p-salvar"><button type="submit" class="botao"><span>Salvar preços</span></button></div></form>`;
    const dur = (p) => (Loja.diaTodo(p) ? min(c.fecha) - min(c.abre) : p.min);
    const contas = () => $$('.p-precos li').forEach((li) => { const p = Loja.pacote(li.dataset.id), v = Number($('.campo input', li).value) || 0, on = $('.chave input', li).checked; li.classList.toggle('fora', !on); $('output', li).textContent = on ? `${moeda(v / dur(p) * 60)} a hora` : 'Não aparece no site'; });
    $('#f-precos').addEventListener('input', (e) => { if (e.target.id === 'v-hora') $('#v-1h').value = e.target.value; if (e.target.id === 'v-1h') $('#v-hora').value = e.target.value; contas(); }); contas();
    $('#calcular').addEventListener('click', () => { const v = Number($('#v-hora').value) || 0; for (const [id, k] of Object.entries(Loja.PESO)) { const i = $('#v-' + id); if (i) i.value = Math.round(v * k / 10) * 10; } contas(); recado('Conta feita. Toque em Salvar preços pra valer.'); });
    $('#f-precos').addEventListener('submit', (e) => {
      e.preventDefault(); const pacotes = c.pacotes.map((p) => ({ ...p, ativo: $('#a-' + p.id).checked, preco: Math.max(0, Math.round(Number($('#v-' + p.id).value) || 0)) }));
      if (!pacotes.some((p) => p.ativo)) { recado('Deixe pelo menos um tempo aparecendo.'); return; }
      agir($('[type=submit]', e.target), () => Loja.salvarConfig({ pacotes }), 'Preços salvos.');
    });
  }

  /* ---------- horários ---------- */
  function abaHorarios() {
    const c = Loja.cfg; let bloq = c.bloqueados.filter((d) => d >= hoje());
    $('#p-miolo').innerHTML = `<div class="p-cabeca"><h1>Horários</h1></div><form id="f-horas" class="p-form" novalidate>
      <label class="campo" for="h-abre"><span>Primeira saída</span><input id="h-abre" type="time" step="900" value="${esc(c.abre)}"></label>
      <label class="campo" for="h-fecha"><span>Todo mundo de volta</span><input id="h-fecha" type="time" step="900" value="${esc(c.fecha)}"></label>
      <label class="campo" for="h-passo"><span>Uma saída a cada</span><select id="h-passo">${[10, 15, 20, 30, 60].map((n) => `<option value="${n}"${n === c.passo ? ' selected' : ''}>${n === 60 ? '1 hora' : n + ' minutos'}</option>`).join('')}</select></label>
      <label class="campo" for="h-ante"><span>Aviso mínimo</span><select id="h-ante">${[[0, 'Sem aviso'], [1, '1 hora antes'], [2, '2 horas antes'], [4, '4 horas antes'], [12, '12 horas antes'], [24, '1 dia antes'], [48, '2 dias antes']].map(([n, t]) => `<option value="${n}"${n === c.antecedencia ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="campo" for="h-jets"><span>Jets por horário</span><input id="h-jets" type="number" inputmode="numeric" min="1" max="50" value="${c.jets}"></label>
      <fieldset class="largo"><legend>Dias que funciona</legend><div class="opcoes" id="h-dias">${SEMANA.map((t, i) => `<label class="ficha"><input type="checkbox" id="s-${i}" value="${i}"${c.dias.includes(i) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
      <fieldset class="largo"><legend>Dias fechados</legend><div class="p-fechar"><label class="campo" for="h-data"><span class="so-voz">Dia pra fechar</span><input id="h-data" type="date" min="${hoje()}"></label><button type="button" class="botao menor vazado" id="fechar-dia"><span>Fechar esse dia</span></button></div><ul class="p-fechados" id="h-bloq"></ul></fieldset>
      <div class="p-salvar largo"><button type="submit" class="botao"><span>Salvar horários</span></button></div></form>`;
    const lista = () => { $('#h-bloq').innerHTML = bloq.length ? bloq.map((d) => `<li>${esc(datas.cheia(d))}<button type="button" class="link" data-d="${esc(d)}" aria-label="Reabrir ${esc(datas.longa(d))}">Reabrir</button></li>`).join('') : '<li class="nota">Nenhum dia fechado.</li>'; }; lista();
    $('#fechar-dia').addEventListener('click', () => { const d = $('#h-data').value; if (!d) { recado('Escolha o dia primeiro.'); return; } bloq = [...new Set([...bloq, d])].sort(); $('#h-data').value = ''; lista(); });
    $('#h-bloq').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (b) { bloq = bloq.filter((d) => d !== b.dataset.d); lista(); } });
    $('#f-horas').addEventListener('submit', (e) => {
      e.preventDefault(); const abre = $('#h-abre').value, fecha = $('#h-fecha').value, dias = $$('#h-dias input:checked').map((i) => Number(i.value));
      if (!abre || !fecha || min(fecha) - min(abre) < 60) { recado('A volta precisa ser pelo menos 1 hora depois da primeira saída.'); return; }
      if (!dias.length) { recado('Escolha pelo menos um dia da semana.'); return; }
      agir($('[type=submit]', e.target), () => Loja.salvarConfig({ abre, fecha, passo: Number($('#h-passo').value), antecedencia: Number($('#h-ante').value), jets: Math.max(1, Math.min(50, Number($('#h-jets').value) || 1)), dias, bloqueados: bloq }), 'Horários salvos.');
    });
  }

  /* ---------- site ---------- */
  function abaSite() {
    const c = Loja.cfg, local = Loja.modo === 'aparelho';
    $('#p-miolo').innerHTML = `<div class="p-cabeca"><h1>Site</h1></div>
      <form id="f-site" class="p-form" novalidate><label class="campo" for="s-whats"><span>WhatsApp que recebe os pedidos</span><input id="s-whats" type="tel" maxlength="20" value="${esc(Loja.fone(c.whats))}"></label>
      <label class="campo" for="s-insta"><span>Instagram</span><input id="s-insta" autocapitalize="none" maxlength="31" value="${esc(c.insta ? '@' + c.insta : '')}"></label>
      <label class="campo largo" for="s-local"><span>Ponto de saída</span><input id="s-local" maxlength="160" placeholder="Rua, marina ou referência" value="${esc(c.local)}"></label>
      <p class="nota largo">O ponto de saída aparece em Dúvidas e na mensagem de confirmação. Vazio, o site diz que ele vai no Zap.</p>
      <div class="p-salvar largo"><button type="submit" class="botao"><span>Salvar dados</span></button></div></form>
      <h2 class="p-sub">Trocar senha</h2><form id="f-senha" class="p-form" novalidate>${local ? '<label class="campo largo" for="x-email"><span>E-mail</span><input id="x-email" type="email" autocomplete="username" autocapitalize="none"></label>' : ''}
      <label class="campo" for="x-atual"><span>Senha atual</span><input id="x-atual" type="password" autocomplete="current-password"></label><label class="campo" for="x-nova"><span>Senha nova</span><input id="x-nova" type="password" autocomplete="new-password" minlength="6"></label>
      <div class="p-botoes largo"><button type="submit" class="botao menor vazado"><span>Trocar senha</span></button></div></form>
      <h2 class="p-sub">Cópia da agenda</h2><p class="nota">Copia todos os rolês em formato de planilha. É só colar no Excel ou no Google Planilhas.</p><div class="p-botoes"><button type="button" class="botao menor vazado" id="s-copia"><span>Copiar agenda</span></button></div>`;
    $('#f-site').addEventListener('submit', (e) => {
      e.preventDefault(); const w = Loja.numeroZap($('#s-whats').value);
      if (!/^55\d{10,11}$/.test(w)) { recado('Confira o número: precisa ter DDD e o número completo.'); return; }
      agir($('[type=submit]', e.target), () => Loja.salvarConfig({ whats: w, insta: $('#s-insta').value.replace(/[^\w.]/g, ''), local: $('#s-local').value.trim() }), 'Dados salvos.');
    });
    $('#f-senha').addEventListener('submit', async (e) => { e.preventDefault(); if (await agir($('[type=submit]', e.target), () => Loja.trocarSenha($('#x-email')?.value || '', $('#x-atual').value, $('#x-nova').value), 'Senha trocada.')) { e.target.reset(); if (Loja.modo === 'servidor') $('.p-aviso')?.remove(); } });
    $('#s-copia').addEventListener('click', async () => {
      const col = ['Dia', 'Saída', 'Cliente', 'WhatsApp', 'Rolê', 'Jets', 'Total', 'Situação', 'Recado'], lim = (v) => String(v ?? '').replace(/[\t\n]/g, ' ').replace(/^[=+\-@]/, "'$&");
      const linhas = [...Loja.reservas].sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora)).map((r) => [r.data.split('-').reverse().join('/'), r.hora, r.nome, Loja.fone(r.fone), r.pacoteNome, r.jets, r.total, STATUS[r.status], r.obs].map(lim).join('\t'));
      recado(!linhas.length ? 'A agenda está vazia.' : (await copiarTexto([col.join('\t'), ...linhas].join('\n'))) ? `${plural(linhas.length, 'rolê copiado', 'rolês copiados')}. Agora é só colar.` : 'Não consegui copiar neste navegador.');
    });
  }

  /* ---------- ligação com o site ---------- */
  window.Painel = {
    preparar() { Loja.mudou(() => { if (!raiz.hidden && P.dentro && P.aba === 'agenda' && !$('#folha')?.open) abaAgenda(); }); setInterval(() => { if (!raiz.hidden && P.dentro && Loja.modo === 'servidor' && !document.hidden) Loja.espiar().catch(() => {}); }, 30000); },
    async abrir() { if (!P.dentro) { if (!raiz.firstChild) raiz.innerHTML = '<p class="p-abrindo" role="status">Abrindo o painel</p>'; P.dentro = await Loja.dentro(); P.dia = hoje(); } else await Loja.carregar().catch(() => {}); if (!raiz.hidden) pintar(); },
  };
  addEventListener('close', (e) => { if (e.target.id === 'folha' && P.dentro && P.aba === 'agenda') abaAgenda(); }, true);
}
