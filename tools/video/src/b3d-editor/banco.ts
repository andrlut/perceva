// O banco da página (o `db` do claude.ai): o boneco e o parecer, um documento cada. Aqui ficam os cuidados com
// a rede; o que fazer com o que chega é da tela (main.ts).
//  - Ler: avisa quando o servidor responde de verdade, quando demora (10 s) e quando a leitura acabou em erro.
//  - Gravar: uma gravação por vez em cada documento. Sem internet o `set` pode nem falhar, só ficar esperando;
//    por isso tem prazo, e quem chamou oferece "Tentar de novo".

type Corpo = Record<string, unknown>;
type Foto = { exists: boolean; data(): Corpo | undefined; metadata: { hasPendingWrites: boolean; fromCache: boolean } };
export type DB = { doc(caminho: string): { set(d: Corpo): Promise<void>; onSnapshot(certo: (s: Foto) => void, erro?: (e: { code: string }) => void): () => void } };

export const PRAZO_LER = 10000;
export const PRAZO_GRAVAR = 12000;
/** o claude.ai responde em até 10 s; se nem isso, a página segue como se não tivesse banco */
const PRAZO_ABRIR = 11000;

/** o banco, ou null quando esta visita não tem (aberta fora do claude.ai, sem login…) ou ele não responde */
export async function abreBanco(): Promise<DB | null> {
  const claude = (window as unknown as { claude?: { use?(n: string): Promise<unknown> } }).claude;
  let prazo = 0;
  try {
    const cansou = new Promise<null>((ok) => (prazo = window.setTimeout(() => ok(null), PRAZO_ABRIR)));
    return ((await Promise.race([claude?.use?.('db'), cansou])) as DB | null | undefined) ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(prazo);
  }
}

export type Leitor = {
  /** o documento (ou undefined, se não existe). `certo` = o servidor confirmou (não é só a cópia deste aparelho) */
  chegou(dado: Corpo | undefined, certo: boolean): void;
  /** o servidor ainda não respondeu (a leitura continua viva e pode chegar depois) */
  demorou(): void;
  /** a leitura acabou: não chega mais nada */
  falhou(): void;
};
/** acompanha um documento; o eco das gravações desta página não chega aqui */
export function acompanha(db: DB, caminho: string, l: Leitor) {
  let prazo = window.setTimeout(l.demorou, PRAZO_LER);
  const chega = () => {
    clearTimeout(prazo);
    prazo = 0;
  };
  const acabou = () => {
    chega();
    l.falhou();
  };
  try {
    db.doc(caminho).onSnapshot((s) => {
      if (s.metadata.hasPendingWrites) return;
      const certo = !s.metadata.fromCache;
      if (certo) chega();
      // "não existe" só vale quando é o servidor que diz
      if (!s.exists && !certo) return;
      l.chegou(s.exists ? s.data() : undefined, certo);
    }, acabou);
  } catch {
    acabou();
  }
}

/** grava um documento por vez; a promessa falha se der erro ou passar do prazo */
export function gravador(db: DB, caminho: string, prazo = PRAZO_GRAVAR) {
  let emCurso: Promise<void> | null = null;
  return (dado: Corpo): Promise<void> => {
    const grava = async () => {
      await db.doc(caminho).set(dado);
    };
    // a anterior ainda no prazo termina antes; a que passou do prazo não segura mais ninguém
    const esta: Promise<void> = emCurso ? emCurso.then(grava, grava) : grava();
    const comPrazo = new Promise<void>((ok, falha) => {
      const fim = window.setTimeout(() => falha(new Error('demorou')), prazo);
      esta.then(ok, falha).finally(() => clearTimeout(fim));
    });
    const marca = comPrazo.catch(() => {});
    emCurso = marca;
    void marca.then(() => {
      if (emCurso === marca) emCurso = null;
    });
    return comPrazo;
  };
}
