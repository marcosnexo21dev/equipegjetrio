/*
 * Mar vivo.
 *
 * Pega a foto dos jets da Equipe G e anima em tempo real na placa de vídeo (WebGL):
 * a água corre, o jet balança, a cena ganha profundidade com o dedo ou o mouse,
 * a luz vai do dia ao pôr do sol e, ao rolar a página, a câmera mergulha.
 *
 * Três mapas alimentam o desenho:
 *   mar-*.webp   a foto, com o céu transparente (o letreiro passa por trás do morro)
 *   mapa-*.webp  vermelho = água, verde = profundidade, azul = o que balança
 *   onda         relevo de ondinhas que se repete, criado aqui mesmo
 *
 * Se o aparelho não tiver WebGL, a foto parada continua no lugar.
 */
const Mar = (() => {
  const VERTICE = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';

  const PIXEL = `
precision highp float;
uniform sampler2D uImg, uMapa, uOnda, uTxt;
uniform vec2 uTela, uMira;
uniform vec4 uFoto, uTxtR, uToque[4];
uniform float uEsc, uCx, uJx, uAsp, uT, uTarde, uLinha, uSolX;

const float HOR = 0.3782;             // altura do horizonte dentro da foto

vec4 onda(vec2 q){
  // três camadas em direções diferentes, pra crista nenhuma virar uma linha reta
  vec2 q2 = vec2(q.x * .82 - q.y * .57, q.x * .57 + q.y * .82), q3 = vec2(q.x * .88 + q.y * .47, q.y * .88 - q.x * .47);
  vec4 a = texture2D(uOnda, q * .55 + vec2(.010, .017) * uT);
  vec4 b = texture2D(uOnda, q2 * 1.31 + vec2(-.021, .013) * uT + .37);
  vec4 c = texture2D(uOnda, q3 * 3.3 + vec2(.017, .034) * uT + .71);
  return vec4((a.xy - .5) * 1.0 + (b.xy - .5) * .9 + (c.xy - .5) * .8, a.z * .5 + b.z * .5, c.z);
}

vec4 cena(vec2 P){
  vec2 uv = (P - uFoto.xy) / uFoto.zw;
  // passou da borda esquerda da foto? o mar segue com um pedaço de outro lugar, emendado aos poucos
  float fora = 1. - smoothstep(0., .08, uv.x);
  uv.y = 1. - abs(1. - uv.y);
  uv = clamp(uv, vec2(-.30, 0.), vec2(1.));
  vec3 m = texture2D(uMapa, uv).rgb;

  // profundidade: perto anda mais, longe anda menos
  uv = clamp(uv - uMira * (m.g - .40) * vec2(.016 / uAsp, .008), vec2(-.30, 0.), vec2(1.));
  m = texture2D(uMapa, uv).rgb;

  // o jet balança na marola
  float giro = sin(uT * .92) * .0085 + sin(uT * .53 + 1.3) * .0055;
  float sobe = sin(uT * .92 + .8) * .0032 + sin(uT * 1.37) * .0014;
  vec2 r = vec2((uv.x - uJx) * uAsp, uv.y - .70);
  uv += m.b * vec2(-giro * r.y / uAsp, giro * r.x + sobe);

  // água em perspectiva
  float d = max((uv.y - HOR) / (1. - HOR), 0.);
  float z = 1. / (d * 1.1 + .020);
  vec2 q = vec2((uv.x - uCx) * uAsp * z * .46, z * .34);
  vec4 o = onda(q);
  float yHor = uFoto.y + HOR * uFoto.w;

  // anéis onde a pessoa toca
  float anel = 0.;
  for (int i = 0; i < 4; i++) {
    float t = uT - uToque[i].z;
    if (t > 0. && t < 3.2) {
      vec2 e = (P - uToque[i].xy) * vec2(1., 2.5 - d * .8);
      float R = length(e), f = R - t * 150.;
      float w = sin(f * .16) * exp(-f * f * .0016) * exp(-t * 1.25) * uToque[i].w;
      o.xy += w * e / max(R, 6.) * 1.5;
      anel += max(w, 0.);
    }
  }

  float agua = m.r;
  vec2 uv2 = uv + o.xy * vec2(.0085 / uAsp, .0062) * (d * .95 + .10) * agua;
  float a2 = texture2D(uMapa, uv2).r;
  uv2 = mix(uv, uv2, a2);

  // corrente contínua: duas cópias da água andando e se revezando
  float f1 = fract(uT * .085), f2 = fract(uT * .085 + .5);
  vec2 anda = vec2(-.040 / uAsp, .017) * (d * .85 + .015) * agua;
  vec2 s1 = uv2 - anda * (f1 - .5), s2 = uv2 - anda * (f2 - .5);
  s1 = mix(uv2, s1, smoothstep(.7, 1., texture2D(uMapa, s1).r));
  s2 = mix(uv2, s2, smoothstep(.7, 1., texture2D(uMapa, s2).r));
  float vez = abs(f1 - .5) * 2.;
  vec4 c = mix(texture2D(uImg, s1), texture2D(uImg, s2), vez);
  if (fora > 0.) { vec2 p = vec2(.30, 0.); c = mix(c, mix(texture2D(uImg, s1 + p), texture2D(uImg, s2 + p), vez), fora); }
  vec3 cor = c.rgb / max(c.a, .004);
  float espuma = smoothstep(.62, .85, min(cor.r, cor.g)) * agua;

  // luz nas ondas
  float luz = o.y * 1.15 + o.x * .45;
  cor *= 1. + agua * (1. - espuma) * luz * mix(.20, .34, d);
  float brilho = smoothstep(.60, .86, o.z) * smoothstep(.52, .80, o.w);
  float solLado = exp(-pow((uv.x - uSolX) * 2.6, 2.));
  cor += agua * brilho * mix(vec3(.30, .38, .38) * (.35 + .65 * solLado), vec3(1.2, .66, .30) * (.12 + 1.25 * solLado), uTarde) * (1. - d * .35);
  cor += agua * anel * vec3(.30, .38, .38);

  // reflexo do letreiro
  vec2 esp = vec2(P.x + o.x * 60. * (d + .10), 2. * yHor - P.y + o.y * 70. * (d + .12));
  vec2 tx = (esp - uTxtR.xy) / uTxtR.zw;
  if (uTxtR.z > 0. && tx.x > 0. && tx.x < 1. && tx.y > 0. && tx.y < 1.) {
    float l = texture2D(uTxt, tx).a;
    cor = mix(cor, mix(vec3(.90, .98, 1.), vec3(1., .90, .78), uTarde), l * .50 * exp(-d * 4.6) * agua);
  }

  // fim de tarde: morro e jets esquentam, a água vira espelho do céu
  float L = dot(cor, vec3(.30, .59, .11));
  vec3 mapa = mix(vec3(.10, .07, .22), vec3(1.10, .66, .42), smoothstep(.02, .86, L));
  vec3 quente = mix(cor * vec3(.98, .70, .60), mapa, .62) * .92;
  quente = mix(quente, vec3(.93, .46, .36), (1. - agua) * step(uv.y, HOR + .01) * .30 * (1. - m.g));
  float refl = pow(1. - clamp(d, 0., 1.), 3.2);
  float v = clamp((L - .13) * 1.02 + refl * .46 + luz * .42 + (solLado - .35) * .20, 0., 1.);
  vec3 agua2 = mix(vec3(.100, .080, .270), vec3(.580, .225, .450), smoothstep(-.05, .52, v));
  agua2 = mix(agua2, vec3(.985, .520, .370), smoothstep(.36, .88, v));
  agua2 = mix(agua2, vec3(1.0, .840, .560), smoothstep(.74, 1., v) * (.35 + .65 * solLado));
  agua2 = mix(agua2, vec3(1., .80, .70), espuma * .8);
  quente = mix(quente, agua2 + agua * brilho * vec3(.8, .45, .22) * solLado, agua);
  cor = mix(cor, quente, uTarde);

  return vec4(clamp(cor, 0., 1.) * c.a, c.a);
}

float marola(float x){
  return sin(x * .0125 + uT * 1.25) * 8. + sin(x * .029 - uT * 1.8) * 4.5 + sin(x * .0061 + uT * .6) * 9.;
}

vec3 fundo(vec2 P, float s){
  float p = clamp(s / 1500., 0., 1.);
  vec3 c = mix(vec3(.030, .560, .690), vec3(.004, .330, .520), smoothstep(0., .22, p));
  c = mix(c, vec3(.004, .175, .310), smoothstep(.16, .62, p));
  c = mix(c, vec3(.005, .105, .200), smoothstep(.55, 1., p));
  // raios de sol entrando na água
  float a = P.x * .00115 + s * .00036;
  float r1 = texture2D(uOnda, vec2(a * 1.1 + uT * .0045, uT * .006)).z;
  float r2 = texture2D(uOnda, vec2(a * 2.7 - uT * .0062, .43 + uT * .004)).z;
  float raio = smoothstep(.44, .92, r1 * .62 + r2 * .52);
  c += raio * exp(-p * 4.2) * vec3(.16, .34, .34);
  // malha de luz logo abaixo da superfície
  vec2 k = vec2(P.x * .0022, s * .0060);
  float m1 = texture2D(uOnda, k + vec2(.02, .013) * uT).z, m2 = texture2D(uOnda, k * 1.35 - vec2(.016, .010) * uT + .5).z;
  c += pow(1. - abs(m1 - m2), 14.) * exp(-s * .011) * vec3(.14, .26, .24);
  // bolhas
  for (int i = 0; i < 3; i++) {
    float n = float(i), t = 74. + n * 46.;
    vec2 g = vec2(P.x + n * 37. + sin(P.y * .012 + uT * .8 + n) * 9., P.y + uT * (24. + n * 13.));
    vec2 id = floor(g / t), e = fract(g / t) - .5;
    float h = fract(sin(dot(id, vec2(12.99, 78.23)) + n * 4.1) * 43758.5);
    float R = (h * .055 + .018), D = length(e - (vec2(h, fract(h * 7.3)) - .5) * .7);
    c += step(.84, h) * (smoothstep(R, R - .02, D) - .62 * smoothstep(R - .01, R - .04, D)) * vec3(.13, .23, .25) * exp(-p * 2.) * smoothstep(20., 160., s);
  }
  return c;
}

void main(){
  vec2 P = vec2(gl_FragCoord.x, uTela.y * uEsc - gl_FragCoord.y) / uEsc;
  float s = P.y - uLinha - marola(P.x);
  vec4 c;
  if (s < 0.) {
    c = cena(P);
  } else {
    c = vec4(fundo(P, s), 1.);
    float k = exp(-s * .030);
    if (k > .04) {
      vec4 r = cena(vec2(P.x + sin(s * .11 - uT * 2.2) * 7., P.y - s * 1.55));
      vec3 ceu = mix(vec3(.62, .85, .98), vec3(1., .70, .46), uTarde);
      c.rgb = mix(c.rgb, (r.rgb + ceu * (1. - r.a)) * vec3(.55, .92, .98), k * .62);
    }
  }
  // lâmina d'água
  float fio = exp(-abs(s) * .42), gordo = exp(-max(s, 0.) * .085) * step(0., s);
  c = mix(c, vec4(.93, 1., 1., 1.), clamp(fio * .9 + gordo * .26, 0., 1.));
  gl_FragColor = c;
}`;

  let gl, tela, prog, U = {}, tex = {}, cenaAtual = null, pronto = false, vivo = false, quadro = 0;
  let escala = 1, inicio = 0, lentos = 0, medidos = 0, soma = 0, ultimo = 0;
  const alvo = { tarde: 0, mx: 0, my: 0 }, agora = { tarde: 0, mx: 0, my: 0 };
  const toques = new Float32Array(16).fill(-99);
  let proximoToque = 0, medida = null, pausado = false, sozinho = true;
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Ondinhas que se repetem sem emenda: soma de ondas com número inteiro de voltas. */
  function relevo(N = 256) {
    const sen = new Float32Array(N), cos = new Float32Array(N);
    for (let i = 0; i < N; i++) { sen[i] = Math.sin(i / N * 2 * Math.PI); cos[i] = Math.cos(i / N * 2 * Math.PI); }
    let semente = 9; const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
    const h = new Float32Array(N * N), gx = new Float32Array(N * N), gy = new Float32Array(N * N);
    for (let w = 0; w < 46; w++) {
      const k = 3.5 + sorte() ** 1.2 * 17, a = 1.45 + (sorte() - .5) * 2.7;
      const kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k) || 1, f = Math.floor(sorte() * N);
      const amp = 1 / Math.pow(Math.hypot(kx, ky), 1.05);
      for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
        const j = (((kx * x + ky * y + f) % N) + N) % N;
        h[i] += amp * sen[j]; gx[i] += amp * kx * cos[j]; gy[i] += amp * ky * cos[j];
      }
    }
    const faixa = (v) => { let s = 0; for (const n of v) s += n * n; return Math.sqrt(s / v.length) * 5.2; };
    const fh = faixa(h), fx = faixa(gx), fy = faixa(gy), px = new Uint8Array(N * N * 4);
    const byte = (v) => Math.max(0, Math.min(255, 127.5 + v * 255));
    for (let i = 0; i < N * N; i++) { px[i * 4] = byte(gx[i] / fx); px[i * 4 + 1] = byte(gy[i] / fy); px[i * 4 + 2] = byte(h[i] / fh); px[i * 4 + 3] = 255; }
    return px;
  }

  function compilar(tipo, texto) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, texto); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }

  function textura(fonte, { repete = false, mip = false, multiplica = false, lado = 0 } = {}) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, multiplica);
    if (lado) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, lado, lado, 0, gl.RGBA, gl.UNSIGNED_BYTE, fonte);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fonte);
    const borda = repete ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, borda);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, borda);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const podeMip = mip && (lado || (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext));
    if (podeMip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, podeMip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    return t;
  }

  const carregar = (src) => new Promise((ok, erro) => {
    const i = new Image();
    i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i));
    i.onerror = erro; i.src = src;
  });

  /* Desenha o letreiro numa imagem pequena, só pra servir de reflexo na água. */
  function espelhar(cena) {
    const el = cena.querySelector('.letreiro'), caixa = medida;
    if (!el || cena.dataset.reflexo !== 'sim' || !caixa) { medida && (medida.txt = [0, 0, 0, 0]); return; }
    const r = el.getBoundingClientRect(), b = cena.getBoundingClientRect(), folga = 20;
    const w = Math.round(r.width + folga * 2), h = Math.round(r.height + folga * 2), e = .5;
    const c = document.createElement('canvas'); c.width = Math.max(2, w * e); c.height = Math.max(2, h * e);
    const x = c.getContext('2d'), est = getComputedStyle(el), corpo = parseFloat(est.fontSize);
    x.scale(e, e); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
    x.font = `italic 900 ${corpo}px Letreiro, Archivo, sans-serif`;
    if ('letterSpacing' in x) x.letterSpacing = est.letterSpacing;
    const linhas = [...el.querySelectorAll('.linha')];
    linhas.forEach((l) => x.fillText(l.textContent, l.offsetLeft + folga, l.offsetTop + folga + l.offsetHeight * .5 + corpo * .334)); // offset ignora a animação de entrada
    if (tex.txt) gl.deleteTexture(tex.txt);
    gl.activeTexture(gl.TEXTURE3); tex.txt = textura(c);
    medida.txt = [r.left - b.left - folga, r.top - b.top - folga, w, h];
  }

  function medir() {
    if (!cenaAtual || !pronto) return;
    const b = cenaAtual.getBoundingClientRect(), p = cenaAtual.querySelector('.placa').getBoundingClientRect();
    const w = Math.round(b.width), h = Math.round(b.height);
    if (!w || !h) return;
    medida = { w, h, foto: [p.left - b.left, p.top - b.top, p.width, p.height], txt: [0, 0, 0, 0] };
    const teto = innerWidth < 900 ? 1.15e6 : 2.3e6;
    const e = Math.min(devicePixelRatio || 1, 2, Math.sqrt(teto / (w * h))) * escala;
    const W = Math.round(w * e), H = Math.round(h * e);
    if (tela.width !== W || tela.height !== H) { tela.width = W; tela.height = H; }
    medida.e = W / w;
    espelhar(cenaAtual);
  }

  function desenhar(t) {
    if (!medida) return;
    const m = medida, lado = cenaAtual.dataset.placa === 'p';
    gl.viewport(0, 0, tela.width, tela.height);
    gl.uniform2f(U.uTela, m.w, tela.height / m.e); gl.uniform1f(U.uEsc, m.e);
    gl.uniform4fv(U.uFoto, m.foto); gl.uniform4fv(U.uTxtR, m.txt); gl.uniform4fv(U.uToque, toques);
    gl.uniform1f(U.uAsp, m.foto[2] / m.foto[3]);
    // centro da perspectiva e do jet, em cada recorte da foto
    gl.uniform1f(U.uCx, lado ? 781 / 1300 : 1581 / 2100); gl.uniform1f(U.uJx, lado ? 913 / 1300 : 1713 / 2100);
    gl.uniform1f(U.uSolX, lado ? .30 : .36);
    gl.uniform1f(U.uT, t); gl.uniform1f(U.uTarde, agora.tarde); gl.uniform2f(U.uMira, agora.mx, agora.my);
    const linha = cenaAtual._linha ? cenaAtual._linha() : 1e5;
    gl.uniform1f(U.uLinha, linha);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function rodar(ms) {
    if (!vivo) return;
    quadro = requestAnimationFrame(rodar);
    const t = (ms - inicio) / 1000, passo = Math.min(ms - ultimo, 100); ultimo = ms;
    if (sozinho) { alvo.mx = Math.sin(t * .34) * .6; alvo.my = Math.cos(t * .27) * .45; } // sem mouse, a câmera passeia devagar
    const k = 1 - Math.exp(-passo / 260), k2 = 1 - Math.exp(-passo / 420);
    agora.mx += (alvo.mx - agora.mx) * k; agora.my += (alvo.my - agora.my) * k; agora.tarde += (alvo.tarde - agora.tarde) * k2;
    desenhar(t);
    // se o aparelho sofrer, baixa a resolução em vez de travar
    soma += passo; medidos++;
    if (medidos === 40) {
      const media = soma / medidos; medidos = soma = 0;
      if (media > 26 && escala > .45) { lentos++; if (lentos > 1) { escala *= .8; lentos = 0; medir(); } } else lentos = 0;
    }
  }

  function ligar() {
    if (vivo || !pronto || !cenaAtual || pausado) return;
    if (parado) { agora.tarde = alvo.tarde; desenhar(4); return; }
    vivo = true; ultimo = performance.now(); medidos = soma = 0; quadro = requestAnimationFrame(rodar);
  }
  function desligar() { vivo = false; cancelAnimationFrame(quadro); }

  function montar(cena) {
    if (cenaAtual === cena || !pronto) { ligar(); return; }
    cenaAtual = cena;
    cena.append(tela);
    alvo.tarde = Number(cena.dataset.tarde || 0); agora.tarde = alvo.tarde;
    medir(); desenhar(parado ? 4 : (performance.now() - inicio) / 1000);
    document.querySelectorAll('.cena.viva').forEach((c) => c !== cena && c.classList.remove('viva'));
    cena.classList.add('viva');
    ligar();
  }

  async function iniciar(cenas) {
    tela = document.createElement('canvas');
    tela.className = 'agua'; tela.setAttribute('aria-hidden', 'true');
    const op = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' };
    gl = tela.getContext('webgl2', op) || tela.getContext('webgl', op);
    if (!gl) return false;
    try {
      const pequena = matchMedia('(orientation: portrait), (max-width: 699px)').matches ? 'p' : 'g';
      cenas.forEach((c) => (c.dataset.placa = pequena));
      const [foto, mapa] = await Promise.all([carregar(`img/mar-${pequena}.webp`), carregar(`img/mapa-${pequena}.webp`), document.fonts?.load('italic 900 40px Letreiro').catch(() => {})]);
      prog = gl.createProgram();
      gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERTICE)); gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, PIXEL));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'programa');
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      for (const n of ['uImg', 'uMapa', 'uOnda', 'uTxt', 'uTela', 'uMira', 'uFoto', 'uTxtR', 'uToque', 'uEsc', 'uCx', 'uJx', 'uAsp', 'uT', 'uTarde', 'uLinha', 'uSolX']) U[n] = gl.getUniformLocation(prog, n);
      gl.activeTexture(gl.TEXTURE0); tex.img = textura(foto, { mip: true, multiplica: true });
      gl.activeTexture(gl.TEXTURE1); tex.mapa = textura(mapa);
      gl.activeTexture(gl.TEXTURE2); tex.onda = textura(relevo(), { repete: true, mip: true, lado: 256 });
      gl.uniform1i(U.uImg, 0); gl.uniform1i(U.uMapa, 1); gl.uniform1i(U.uOnda, 2); gl.uniform1i(U.uTxt, 3);
    } catch (e) {
      console.warn('Mar parado:', e.message || e);
      return false;
    }
    inicio = performance.now(); pronto = true;
    tela.addEventListener('webglcontextlost', (e) => { e.preventDefault(); desligar(); pronto = false; document.querySelectorAll('.cena.viva').forEach((c) => c.classList.remove('viva')); dispatchEvent(new Event('mar-parou')); });
    addEventListener('resize', () => { medir(); if (parado) desenhar(4); });
    document.addEventListener('visibilitychange', () => (document.hidden ? desligar() : ligar()));
    return true;
  }

  return {
    iniciar, montar, medir, ligar, desligar,
    pausar(sim) { pausado = sim; sim ? desligar() : ligar(); },
    tarde(v) { alvo.tarde = v; if (cenaAtual) cenaAtual.dataset.tarde = v; if (parado && pronto) { agora.tarde = v; desenhar(4); } },
    mira(x, y) { sozinho = false; alvo.mx = x; alvo.my = y; },
    tocar(x, y, forca = 1) {
      if (!vivo) return;
      const i = proximoToque++ % 4 * 4;
      toques[i] = x; toques[i + 1] = y; toques[i + 2] = (performance.now() - inicio) / 1000; toques[i + 3] = forca;
    },
    quadro(t) { if (pronto) { agora.tarde = alvo.tarde; agora.mx = alvo.mx; agora.my = alvo.my; desenhar(t); } },
    get pronto() { return pronto; },
  };
})();
