// O palco 3D do editor (01/12): um boneco só, montado UMA vez (montaOrbita) e mudado com `b.troca`.
//  - Vale a última escolha: um pedido novo toma o lugar do que ainda não foi feito; nunca vira fila.
//  - O pedido espera um quadro, pro toque aparecer marcado na tela antes da conta pesada.
//  - Só desenha com a tela do editor aberta, o palco à vista e a página em primeiro plano. Com "reduzir
//    movimento", o boneco fica parado e só desenha quando algo muda.
//  - Se o 3D não abre ou a placa perde a imagem, avisa (`aoMudar`) e `abre` recomeça do zero com a última
//    escolha. É o único caso em que o boneco é montado de novo. `motivo()` diz por quê (o app recebe isso).
//  - No app (14/12) o mesmo palco serve ao boneco "vivo" do perfil: sem girar (`gira: false`), só o corpo.
import * as THREE from 'three';
import { montaOrbita, type BonecoOrbita, type OrbitaCfg } from '../b3d-orbita/orbita';

let TEX: THREE.CanvasTexture | null = null;
/** sombra de contato redonda no chão (y = 0): cópia de b3d-demo/enquadra.ts, pra página não puxar o laboratório */
function sombra(raio = 0.55): THREE.Mesh {
  if (!TEX) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(40,30,90,0.45)');
    r.addColorStop(0.6, 'rgba(40,30,90,0.18)');
    r.addColorStop(1, 'rgba(40,30,90,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    TEX = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(raio * 2, raio * 2), new THREE.MeshBasicMaterial({ map: TEX, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.002;
  m.renderOrder = -1;
  m.name = 'sombra-demo';
  return m;
}

export type Modo = 'rosto' | 'corpo';
export type EstadoPalco = 'fechado' | 'abrindo' | 'pronto' | 'falhou' | 'perdido';
/** por que o 3D parou: o aparelho não tem WebGL2, a placa perdeu a imagem, ou um erro no meio */
export type Motivo = 'webgl' | 'perdido' | 'erro';
/** `n` trocas; a mediana e a mais lenta em ms, do toque até a imagem nova desenhada */
export type Tempos = { n: number; mediana: number; maior: number };
/** `pulo` é '' quando só o rosto foi pedido */
export type Fotos = { rosto: string; pulo: string };

/** o que a câmera enquadra: o meio (altura no mundo) e quanto cabe de altura e de largura */
type Quadro = { y: number; alto: number; larg: number };
const FOV = 24;
const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);
const PITCH = 0.08;
const YAW = 0.35;
/** a pose parada das fotos e do "reduzir movimento" */
const T0 = 0.6;
// Os quadros saíram de medida (01/12), com os 13 cabelos nos 9 corpos: o Black power vai até 0,66 acima do meio da
// cabeça e 0,75 pros lados, e na Bia (a mais alta) chega a 2,67 parado e 3,07 no pulo. teste/quadros.mjs confere
// nas 117 combinações que nada encosta na borda do palco, do círculo nem da foto do pulo.
/** o corpo inteiro, sempre na mesma escala, com folga pro cabelo mais alto no corpo mais alto */
const CORPO: Quadro = { y: 1.33, alto: 2.88, larg: 1.6 };
/**
 * O rosto, de perto (o meio segue a altura da cabeça deste corpo). Só os cabelos altos ou largos afastam a
 * câmera, e só o que precisam. A borda de baixo fica no mesmo lugar em todos: os ombros não pulam na troca.
 */
const ROSTO = { dy: -0.08, alto: 1.16, larg: 1.2 };
const ROSTO_GRANDE: Record<string, typeof ROSTO | undefined> = { coque: { dy: -0.02, alto: 1.28, larg: 1.2 }, cachinhos: { dy: -0.03, alto: 1.26, larg: 1.22 }, cacheado: { dy: 0, alto: 1.32, larg: 1.4 }, black: { dy: 0.05, alto: 1.42, larg: 1.6 } };
/**
 * O que vai na cabeça sobe acima do cabelo: o quadro do rosto (e o da foto) cresce só pra cima, nessa medida. A
 * borda de baixo continua no mesmo lugar. Medido olhando as fotos do teste (teste/app.mjs).
 */
const CHAPEU_SOBE: Record<string, number | undefined> = { bone: 0.06, gorro: 0.16, chapeu: 0.14, faixa: 0.02, fone: 0.06 };
function rostoEm(cabecaY: number, cabelo: string, chapeu: string): Quadro {
  const q = ROSTO_GRANDE[cabelo] ?? ROSTO;
  const s = CHAPEU_SOBE[chapeu] ?? 0;
  return { y: cabecaY + q.dy + s / 2, alto: q.alto + s, larg: q.larg };
}
const cabeloDe = (c: OrbitaCfg) => (c.cabeca.tipo === 'look' ? c.cabeca.look.cabelo : '');
const chapeuDe = (c: OrbitaCfg) => (c.cabeca.tipo === 'look' ? (c.cabeca.look.cabeca ?? '') : '');
/**
 * A foto redonda é mais de perto que o palco, porque aparece pequena. Os cabelos grandes não cabem no círculo
 * nessa distância: neles, ela afasta só o necessário (`dy` sobe o meio do quadro).
 */
const FOTO = { dy: -0.01, alto: 1.16 };
const FOTO_GRANDE: Record<string, typeof FOTO | undefined> = { black: { dy: 0.1, alto: 1.6 }, cacheado: { dy: 0.05, alto: 1.42 }, cachinhos: { dy: 0.02, alto: 1.26 } };
/** com folga também pra sombra no chão */
const PULO: Quadro = { y: 1.53, alto: 3.3, larg: 1.9 };
/** com estes cabelos, os braços levantados somem atrás dele: a foto usa o momento do mesmo pulo em que eles abrem */
const PULO_ABERTO = ['black', 'cacheado'];
const T_ABERTO = 0.99;
const FOTO_ROSTO = 288;
const FOTO_PULO = [600, 760] as const;

const VOLTA = Math.PI * 2;
/** o mesmo ângulo, entre -180° e 180° */
const curto = (rad: number) => rad - VOLTA * Math.round(rad / VOLTA);
/** de onde se vê o rabo de cavalo */
const DE_TRAS = 2.3;

/** espera a tela nova aparecer (escondida, a página não tem quadros: o tempo garante que ninguém fica preso) */
export const doisQuadros = () =>
  new Promise<void>((ok) => {
    const fim = window.setTimeout(ok, 250);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        clearTimeout(fim);
        ok();
      }),
    );
  });

/** com número par de trocas, a mediana é a média das duas do meio */
export function resumoDe(ms: number[]): Tempos {
  const o = [...ms].sort((x, y) => x - y);
  const n = o.length;
  return { n, mediana: n ? Math.round((o[(n - 1) >> 1] + o[n >> 1]) / 2) : 0, maior: n ? Math.round(o[n - 1]) : 0 };
}

export function criaPalco(caixa: HTMLElement, aoMudar: (e: EstadoPalco) => void, opcoes: { gira?: boolean } = {}) {
  let estado: EstadoPalco = 'fechado';
  let motivo: Motivo = 'erro';
  let tela: HTMLCanvasElement | null = null;
  let r: THREE.WebGLRenderer | null = null;
  let b: BonecoOrbita | null = null;
  /** o cabelo que está na tela agora (o pedido que ainda espera não conta): é ele que dá o quadro do rosto */
  let cabelo = '';
  let chapeu = '';
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 80);

  /** a última configuração pedida (a que vale se o 3D precisar recomeçar) */
  let ultima: OrbitaCfg | null = null;
  let pedido: { cfg: OrbitaCfg; quando: number; espera: number; conta: boolean } | null = null;
  const ms: number[] = [];

  let modo: Modo = 'rosto';
  let yaw = YAW;
  let quadro: Quadro | null = null;
  let t = T0;
  let antes = 0;
  let ligado = false;
  let aVista = true;
  let sujo = true;
  /** quadros a mais depois de uma troca: é neles que o motor libera o que saiu de cena */
  let faltam = 0;
  /** o giro que o editor faz sozinho: vai até `para` e, na espiada, espera um pouco e volta */
  let giro: { para: number; volta?: number; espera: number } | null = null;
  let raf = 0;
  const calma = window.matchMedia('(prefers-reduced-motion: reduce)');

  const muda = (e: EstadoPalco) => {
    if (estado === e) return;
    estado = e;
    aoMudar(e);
  };

  // ---------------------------------------------------------------- desenhar

  function poeCamera(q: Quadro, angulo: number, aspecto: number) {
    const dist = Math.max(q.alto / 2 / TAN, q.larg / 2 / (TAN * aspecto));
    const c = Math.cos(PITCH);
    cam.aspect = aspecto;
    cam.position.set(Math.sin(angulo) * c * dist, q.y + Math.sin(PITCH) * dist, Math.cos(angulo) * c * dist);
    cam.lookAt(0, q.y, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  const alvo = (): Quadro => (modo === 'corpo' ? CORPO : rostoEm(b!.cabecaY, cabelo, chapeu));
  const perto = (a: Quadro, z: Quadro) => Math.abs(a.y - z.y) < 0.002 && Math.abs(a.alto - z.alto) < 0.002 && Math.abs(a.larg - z.larg) < 0.002;

  /** leva a câmera um passo até o alvo; devolve se ainda falta */
  function andaCamera(dt: number): boolean {
    const z = alvo();
    if (!quadro || calma.matches || perto(quadro, z)) {
      quadro = { ...z };
      return false;
    }
    const k = 1 - Math.exp(-dt * 9);
    quadro = { y: quadro.y + (z.y - quadro.y) * k, alto: quadro.alto + (z.alto - quadro.alto) * k, larg: quadro.larg + (z.larg - quadro.larg) * k };
    return true;
  }
  /** leva o giro automático um passo adiante; devolve se ainda falta */
  function andaGiro(dt: number): boolean {
    if (!giro) return false;
    const falta = curto(giro.para - yaw);
    if (!calma.matches && Math.abs(falta) > 0.012) {
      yaw += falta * (1 - Math.exp(-dt * 8));
      return true;
    }
    yaw = giro.para;
    giro.espera -= dt;
    if (giro.volta === undefined) giro = null;
    else if (giro.espera <= 0) giro = { para: giro.volta, espera: 0 };
    if (!giro) aoGirar(graus(), false);
    return !!giro;
  }
  /** acerta o tamanho da tela (até 2× de densidade) */
  function acertaTamanho() {
    if (!r || !tela) return;
    const w = caixa.clientWidth || 300,
      h = caixa.clientHeight || 300;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (tela.width !== Math.floor(w * dpr) || tela.height !== Math.floor(h * dpr)) {
      r.setPixelRatio(dpr);
      r.setSize(w, h, false);
    }
  }
  function desenha() {
    if (!r || !b || !tela || !quadro) return;
    acertaTamanho();
    b.anima('parado', t);
    poeCamera(quadro, yaw, tela.width / tela.height);
    b.prepara(tela.height);
    r.render(b.cena, cam);
  }
  /** espera a placa terminar de verdade (ler 1 pixel obriga) */
  function termina() {
    const gl = r!.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }
  function troca() {
    const p = pedido!;
    pedido = null;
    const fez = b!.troca(p.cfg);
    cabelo = cabeloDe(p.cfg);
    chapeu = chapeuDe(p.cfg);
    // a cabeça pode ter mudado de altura (e o cabelo, de tamanho): o quadro é refeito a partir do boneco de agora
    andaCamera(0);
    desenha();
    if (!p.conta || (!fez.corpo && !fez.cabeca)) return;
    termina();
    if (!r!.getContext().isContextLost()) ms.push(performance.now() - p.quando);
  }

  /** faz já a troca que estava esperando, sem contar na medida */
  function entraJa() {
    if (pedido && b) {
      b.troca(pedido.cfg);
      cabelo = cabeloDe(pedido.cfg);
      chapeu = chapeuDe(pedido.cfg);
      faltam = 2;
    }
    pedido = null;
  }

  const podeDesenhar = () => estado === 'pronto' && ligado && aVista && !document.hidden;
  function agenda() {
    if (!raf && podeDesenhar()) raf = requestAnimationFrame(passo);
  }
  function passo(agora: number) {
    raf = 0;
    if (!podeDesenhar()) return;
    const dt = antes ? Math.min(0.1, (agora - antes) / 1000) : 0;
    antes = agora;
    try {
      if (!calma.matches) t += dt;
      else t = T0;
      if (pedido && pedido.espera-- <= 0) {
        troca();
        sujo = false;
        faltam = 2;
      } else {
        const anda = [andaCamera(dt), andaGiro(dt)].some(Boolean);
        if (!calma.matches || sujo || anda || faltam > 0) desenha();
        if (faltam > 0) faltam--;
        sujo = anda;
      }
    } catch (e) {
      console.error(e);
      desmonta();
      motivo = 'erro';
      muda('falhou');
      return;
    }
    if (!calma.matches || sujo || pedido || faltam > 0 || giro) agenda();
  }
  /** pede um quadro (mesmo com o movimento reduzido) */
  function redesenha() {
    sujo = true;
    antes = raf ? antes : 0;
    agenda();
  }

  // ---------------------------------------------------------------- abrir, perder e recomeçar

  const perdeu = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    raf = 0;
    motivo = 'perdido';
    muda('perdido');
  };
  function desmonta() {
    cancelAnimationFrame(raf);
    raf = 0;
    const perdida = r?.getContext().isContextLost() ?? true;
    tela?.removeEventListener('webglcontextlost', perdeu);
    try {
      b?.dispose();
      r?.dispose();
      if (!perdida) r?.forceContextLoss();
    } catch (e) {
      console.warn('o palco não fechou direito', e);
    }
    tela?.remove();
    b = null;
    r = null;
    tela = null;
    quadro = null;
  }
  let abrindo: Promise<boolean> | null = null;
  /** abre o 3D (ou recomeça, se tinha falhado) com a última configuração; devolve se ficou pronto */
  function abre(cfg?: OrbitaCfg): Promise<boolean> {
    if (cfg) ultima = cfg;
    if (abrindo) return abrindo;
    if (estado === 'pronto') {
      if (cfg) mostra(cfg, false);
      return Promise.resolve(true);
    }
    abrindo = monta().finally(() => (abrindo = null));
    return abrindo;
  }
  async function monta(): Promise<boolean> {
    desmonta();
    muda('abrindo');
    // deixa a tela mostrar o "abrindo" antes da conta pesada
    await doisQuadros();
    const naoDeu = (m: Motivo = 'erro') => {
      desmonta();
      motivo = m;
      muda('falhou');
      return false;
    };
    if (!ultima) return naoDeu();
    try {
      tela = document.createElement('canvas');
      tela.setAttribute('aria-hidden', 'true');
      const atributos: WebGLContextAttributes = { alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false };
      // pergunta antes do three, que escreveria um erro no console
      const gl = tela.getContext('webgl2', atributos);
      if (!gl || gl.isContextLost()) return naoDeu('webgl');
      caixa.prepend(tela);
      tela.addEventListener('webglcontextlost', perdeu);
      r = new THREE.WebGLRenderer({ canvas: tela, context: gl, alpha: true, antialias: true });
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.setClearColor(0, 0);
      pedido = null;
      b = montaOrbita(ultima);
      cabelo = cabeloDe(ultima);
      chapeu = chapeuDe(ultima);
      b.cena.add(sombra());
      quadro = { ...alvo() };
      desenha();
      termina();
      if (gl.isContextLost()) return naoDeu('perdido');
    } catch (e) {
      console.warn('o 3D não abriu', e);
      return naoDeu();
    }
    // (o que a pessoa mudou enquanto abria já está em `ultima`, lida na hora de montar)
    muda('pronto');
    redesenha();
    return true;
  }

  /** mostra outra configuração (sempre um objeto novo); `conta` = entra na medida das trocas */
  function mostra(cfg: OrbitaCfg, conta = true) {
    ultima = cfg;
    // outra escolha no meio da espiada: volta já
    if (giro?.volta !== undefined) giro = { para: giro.volta, espera: 0 };
    if (estado !== 'pronto') return;
    // com a página escondida ou o palco fora da tela, a troca só acontece depois: não entra na medida
    pedido = { cfg, quando: performance.now(), espera: pedido ? pedido.espera : 1, conta: conta && podeDesenhar() };
    redesenha();
  }

  // ---------------------------------------------------------------- as fotos paradas (PNG)

  /** `soRosto`: só a foto redonda (a do app), sem a do pulo */
  function fotografa(o: { soRosto?: boolean } = {}): Fotos | null {
    if (estado !== 'pronto' || !r || !b || !tela) return null;
    entraJa();
    const g = FOTO_GRANDE[cabelo] ?? FOTO;
    const sobe = CHAPEU_SOBE[chapeu] ?? 0;
    const f = { dy: g.dy + sobe / 2, alto: g.alto + sobe };
    const tira = (acao: string, quando: number, q: Quadro, angulo: number, w: number, h: number) => {
      r!.setPixelRatio(1);
      r!.setSize(w, h, false);
      b!.anima(acao, quando);
      poeCamera(q, angulo, w / h);
      b!.prepara(h);
      r!.render(b!.cena, cam);
      return tela!.toDataURL('image/png');
    };
    let fotos: Fotos | null = null;
    try {
      b.anima('parado', 0);
      const rosto = tira('parado', T0, { y: b.cabecaY + f.dy, alto: f.alto, larg: f.alto }, YAW - 0.05, FOTO_ROSTO, FOTO_ROSTO);
      // no ar, com o sorriso que já vem na pose
      const pulo = o.soRosto ? '' : tira('pular', PULO_ABERTO.includes(cabelo) ? T_ABERTO : T0, PULO, 0, ...FOTO_PULO);
      if (!r.getContext().isContextLost()) fotos = { rosto, pulo };
    } catch (e) {
      console.warn('a foto não saiu', e);
    }
    acertaTamanho();
    quadro = { ...alvo() };
    redesenha();
    return fotos;
  }

  // ---------------------------------------------------------------- girar

  /** o ângulo em graus, de -180 a 180 (0 = de frente) */
  const graus = () => {
    const g = Math.round((curto(yaw) * 180) / Math.PI);
    return g === -180 ? 180 : g;
  };
  let aoGirar: (graus: number, pelaPessoa: boolean) => void = () => {};
  function gira(rad: number) {
    giro = null;
    yaw = curto(yaw + rad);
    aoGirar(graus(), true);
    redesenha();
  }
  let dedo: { id: number; x: number } | null = null;
  const giraNaMao = opcoes.gira !== false;
  // `touch-action: pan-y` no CSS: o gesto na vertical continua sendo do navegador, só o de lado gira
  caixa.addEventListener('pointerdown', (e) => {
    if (!giraNaMao || dedo || e.button !== 0) return;
    // a mão da pessoa vale mais que o giro automático
    giro = null;
    dedo = { id: e.pointerId, x: e.clientX };
    caixa.setPointerCapture(e.pointerId);
  });
  caixa.addEventListener('pointermove', (e) => {
    if (!dedo || dedo.id !== e.pointerId) return;
    const dx = e.clientX - dedo.x;
    dedo.x = e.clientX;
    if (dx) gira(-dx * 0.011);
  });
  const solta = (e: PointerEvent) => {
    if (dedo?.id === e.pointerId) dedo = null;
  };
  caixa.addEventListener('pointerup', solta);
  caixa.addEventListener('pointercancel', solta);
  caixa.addEventListener('keydown', (e) => {
    if (!giraNaMao) return;
    const passos: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };
    if (passos[e.key]) {
      e.preventDefault();
      gira((passos[e.key] * 15 * Math.PI) / 180);
    } else if (e.key === 'Home') {
      e.preventDefault();
      gira(-yaw);
    }
  });

  // ---------------------------------------------------------------- quando desenhar

  new ResizeObserver(redesenha).observe(caixa);
  /** parou de desenhar com uma troca esperando: o tempo parado não é tempo de troca, então ela sai da medida */
  const parou = () => {
    if (pedido) pedido.conta = false;
  };
  new IntersectionObserver((es) => {
    aVista = es[es.length - 1].isIntersecting;
    if (aVista) redesenha();
    else parou();
  }).observe(caixa);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) redesenha();
    else parou();
  });
  calma.addEventListener('change', redesenha);

  return {
    abre,
    mostra,
    fotografa,
    estado: () => estado,
    /** por que parou (vale com o estado 'falhou' ou 'perdido') */
    motivo: () => motivo,
    /** a tela do editor está aberta? */
    liga(sim: boolean) {
      ligado = sim;
      if (!sim || estado !== 'pronto') return;
      // a tela acabou de aparecer: já nasce com a imagem certa, sem piscar a de antes
      entraJa();
      andaCamera(0);
      desenha();
      redesenha();
    },
    modo(m: Modo) {
      modo = m;
      redesenha();
    },
    /** se o boneco está mais virado que isto, volta pra frente (na hora, com "reduzir movimento") */
    deFrente(ateGraus: number) {
      if (dedo || (!giro && Math.abs(graus()) <= ateGraus)) return;
      giro = { para: YAW, espera: 0 };
      redesenha();
    },
    /** mostra as costas por um instante e volta (com "reduzir movimento", não) */
    espia() {
      if (calma.matches || dedo || estado !== 'pronto' || Math.abs(graus()) > 100) return;
      giro = { para: DE_TRAS, volta: giro?.volta ?? giro?.para ?? yaw, espera: 1.1 };
      redesenha();
    },
    /** volta a câmera pro ângulo e pro quadro de partida */
    arruma() {
      giro = null;
      yaw = YAW;
      quadro = b ? { ...alvo() } : null;
      aoGirar(graus(), false);
      redesenha();
    },
    aoGirar(f: (graus: number, pelaPessoa: boolean) => void) {
      aoGirar = f;
      f(graus(), false);
    },
    tempos: () => resumoDe(ms),
  };
}
export type Palco = ReturnType<typeof criaPalco>;
