// A vitrine de peças da página "Boneco Perceva" (27/11): toque numa peça e ela aparece grande, sozinha,
// girando; "No boneco" mostra a mesma peça vestida, com o entorno. Um palco WebGL próprio (o do topo
// segue sendo o da demo). As peças e a montagem estão em itens.ts; as miniaturas em m/itens.jpg.
import * as THREE from 'three';
import { enquadra, sombra } from '../b3d-demo/enquadra';
import { CAMADA, GRUPOS, ITENS, MINI_COLS, QUEM, T0, enquadraItem, montaItem, type Grupo, type Item, type Montado } from './itens';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const LINHAS = Math.ceil(ITENS.length / MINI_COLS);

/** o recorte da miniatura na folha (background-position em %) */
function recorte(i: number) {
  const c = i % MINI_COLS,
    l = Math.floor(i / MINI_COLS);
  const x = MINI_COLS > 1 ? (c / (MINI_COLS - 1)) * 100 : 0;
  const y = LINHAS > 1 ? (l / (LINHAS - 1)) * 100 : 0;
  return `background-size:${MINI_COLS * 100}% ${LINHAS * 100}%;background-position:${x.toFixed(4)}% ${y.toFixed(4)}%`;
}

export function iniciaVitrine() {
  const tela = $<HTMLCanvasElement>('vit-tela');
  const palco = $<HTMLElement>('vit-palco');
  const abas = $<HTMLElement>('vit-abas');
  const grade = $<HTMLElement>('vit-grade');
  const quemEl = $<HTMLElement>('vit-quem');
  const nomeEl = $<HTMLElement>('vit-nome');
  const portaEl = $<HTMLElement>('vit-porta');
  const aviso = $<HTMLElement>('vit-carrega');
  const erro = $<HTMLElement>('vit-erro');
  const bPeca = $<HTMLButtonElement>('vit-b-peca');
  const bBoneco = $<HTMLButtonElement>('vit-b-boneco');
  const bGirar = $<HTMLButtonElement>('vit-b-girar');
  if (!tela || !palco || !abas || !grade || !quemEl || !nomeEl || !portaEl || !aviso || !erro || !bPeca || !bBoneco || !bGirar) return;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, alpha: true });
  } catch {
    erro.hidden = false;
    erro.textContent = 'Este navegador não abriu o WebGL, que a vitrine precisa pra desenhar em 3D.';
    return;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // o tronco de uma peça só é cortado na cintura no modo peça (itens.ts › peca)
  renderer.localClippingEnabled = true;
  const cam = new THREE.PerspectiveCamera(24, 1, 0.01, 50);

  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const inicial = ITENS.find((i) => i.id === 'relogio') ?? ITENS[0];
  const st = {
    grupo: inicial.grupo as Grupo,
    item: inicial,
    /** a pessoa que a pessoa escolheu (fica de uma peça pra outra); null = a de cada peça */
    quemFixo: null as string | null,
    modo: 'peca' as 'peca' | 'boneco',
    girando: !reduz,
  };
  const vista = { yaw: inicial.yaw ?? 0.5, pitch: inicial.pitch ?? 0.15, zoom: 1 };
  let atual: Montado | null = null;
  let tA = 0;
  let ultimo = performance.now();
  let naTela = true;

  const quem = () => st.quemFixo ?? st.item.quem;
  /** o ângulo de saída: o da peça; no boneco, de frente (3/4), menos a peça das costas (mochila) */
  function vistaDeSaida() {
    const yItem = st.item.yaw ?? 0.5;
    vista.yaw = st.modo === 'boneco' && Math.abs(yItem) < 2 ? 0.4 : yItem;
    vista.pitch = st.modo === 'boneco' ? 0.1 : st.item.pitch ?? 0.15;
    vista.zoom = 1;
  }

  // ---------------------------------------------------------------- painel
  function desenhaAbas() {
    abas!.innerHTML = GRUPOS.map(
      (g) =>
        `<button type="button" role="tab" class="chip vit-aba" data-id="${g.id}" aria-selected="${g.id === st.grupo}" aria-pressed="${g.id === st.grupo}" aria-controls="vit-grade">${esc(g.nome)}</button>`,
    ).join('');
    abas!.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        st.grupo = b.dataset.id as Grupo;
        desenhaAbas();
        desenhaGrade();
      }),
    );
  }
  function desenhaGrade() {
    grade!.innerHTML = ITENS.map((it, i) => ({ it, i }))
      .filter(({ it }) => it.grupo === st.grupo)
      .map(
        ({ it, i }) =>
          `<button type="button" class="vit-item" data-id="${it.id}" aria-pressed="${it.id === st.item.id}" aria-label="${esc(`${it.nome}. ${it.porta.texto}`)}"><span class="th" style="${recorte(i)}"></span><span class="nm">${esc(it.nome)}</span></button>`,
      )
      .join('');
    grade!.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        const it = ITENS.find((x) => x.id === b.dataset.id);
        if (!it || it.id === st.item.id) return;
        escolhe(it);
      }),
    );
  }
  function desenhaQuem() {
    quemEl!.innerHTML = `<p class="rot">Em quem</p><div class="chips" role="group" aria-label="Em quem">${QUEM.map(
      (q) => `<button type="button" class="chip" data-id="${q.id}" aria-pressed="${q.id === quem()}">${esc(q.nome)}</button>`,
    ).join('')}</div>`;
    quemEl!.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.dataset.id === quem()) return;
        st.quemFixo = b.dataset.id!;
        desenhaQuem();
        monta();
      }),
    );
  }
  function desenhaInfo() {
    nomeEl!.textContent = st.item.nome;
    portaEl!.textContent = st.item.porta.texto;
    portaEl!.dataset.tipo = st.item.porta.tipo;
    tela!.setAttribute('aria-label', `${st.item.nome} em 3D. Arraste pra girar; setas giram, + e − aproximam.`);
  }
  function escolhe(it: Item) {
    st.item = it;
    st.grupo = it.grupo;
    vistaDeSaida();
    desenhaAbas();
    desenhaGrade();
    desenhaQuem();
    desenhaInfo();
    monta();
  }
  const modo = (m: 'peca' | 'boneco') => {
    st.modo = m;
    bPeca!.setAttribute('aria-pressed', String(m === 'peca'));
    bBoneco!.setAttribute('aria-pressed', String(m === 'boneco'));
    vistaDeSaida();
    if (atual) poeModo(atual);
  };
  /** a peça é medida e cortada na pose parada em T0: voltar pra ela ao entrar no modo peça */
  function poeModo(m: Montado) {
    if (st.modo === 'peca') {
      m.b.anima('parado', T0);
      m.peca(true);
    } else m.peca(false);
    tA = 0;
  }
  bPeca.addEventListener('click', () => modo('peca'));
  bBoneco.addEventListener('click', () => modo('boneco'));
  bGirar.setAttribute('aria-pressed', String(st.girando));
  bGirar.addEventListener('click', () => {
    st.girando = !st.girando;
    bGirar!.setAttribute('aria-pressed', String(st.girando));
  });

  // ---------------------------------------------------------------- montar
  let pedido = 0;
  function monta() {
    const meu = ++pedido;
    aviso!.hidden = false;
    erro!.hidden = true;
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (meu !== pedido) return;
        try {
          const novo = montaItem(st.item, quem());
          novo.b.cena.add(sombra());
          poeModo(novo);
          if (atual) atual.b.dispose();
          atual = novo;
        } catch (e) {
          console.error(e);
          erro!.hidden = false;
          erro!.textContent = `Não deu pra montar ${st.item.nome} em ${quem()}: ${(e as Error).message}`;
        }
        aviso!.hidden = true;
      }, 16),
    );
  }

  // ---------------------------------------------------------------- giro e zoom
  const toques = new Map<number, { x: number; y: number }>();
  let distPinca = 0;
  const paraDeGirar = () => {
    if (!st.girando) return;
    st.girando = false;
    bGirar.setAttribute('aria-pressed', 'false');
  };
  tela.addEventListener('pointerdown', (e) => {
    tela.setPointerCapture(e.pointerId);
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    paraDeGirar();
    if (toques.size === 2) {
      const [a, b] = [...toques.values()];
      distPinca = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  tela.addEventListener('pointermove', (e) => {
    const p = toques.get(e.pointerId);
    if (!p) return;
    if (toques.size === 1) {
      vista.yaw -= ((e.clientX - p.x) / tela.clientWidth) * Math.PI * 1.6;
      vista.pitch = Math.max(-0.6, Math.min(1.2, vista.pitch + ((e.clientY - p.y) / tela.clientHeight) * 1.6));
    }
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.size === 2) {
      const [a, b] = [...toques.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (distPinca > 0) vista.zoom = Math.max(0.6, Math.min(3, vista.zoom * (d / distPinca)));
      distPinca = d;
    }
  });
  const solta = (e: PointerEvent) => {
    toques.delete(e.pointerId);
    distPinca = 0;
  };
  tela.addEventListener('pointerup', solta);
  tela.addEventListener('pointercancel', solta);
  tela.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      vista.zoom = Math.max(0.6, Math.min(3, vista.zoom * Math.exp(-e.deltaY * 0.0015)));
    },
    { passive: false },
  );
  const recentra = vistaDeSaida;
  tela.addEventListener('dblclick', recentra);
  tela.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') vista.yaw += 0.2;
    else if (e.key === 'ArrowRight') vista.yaw -= 0.2;
    else if (e.key === 'ArrowUp') vista.pitch = Math.min(1.2, vista.pitch + 0.1);
    else if (e.key === 'ArrowDown') vista.pitch = Math.max(-0.6, vista.pitch - 0.1);
    else if (e.key === '+' || e.key === '=') vista.zoom = Math.min(3, vista.zoom * 1.15);
    else if (e.key === '-') vista.zoom = Math.max(0.6, vista.zoom / 1.15);
    else return;
    e.preventDefault();
    paraDeGirar();
  });

  // ---------------------------------------------------------------- laço (só quando a vitrine está na tela)
  try {
    new IntersectionObserver((es) => (naTela = es.some((x) => x.isIntersecting)), { rootMargin: '120px' }).observe(palco);
  } catch {
    naTela = true;
  }
  function quadro(agora: number) {
    const dt = Math.min(0.1, (agora - ultimo) / 1000);
    ultimo = agora;
    const w = palco!.clientWidth,
      h = palco!.clientHeight;
    if (naTela && atual && w > 0 && h > 0) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (tela!.width !== Math.round(w * dpr) || tela!.height !== Math.round(h * dpr)) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
      }
      try {
        if (st.girando) vista.yaw += dt * 0.5;
        const noBoneco = st.modo === 'boneco';
        if (noBoneco) {
          tA += dt;
          atual.b.anima('parado', T0 + tA);
        }
        cam.layers.set(noBoneco ? 0 : CAMADA);
        // no boneco: a pessoa inteira, como na demo do topo (o rosto, se a peça é de cabeça); o zoom aproxima
        if (noBoneco) enquadra(cam, atual.b, { modo: st.item.grupo === 'cabeca' ? 'rosto' : 'corpo', yaw: vista.yaw, pitch: Math.min(0.6, vista.pitch), zoom: vista.zoom }, w / h);
        else enquadraItem(cam, atual.caixa, vista, w / h);
        atual.b.prepara(tela!.height);
        renderer.render(atual.b.cena, cam);
      } catch (e) {
        console.error(e);
        erro!.hidden = false;
        erro!.textContent = `Erro ao desenhar: ${(e as Error).message}`;
        atual = null;
      }
    }
    requestAnimationFrame(quadro);
  }

  desenhaAbas();
  desenhaGrade();
  desenhaQuem();
  desenhaInfo();
  monta();
  requestAnimationFrame(quadro);
}
