// O visor da demo: painel de escolhas + palco WebGL com giro por arraste, zoom e animação.
// Lê só o contrato (contrato.ts); cada frente entra como uma Variante.
import * as THREE from 'three';
import { ACOES, EXPRESSOES, type BonecoDemo, type Escolha, type Variante } from './contrato';
import { enquadra, sombra, type Vista } from './enquadra';

type Estado = {
  v: Variante;
  personagem: string;
  ajustes: Record<string, string>;
  acao: string;
  expr: string;
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function iniciaVisor(variantes: Variante[]) {
  const tela = $<HTMLCanvasElement>('tela');
  const palco = $<HTMLElement>('palco');
  const aviso = $<HTMLElement>('carregando');
  const erro = $<HTMLElement>('erro');

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, alpha: true });
  } catch {
    erro.hidden = false;
    erro.textContent = 'Este navegador não abriu o WebGL, que a demo precisa pra desenhar em 3D.';
    return;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 80);
  const vista: Vista = { modo: 'corpo', yaw: 0.35, pitch: 0.1, zoom: 1 };
  let boneco: BonecoDemo | null = null;
  let tocando = true;
  let girando = false;
  let tAnim = 0;
  let ultimo = performance.now();

  const porId = (id: string) => variantes.find((x) => x.id === id) ?? variantes[0];
  const padroes = (v: Variante) => Object.fromEntries((v.ajustes ?? []).map((a) => [a.id, a.padrao]));
  const st: Estado = { v: variantes[0], personagem: variantes[0].personagens[0]?.id ?? '', ajustes: padroes(variantes[0]), acao: 'parado', expr: 'ok' };

  // ---------------------------------------------------------------- painel
  const grupos = [...new Set(variantes.map((v) => v.grupo))];
  function chips(alvo: HTMLElement, itens: Escolha[], atual: string, rotulo: string, ao: (id: string) => void) {
    alvo.innerHTML = `<p class="rot">${esc(rotulo)}</p><div class="chips" role="group" aria-label="${esc(rotulo)}">${itens
      .map((i) => `<button type="button" class="chip" data-id="${esc(i.id)}" aria-pressed="${i.id === atual}">${esc(i.nome)}</button>`)
      .join('')}</div>`;
    alvo.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => ao(b.dataset.id!)));
  }
  function desenhaPainel() {
    const fr = $<HTMLElement>('frentes');
    fr.innerHTML = grupos
      .map(
        (g) =>
          `<div class="grupo"><p class="rot">${esc(g)}</p><div class="chips">${variantes
            .filter((v) => v.grupo === g)
            .map((v) => `<button type="button" class="chip frente" data-id="${esc(v.id)}" aria-pressed="${v.id === st.v.id}">${esc(v.titulo)}</button>`)
            .join('')}</div></div>`,
      )
      .join('');
    fr.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        const v = porId(b.dataset.id!);
        if (v.id === st.v.id) return;
        const mesmo = v.personagens.find((p) => p.id === st.personagem);
        st.v = v;
        st.personagem = mesmo ? mesmo.id : v.personagens[0]?.id ?? '';
        st.ajustes = padroes(v);
        if (!(v.acoes ?? ACOES).some((a) => a.id === st.acao)) st.acao = (v.acoes ?? ACOES)[0].id;
        desenhaPainel();
        remonta();
      }),
    );
    $<HTMLElement>('resumo').innerHTML = `<b>${esc(st.v.titulo)}</b><span>${esc(st.v.resumo)}</span>`;
    chips($('personagens'), st.v.personagens, st.personagem, 'Personagem', (id) => {
      st.personagem = id;
      desenhaPainel();
      remonta();
    });
    const aj = $<HTMLElement>('ajustes');
    aj.innerHTML = '';
    for (const a of st.v.ajustes ?? []) {
      const d = document.createElement('div');
      aj.appendChild(d);
      chips(d, a.opcoes, st.ajustes[a.id] ?? a.padrao, a.nome, (id) => {
        st.ajustes[a.id] = id;
        desenhaPainel();
        remonta();
      });
    }
    chips($('acoes'), st.v.acoes ?? ACOES, st.acao, 'Ação', (id) => {
      st.acao = id;
      tAnim = 0;
      desenhaPainel();
    });
    const ex = st.v.expressoes ?? EXPRESSOES;
    const exEl = $<HTMLElement>('expressoes');
    exEl.hidden = ex.length === 0;
    if (ex.length)
      chips(exEl, ex, st.expr, 'Expressão', (id) => {
        st.expr = id;
        boneco?.expressao?.(id);
        desenhaPainel();
      });
    // estado no endereço (#frente) pra voltar no mesmo lugar
    try {
      if (location.hash.slice(1) !== st.v.id) history.replaceState(null, '', '#' + st.v.id);
    } catch {
      /* sem histórico (prévia) */
    }
  }

  // ---------------------------------------------------------------- montar
  let pedido = 0;
  function remonta() {
    const meu = ++pedido;
    aviso.hidden = false;
    erro.hidden = true;
    // deixa o "Montando" pintar antes do trabalho pesado
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (meu !== pedido) return;
        try {
          const novo = st.v.monta(st.personagem, { ...st.ajustes });
          novo.cena.add(sombra());
          novo.expressao?.(st.expr);
          if (boneco) boneco.dispose();
          boneco = novo;
        } catch (e) {
          console.error(e);
          erro.hidden = false;
          erro.textContent = `Não deu pra montar ${st.v.titulo} › ${st.personagem}: ${(e as Error).message}`;
        }
        aviso.hidden = true;
      }, 16),
    );
  }

  // ---------------------------------------------------------------- palco: giro e zoom
  const toques = new Map<number, { x: number; y: number }>();
  let distPinca = 0;
  tela.addEventListener('pointerdown', (e) => {
    tela.setPointerCapture(e.pointerId);
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    girando = false;
    $<HTMLButtonElement>('b-girar').setAttribute('aria-pressed', 'false');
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
      vista.pitch = Math.max(-0.25, Math.min(0.9, vista.pitch + ((e.clientY - p.y) / tela.clientHeight) * 1.6));
    }
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.size === 2) {
      const [a, b] = [...toques.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (distPinca > 0) vista.zoom = Math.max(0.6, Math.min(3.5, vista.zoom * (d / distPinca)));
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
      vista.zoom = Math.max(0.6, Math.min(3.5, vista.zoom * Math.exp(-e.deltaY * 0.0015)));
    },
    { passive: false },
  );
  tela.addEventListener('dblclick', () => recentra());
  tela.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') vista.yaw += 0.2;
    else if (e.key === 'ArrowRight') vista.yaw -= 0.2;
    else if (e.key === 'ArrowUp') vista.pitch = Math.min(0.9, vista.pitch + 0.1);
    else if (e.key === 'ArrowDown') vista.pitch = Math.max(-0.25, vista.pitch - 0.1);
    else if (e.key === '+' || e.key === '=') vista.zoom = Math.min(3.5, vista.zoom * 1.15);
    else if (e.key === '-') vista.zoom = Math.max(0.6, vista.zoom / 1.15);
    else return;
    e.preventDefault();
  });
  function recentra() {
    vista.yaw = 0.35;
    vista.pitch = 0.1;
    vista.zoom = 1;
  }
  const modo = (m: Vista['modo']) => {
    vista.modo = m;
    vista.zoom = 1;
    $('b-corpo').setAttribute('aria-pressed', String(m === 'corpo'));
    $('b-rosto').setAttribute('aria-pressed', String(m === 'rosto'));
  };
  $('b-corpo').addEventListener('click', () => modo('corpo'));
  $('b-rosto').addEventListener('click', () => modo('rosto'));
  $('b-girar').addEventListener('click', (e) => {
    girando = !girando;
    (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(girando));
  });
  $('b-pausa').addEventListener('click', (e) => {
    tocando = !tocando;
    (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(!tocando));
    (e.currentTarget as HTMLElement).textContent = tocando ? 'Pausar' : 'Continuar';
  });
  $('b-centro').addEventListener('click', recentra);

  // ---------------------------------------------------------------- laço
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduz) girando = false;
  function quadro(agora: number) {
    const dt = Math.min(0.1, (agora - ultimo) / 1000);
    ultimo = agora;
    if (tocando) tAnim += dt;
    if (girando) vista.yaw += dt * 0.5;
    const w = palco.clientWidth,
      h = palco.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (tela.width !== Math.round(w * dpr) || tela.height !== Math.round(h * dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
    }
    if (boneco && w > 0 && h > 0) {
      try {
        boneco.anima(st.acao, tAnim + 0.6);
        enquadra(cam, boneco, vista, w / h);
        boneco.prepara(tela.height);
        renderer.render(boneco.cena, cam);
      } catch (e) {
        console.error(e);
        erro.hidden = false;
        erro.textContent = `Erro ao animar: ${(e as Error).message}`;
        boneco = null;
      }
    }
    requestAnimationFrame(quadro);
  }

  // começa pela frente do endereço, se houver
  const h0 = (() => {
    try {
      return location.hash.slice(1);
    } catch {
      return '';
    }
  })();
  if (h0 && variantes.some((v) => v.id === h0)) {
    st.v = porId(h0);
    st.personagem = st.v.personagens[0]?.id ?? '';
    st.ajustes = padroes(st.v);
  }
  desenhaPainel();
  remonta();
  requestAnimationFrame(quadro);
}
