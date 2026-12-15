// O boneco vivo (14/12): o modo 'vivo' da página do app, pro topo do /perfil. Só o palco, o boneco parado (a pose
// que respira), sem nenhum controle, no fundo do tema do app. Um toque avisa o app ('toque'), que abre o editor.
// 'pausa' e 'segue' param e voltam a desenhar (a tela saiu de vista).
import { confere } from './catalogo';
import { paraCfg } from './converte';
import { criaPalco, type EstadoPalco } from './palco';
import { envia, ouve } from './ponte';
import type { BonecoAbre } from './protocolo';
import { t } from './textos';

/** um toque é um dedo que quase não andou e não demorou */
const ANDOU = 10;
const DEMOROU = 600;

export function vivo(abre: BonecoAbre) {
  // o editor não existe neste modo
  document.getElementById('app')?.remove();
  document.getElementById('folha')?.remove();
  document.body.classList.add('vivo');
  // sem boneco salvo, ou um que esta página não abre (salvo por uma versão mais nova do app, depois de um OTA
  // voltar atrás, ou estranho): o que sobraria é o boneco seguro, OUTRA pessoa no lugar dela. O app volta pro
  // Emblema. ('ajustado' desenha: é o boneco dela, com o que não existe aqui no básico.)
  const conferido = confere(abre.look);
  if (conferido.estado !== 'ok' && conferido.estado !== 'ajustado') {
    envia({ t: 'sem3d', motivo: 'erro' });
    return;
  }
  const caixa = document.createElement('div');
  caixa.id = 'vivo';
  caixa.tabIndex = 0;
  caixa.setAttribute('role', 'button');
  caixa.setAttribute('aria-label', t('vivo'));
  document.body.append(caixa);

  let avisou = false;
  const mudou = (e: EstadoPalco) => {
    if (e === 'pronto' && !avisou) {
      avisou = true;
      envia({ t: 'pronto', protocolo: 1 });
    }
    if (e === 'falhou' || e === 'perdido') envia({ t: 'sem3d', motivo: palco.motivo() });
  };
  const palco = criaPalco(caixa, mudou, { gira: false });
  palco.modo('corpo');
  palco.liga(true);
  void palco.abre(paraCfg(conferido.boneco));

  let dedo: { id: number; x: number; y: number; quando: number } | null = null;
  caixa.addEventListener('pointerdown', (e) => {
    if (e.button === 0) dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, quando: e.timeStamp };
  });
  caixa.addEventListener('pointerup', (e) => {
    const d = dedo;
    dedo = null;
    if (!d || d.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < ANDOU && e.timeStamp - d.quando < DEMOROU) envia({ t: 'toque' });
  });
  caixa.addEventListener('pointercancel', () => (dedo = null));
  caixa.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    envia({ t: 'toque' });
  });
  ouve((m) => {
    if (m.t === 'pausa') palco.liga(false);
    else if (m.t === 'segue') palco.liga(true);
  });
}
