/* Site público: capa, preços, agendamento e animações. */
{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const { moeda, datas } = Loja, M = window.Motion;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const suave = (v) => { const t = limitar(v); return t * t * (3 - 2 * t); };

  const E = { pacote: '1h', data: '', hora: '', jets: 1, nome: '', fone: '', hab: '', obs: '', codigo: Loja.sortear(4), enviado: false };
  const TOQUE = matchMedia('(hover: hover)').matches ? 'Clique' : 'Toque';
  const total = () => (Loja.pacote(E.pacote)?.preco || 0) * E.jets;

  /* ---------- pecinhas ---------- */
  let sumir;
  window.recado = (t) => { const r = $('#recado'); r.textContent = t; r.classList.add('aparece'); clearTimeout(sumir); sumir = setTimeout(() => r.classList.remove('aparece'), 3600); };

  /* Preço que gira feito marcador: cada número é uma coluna de 0 a 9. */
  function rolar(el, texto) {
    if (el.dataset.v === texto) return;
    const casas = [...texto], antigas = $$('.casa', el).map((c) => c.style.getPropertyValue('--n')).reverse();
    el.dataset.v = texto; el.setAttribute('aria-label', texto); el.setAttribute('role', 'text');
    let n = casas.filter((c) => /\d/.test(c)).length;
    el.innerHTML = casas.map((c) => (/\d/.test(c) ? (n--, `<span class="casa" aria-hidden="true" data-para="${c}" style="--n:${antigas[n] ?? 0}"><i>${'0123456789'.split('').map((d) => `<b>${d}</b>`).join('')}</i></span>`) : `<span aria-hidden="true">${esc(c)}</span>`)).join('');
    el.offsetWidth; // aplica o ponto de partida antes de girar
    $$('.casa', el).forEach((c) => c.style.setProperty('--n', c.dataset.para));
  }

  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch { /* tenta do jeito antigo */ }
    const t = document.createElement('textarea'); t.value = texto; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } t.remove(); return ok;
  }
  window.copiarTexto = copiar;

  /* ---------- capa: o jet é o acelerador ---------- */
  const tempo = $('#tempo'), pista = $('.pista'), mini = $('.pista .mini');
  const LUZ = { '10m': 0, '30m': .03, '1h': .08, '2h': .55, dia: 1 }; // quanto mais tempo, mais perto do pôr do sol
  let pos = 0, larg = 0, anim, mexendo = false, balanco = 0;

  const altura = (x) => 41 + Math.sin(x * .031) * 6;
  function caminho(de, ate) { let d = ''; for (let x = de; x <= ate; x += 5) d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${altura(x).toFixed(1)}`; return d || `M${de} ${altura(de)}`; }
  function porJet(p, vel = 0) {
    pos = p; const n = Loja.ativos().length || 1, f = larg / n / 2, x = f + (larg / n) * p;
    balanco += (limitar(vel, -1, 1) - balanco) * .3;
    const inclina = Math.atan((altura(x + 14) - altura(x - 14)) / 28) * 57.3 - balanco * 13;
    mini.style.transform = `translate(${x.toFixed(1)}px, ${altura(x).toFixed(1)}px) rotate(${inclina.toFixed(1)}deg)`;
    $('.rastro').setAttribute('d', caminho(6, Math.max(8, x - 20)));
  }
  function medirPista() {
    larg = pista.clientWidth; pista.style.setProperty('--polegar', `${larg / (Loja.ativos().length || 1)}px`); $('.pista svg').setAttribute('viewBox', `0 0 ${larg} ${pista.clientHeight}`);
    $('.rastro-base').setAttribute('d', caminho(6, larg - 6)); porJet(pos);
  }
  function irPara(i) {
    anim?.stop?.();
    if (calmo || !M) { porJet(i); return; }
    let antes = pos; anim = M.animate(pos, i, { type: 'spring', stiffness: 210, damping: 19, mass: .8, onUpdate: (v) => { porJet(v, (v - antes) * 9); antes = v; } });
  }
  function pintarCapa() {
    const lista = Loja.ativos(), i = Math.max(0, lista.findIndex((p) => p.id === E.pacote)), p = lista[i];
    tempo.max = Math.max(0, lista.length - 1); tempo.step = '0.01';
    $('#marcas').innerHTML = lista.map((q) => `<button type="button" data-p="${esc(q.id)}" aria-pressed="${q.id === E.pacote}">${esc(q.nome.replace(' minutos', ' min'))}</button>`).join('');
    if (!mexendo) { tempo.value = i; irPara(i); }
    if (larg) pista.style.setProperty('--polegar', `${larg / (lista.length || 1)}px`);
    if (!p) return;
    tempo.setAttribute('aria-valuetext', `${p.nome}, ${moeda(p.preco)}`);
    rolar($('#preco-capa'), moeda(p.preco));
    $('#preco-nota').textContent = `${p.nome}, por jet`; $('#cta-capa i').textContent = ` ${p.nome.toLowerCase()}`;
    const luz = LUZ[p.id] ?? i / Math.max(1, lista.length - 1);
    $('#cena-dia').style.setProperty('--tarde', luz); $('#cena-dia').dataset.tarde = luz;
    if ($('#cena-dia').classList.contains('viva')) Mar.tarde(luz);
  }
  tempo.addEventListener('input', () => {
    mexendo = true; anim?.stop?.(); const v = Number(tempo.value); porJet(v, (v - pos) * 14);
    const p = Loja.ativos()[Math.round(v)]; if (p && p.id !== E.pacote) escolher({ pacote: p.id });
  });
  const soltar = () => { if (!mexendo) return; mexendo = false; const i = Math.round(Number(tempo.value)); tempo.value = i; irPara(i); };
  tempo.addEventListener('change', soltar); tempo.addEventListener('pointerup', soltar); tempo.addEventListener('pointercancel', soltar);
  tempo.addEventListener('keydown', (e) => {
    const l = Loja.ativos(), i = l.findIndex((p) => p.id === E.pacote);
    const j = { ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, Home: 0, End: l.length - 1 }[e.key];
    if (j === undefined) return; e.preventDefault(); if (l[j]) escolher({ pacote: l[j].id });
  });
  $('#marcas').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { const id = b.dataset.p; escolher({ pacote: id }); $(`#marcas [data-p="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); } });

  /* ---------- preços ---------- */
  const duracao = (p) => (Loja.diaTodo(p) ? Loja.min(Loja.cfg.fecha) - Loja.min(Loja.cfg.abre) : p.min);
  const h = (t) => t.replace(/^0/, '').replace(':00', 'h').replace(':', 'h');
  function frase(p) {
    const hora = Loja.pacote('1h'), porHora = p.preco / duracao(p) * 60, sai = duracao(p) >= 60 ? ` Sai a ${moeda(porHora)} a hora.` : '';
    if (Loja.diaTodo(p)) return `Das ${h(Loja.cfg.abre)} às ${h(Loja.cfg.fecha)}, o mar é seu.${sai}`;
    return ({ '10m': 'Pra sentir o gostinho.', '30m': 'Dá pra acelerar e ainda parar pra foto.', '1h': `Tempo de sobra pra ver o Rio do mar.`, '2h': `Sem olhar pro relógio.${hora && porHora < hora.preco ? sai : ''}` })[p.id] || '';
  }
  function pintarPrecos() {
    const l = Loja.ativos(), maior = Math.max(...l.map(duracao)), hora = l.map((p) => p.preco / duracao(p));
    $('.precos h2').textContent = hora.every((v, i) => !i || v < hora[i - 1]) ? 'Quanto mais tempo no mar, mais barata fica a hora' : 'Quanto tempo você quer no mar?';
    $('#lista-precos').innerHTML = l.map((p) => `<li data-p="${esc(p.id)}"${p.id === E.pacote ? ' data-ativo' : ''}><a href="#agendar"><span class="so-voz">Agendar</span><span class="dur">${esc(p.nome)}</span><span class="val">${esc(moeda(p.preco))}</span><span class="desc">${esc(frase(p))}</span><span class="esteira" style="--t:${(duracao(p) / maior).toFixed(4)}"></span></a></li>`).join('');
  }
  $('#lista-precos').addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) escolher({ pacote: li.dataset.p }); });

  /* ---------- agendamento ---------- */
  const hoje = () => Loja.agoraRio().data;
  function pintarPacotes() {
    $('#op-pacote').innerHTML = Loja.ativos().map((p) => `<label class="op"><input type="radio" name="pacote" id="p-${esc(p.id)}" value="${esc(p.id)}"${p.id === E.pacote ? ' checked' : ''}><span>${esc(p.nome)}</span><b>${esc(moeda(p.preco))}</b></label>`).join('');
  }

  /* Calendário: um mês por vez, de hoje até seis meses pra frente. */
  let mes = '';
  const doMes = (d) => d.slice(0, 8) + '01';
  const outroMes = (d, n) => { const [a, m] = d.split('-').map(Number), t = a * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}-01`; };
  function diasDoMes(m) {
    const n = hoje(), fim = Loja.somarDias(n, 180), p = Loja.pacote(E.pacote), r = [];
    for (let d = m; doMes(d) === m; d = Loja.somarDias(d, 1)) r.push({ d, livre: d >= n && d <= fim && Loja.diaAberto(d) && Loja.horarios(d, p).some((x) => !x.passou && x.livres >= E.jets) });
    return r;
  }
  function pintarDias() {
    const n = hoje();
    if (!mes || mes < doMes(n)) { mes = doMes(E.data || n); if (!diasDoMes(mes).some((x) => x.livre)) mes = outroMes(mes, 1); }
    $('#mes-nome').textContent = datas.mesAno(mes); $('#mes-antes').disabled = mes <= doMes(n); $('#mes-depois').disabled = mes >= doMes(Loja.somarDias(n, 180));
    // no mês de hoje, as semanas que já passaram não aparecem
    const lista = diasDoMes(mes).filter((x) => x.d >= Loja.somarDias(n, -Loja.semana(n)));
    $('#op-data').innerHTML = '<i></i>'.repeat(Loja.semana(lista[0].d)) + lista.map(({ d, livre }) => `<label class="dia"><input type="radio" name="data" id="d-${d}" value="${d}"${d === E.data ? ' checked' : ''}${livre ? '' : ' disabled'} aria-label="${esc(datas.longa(d))}${livre ? '' : ', sem horário'}"><span>${datas.dia(d)}${d === n ? '<small>hoje</small>' : ''}</span></label>`).join('');
  }
  const virarMes = (n) => { mes = outroMes(mes, n); pintarDias(); };
  $('#mes-antes').addEventListener('click', () => virarMes(-1)); $('#mes-depois').addEventListener('click', () => virarMes(1));

  function pintarHoras() {
    const c = $('#op-hora'), p = Loja.pacote(E.pacote), dica = $('#dica-hora');
    if (!E.data) { dica.textContent = 'Os horários livres aparecem aqui.'; c.innerHTML = '<p class="vazio">Primeiro escolha o dia, no passo 2.</p>'; return; }
    const l = Loja.horarios(E.data, p).filter((x) => !x.passou);
    dica.textContent = l.length ? `Horários de ${datas.longa(E.data)}. ${TOQUE} em um.` : `Sem horário em ${datas.longa(E.data)}.`;
    c.innerHTML = l.length ? l.map((x) => { const da = x.livres >= E.jets; return `<label class="op"><input type="radio" name="hora" id="h-${x.hora.replace(':', '')}" value="${x.hora}"${x.hora === E.hora ? ' checked' : ''}${da ? '' : ' disabled'}><span>${x.hora}${da ? '' : '<small>lotado</small>'}</span></label>`; }).join('') : '<p class="vazio">Não sobrou horário nesse dia. Escolha outro.</p>';
  }
  function pintarJets() {
    const mx = Loja.cfg.jets; $('#n-jets').textContent = E.jets; $('#menos').disabled = E.jets <= 1; $('#mais').disabled = E.jets >= mx; $('#max-jets').textContent = mx;
    $('#jets-nota').textContent = `Use os botões. Até ${mx} no mesmo horário${E.jets > 1 ? `, ${moeda(Loja.pacote(E.pacote)?.preco || 0)} cada` : ''}.`;
  }
  const pedido = () => { const p = Loja.pacote(E.pacote); return { codigo: E.codigo, pacote: p.id, pacoteNome: p.nome, min: p.min, data: E.data, hora: E.hora, jets: E.jets, nome: E.nome.trim(), fone: E.fone.replace(/\D/g, ''), hab: E.hab, obs: E.obs.trim(), total: total() }; };
  function falta() {
    if (!E.data) return ['g-data', 'Falta escolher o dia.'];
    if (!E.hora) return ['g-hora', 'Falta escolher a hora de sair.'];
    if (E.nome.trim().length < 2) return ['g-nome', 'Falta o seu nome.'];
    return null;
  }
  /* Cada passo mostra se já foi (✓) e qual é o próximo. */
  function pintarPassos() {
    let achou = false; const nome = E.nome.trim().length > 1;
    for (const [id, ok] of [['g-pacote', true], ['g-data', !!E.data], ['g-hora', !!E.hora], ['g-jets', true], ['g-nome', nome]]) { const g = $('#' + id); g.classList.toggle('feito', ok); g.classList.toggle('agora', !ok && !achou); achou ||= !ok; }
  }
  function pintarBilhete() {
    pintarPassos();
    const p = Loja.pacote(E.pacote); if (!p) return;
    $('#b-tempo').textContent = p.nome; $('#b-data').textContent = E.data ? datas.curta(E.data) : 'Escolha o dia'; $('#b-hora').textContent = E.hora || 'Escolha a hora'; $('#b-jets').textContent = E.jets;
    rolar($('#b-total'), moeda(total()));
    $('#barra-tempo').textContent = E.jets > 1 ? `${p.nome}, ${E.jets} jets` : p.nome; $('#barra-preco').textContent = moeda(total());
    const f = falta(), link = f ? '#agendar' : Loja.linkZap(Loja.cfg.whats, Loja.textoPedido(pedido()));
    $('#enviar').href = link; if (!f) $('#abrir-de-novo').href = link;
  }
  function escolher(muda) {
    const antes = E.pacote; Object.assign(E, muda);
    if (!Loja.pacote(E.pacote)?.ativo) E.pacote = (Loja.ativos().find((p) => p.id === '1h') || Loja.ativos()[0])?.id;
    E.jets = limitar(E.jets, 1, Loja.cfg.jets);
    if (E.data) { const ok = Loja.horarios(E.data, Loja.pacote(E.pacote)).filter((x) => !x.passou && x.livres >= E.jets); if (!ok.length) E.data = ''; if (!ok.some((x) => x.hora === E.hora)) E.hora = Loja.diaTodo(Loja.pacote(E.pacote)) && ok[0] ? ok[0].hora : ''; } else E.hora = '';
    if ('pacote' in muda || antes !== E.pacote) {
      pintarCapa(); $$('#lista-precos li').forEach((li) => li.toggleAttribute('data-ativo', li.dataset.p === E.pacote));
      $$('#op-pacote input').forEach((i) => (i.checked = i.value === E.pacote));
    }
    if ('pacote' in muda || 'jets' in muda) pintarDias();
    if ('pacote' in muda || 'jets' in muda || 'data' in muda) pintarHoras();
    pintarJets(); pintarBilhete(); limparFalta();
  }
  function limparFalta() { $$('.falta').forEach((g) => g.classList.remove('falta')); const a = $('#aviso'); if (a.classList.contains('ruim')) { a.classList.remove('ruim'); a.textContent = 'Você não paga nada aqui. O pagamento é combinado no Zap.'; } }

  $('#pedido').addEventListener('submit', (e) => e.preventDefault());
  let dedo = 0; $('#op-data').addEventListener('pointerup', () => (dedo = performance.now()));
  $('#pedido').addEventListener('change', (e) => {
    const { name, value } = e.target; if (!['pacote', 'data', 'hora', 'hab'].includes(name)) return;
    escolher({ [name]: value });
    // tocou no dia: se os horários ficaram fora da tela, traz pra perto
    if (name === 'data' && performance.now() - dedo < 700) { const y = $('#g-hora').getBoundingClientRect().top, alvo = innerHeight * .42; if (y > innerHeight * .6) scrollBy({ top: y - alvo, behavior: calmo ? 'auto' : 'smooth' }); }
  });
  const mascara = (v) => { const d = v.replace(/\D/g, '').slice(0, 11); return d.length < 3 ? d : d.length < 8 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`; };
  for (const id of ['nome', 'fone', 'obs']) $('#' + id).addEventListener('input', (e) => { if (id === 'fone' && e.inputType !== 'deleteContentBackward') e.target.value = mascara(e.target.value); E[id] = e.target.value; pintarBilhete(); limparFalta(); if (id !== 'obs') Loja.cofre.por('quem', { nome: E.nome, fone: E.fone }); });
  $('#menos').addEventListener('click', () => escolher({ jets: E.jets - 1 })); $('#mais').addEventListener('click', () => escolher({ jets: E.jets + 1 }));

  $('#enviar').addEventListener('click', (e) => {
    const f = falta();
    if (f) {
      e.preventDefault(); const g = $('#' + f[0]), a = $('#aviso'); a.textContent = f[1]; a.classList.add('ruim');
      g.firstElementChild.dataset.erro = f[1]; g.classList.remove('falta'); g.offsetWidth; g.classList.add('falta');
      g.scrollIntoView({ block: 'start', behavior: calmo ? 'auto' : 'smooth' }); recado(f[1]);
      $('input:not(:disabled)', g)?.focus({ preventScroll: true }); return;
    }
    const p = { ...pedido(), site: $('#site-extra').value };
    Loja.pedir(p).catch((erro) => { if (erro.codigo === 409) recado(erro.message); });
    setTimeout(() => mostrarEnviado(true), 350);
  });
  function mostrarEnviado(sim) {
    const c = $('.canhoto'), fim = () => { c.hidden = sim; $('#enviado').hidden = !sim; c.style.cssText = ''; };
    E.enviado = sim;
    if (!sim || calmo || !M) { fim(); return; }
    M.animate(c, { rotate: [0, 9], y: [0, 260], opacity: [1, 1, 0] }, { duration: .6, ease: [.5, 0, .9, .4] }).then(() => { fim(); M.animate('#enviado', { y: [-24, 0], opacity: [0, 1] }, { type: 'spring', stiffness: 260, damping: 22 }); });
  }
  $('#copiar').addEventListener('click', async () => recado((await copiar(Loja.textoPedido(pedido()))) ? 'Mensagem copiada. Cole na conversa com a Equipe G.' : 'Não consegui copiar. Toque em Abrir de novo.'));
  $('#outro').addEventListener('click', () => { E.codigo = Loja.sortear(4); mostrarEnviado(false); escolher({ data: '', hora: '' }); pintarDias(); $('#g-data').scrollIntoView({ block: 'start', behavior: calmo ? 'auto' : 'smooth' }); });

  /* ---------- contato ---------- */
  function pintarContato() {
    const c = Loja.cfg, z = Loja.linkZap(c.whats);
    $('#pe-zap').href = z; $('#pe-zap').textContent = Loja.fone(c.whats); $('#zap-direto').href = Loja.linkZap(c.whats, 'Fala, Equipe G! Tenho uma dúvida sobre o rolê de jet ski.');
    $('#pe-insta').href = `https://www.instagram.com/${encodeURIComponent(c.insta)}`; $('#pe-insta').textContent = '@' + c.insta; $('#pe-insta').closest('p').hidden = !c.insta;
    $('#r-local').textContent = c.local ? `O ponto de saída é ${c.local.replace(/\.$/, '')}.` : 'O ponto de saída vai no Zap, junto com a confirmação.';
  }
  function pintarTudo() { pintarCapa(); pintarPrecos(); pintarPacotes(); pintarContato(); escolher({ pacote: E.pacote, jets: E.jets, data: E.data }); }

  /* ---------- rolagem ---------- */
  const topo = $('#topo'), barra = $('#barra'), comando = $('#comando'), dia = $('#cena-dia'), tarde = $('#cena-tarde');
  let y0 = 0;
  function aoRolar() {
    const y = scrollY, alto = innerHeight, ag = $('#agendar').getBoundingClientRect(), fim = $('#fim').getBoundingClientRect();
    topo.classList.toggle('solido', y > alto * .72); topo.classList.toggle('some', y > alto && y > y0 + 4 && !topo.contains(document.activeElement)); if (Math.abs(y - y0) > 4 || y < alto) y0 = y;
    const some = limitar(1 - y / (alto * .19)); comando.style.opacity = some; comando.style.visibility = some ? '' : 'hidden';
    barra.classList.toggle('sobe', y > alto * .9 && !(ag.top < alto * .75 && ag.bottom > alto * .3) && fim.top > alto * .6);
  }
  addEventListener('scroll', aoRolar, { passive: true });

  /* A foto chega perto do banco e abre enquanto passa pela tela. Não prende a rolagem. */
  function ligarVitrine() {
    const q = $('#quadro'), img = $('img', q), por = (v) => (img.style.transform = `scale(${(1.34 - .34 * suave(v)).toFixed(4)})`);
    por(0); M.scroll(por, { target: q, offset: ['start end', 'end 0.6'] });
  }
  /* O jet anda pela onda conforme a pessoa rola. */
  function ligarPercurso() {
    const c = $('#percurso'), j = $('.mini', c), o = $('.onda-base', c), L = o.getTotalLength();
    const por = (v) => { const e = suave(v), a = o.getPointAtLength(L * e), b = o.getPointAtLength(Math.min(L, L * e + 6)), sx = c.clientWidth / 1200, sy = c.firstElementChild.clientHeight / 120, w = j.offsetWidth; j.style.transform = `translate(${(a.x * sx - w * (.15 + .7 * e)).toFixed(1)}px, ${(a.y * sy - w * .34).toFixed(1)}px) rotate(${(Math.atan2((b.y - a.y) * sy, (b.x - a.x) * sx + .001) * 26).toFixed(1)}deg)`; };
    por(0); M.scroll(por, { target: c, offset: ['start 0.92', 'start 0.25'] });
  }

  /* ---------- mar vivo ---------- */
  async function ligarMar() {
    dia._linha = () => $('#precos').getBoundingClientRect().top - dia.getBoundingClientRect().top + Math.max(0, 30 - scrollY * .3);
    tarde._linha = () => { const t = tarde.getBoundingClientRect(), p = suave((1 - t.top / innerHeight - .30) / .62); return -70 + (t.height + 150) * p; };
    tarde.style.setProperty('--tarde', 1);
    const semMar = () => document.documentElement.classList.add('sem-mar');
    if (!(await Mar.iniciar([dia, tarde]))) { semMar(); return; }
    addEventListener('mar-parou', semMar);
    const visiveis = new Set();
    const olho = new IntersectionObserver((l) => {
      l.forEach((e) => (e.isIntersecting ? visiveis.add(e.target) : visiveis.delete(e.target)));
      const alvo = visiveis.has(dia) ? dia : visiveis.has(tarde) ? tarde : null; alvo ? Mar.montar(alvo) : Mar.desligar();
    });
    olho.observe(dia); olho.observe(tarde);
    let ux = 0, uy = 0;
    const mexer = (e) => {
      const c = e.currentTarget.querySelector('.cena').getBoundingClientRect(), x = e.clientX - c.left, y = e.clientY - c.top;
      if (e.pointerType === 'mouse') Mar.mira(x / c.width * 2 - 1, y / c.height * 2 - 1);
      if (Math.hypot(x - ux, y - uy) > 70 || e.type === 'pointerdown') { ux = x; uy = y; Mar.tocar(x, y, e.type === 'pointerdown' ? 1 : .55); }
    };
    $$('.palco').forEach((p) => { p.addEventListener('pointermove', mexer, { passive: true }); p.addEventListener('pointerdown', mexer, { passive: true }); });
  }

  /* ---------- troca entre site e painel ---------- */
  function rota() {
    const painel = location.hash === '#painel';
    $('#site').hidden = painel; $('#painel').hidden = !painel; document.body.classList.toggle('no-painel', painel);
    if (painel) { Mar.pausar(true); window.Painel?.abrir(); scrollTo(0, 0); } else { Mar.pausar(false); dispatchEvent(new Event('resize')); aoRolar(); }
  }
  addEventListener('hashchange', rota);
  window.voltarAoSite = () => { location.hash = '#inicio'; };

  /* ---------- começo ---------- */
  async function comecar(estado) {
    const quem = Loja.cofre.ler('quem', {}); Object.assign(E, { nome: quem.nome || '', fone: quem.fone || '' }, estado?.E || {});
    $('#nome').value = E.nome; $('#fone').value = E.fone; $('#obs').value = E.obs; $$('[name=hab]').forEach((i) => (i.checked = i.value === E.hab));
    $$('.dica').forEach((d) => (d.textContent = d.textContent.replace(/^Toque/, TOQUE)));
    pintarTudo(); medirPista(); aoRolar();
    addEventListener('resize', medirPista);
    if (M && !calmo) { ligarVitrine(); ligarPercurso(); }
    Loja.mudou(pintarTudo);
    const inicio = Loja.iniciar();
    window.Painel?.preparar(); rota();
    ligarMar();
    await inicio; pintarTudo();
    setInterval(() => { if (!document.hidden) Loja.atualizar(); }, 5 * 60 * 1000);
  }
  window.claude?.hot?.snapshot?.(() => ({ E: { ...E } }));
  addEventListener('DOMContentLoaded', () => { window.claude?.hot?.ready ? window.claude.hot.ready(comecar) : comecar(window.claude?.hot?.data ?? {}); });
}
