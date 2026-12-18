import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';

import {
  avatarKeys,
  useAvatarAccess,
  useAvatarLook,
  useSaveAvatar,
  type AvatarGravador,
  type AvatarSaveResult,
  type AvatarServerLook,
} from '@/lib/api/avatar';
import { useCharacter } from '@/lib/api/character';
import { useAuthUserId } from '@/lib/auth';

import { bonecoLiberado } from './flags';
import { PROTOCOLO, type BonecoGuardado, type BonecoLook, type DaPagina } from './protocolo';
import {
  comAparelho,
  decide,
  maisRecente,
  mesmoNaConta,
  paraConta,
  type EstadoSync,
} from './sincroniza';

/**
 * O boneco salvo, por conta, neste aparelho (AsyncStorage, chave `rpgtasks.boneco.v1.<uid>`), e — quando
 * a conta guarda boneco (`avatar_access`, lib/api/avatar.ts) — também na conta.
 *
 * O aparelho guarda exatamente o que a página entregou no último Salvar (BonecoGuardado): o look (o app
 * não abre o objeto, fora as escolhas de inclusão abaixo), os ids das peças Premium vestidas, a FOTO do
 * rosto (um PNG pequeno em data URI) e a hora. A foto nunca sai do aparelho, e as escolhas de inclusão
 * (braços e pernas, lib/boneco/sincroniza.ts SO_NO_APARELHO) também não: a conta recebe o valor neutro no
 * lugar delas, e o aparelho reaplica as dele sobre o look que vem da conta. Junto do registro vai `sync`, em
 * que pé ele está com a conta (as regras em lib/boneco/sincroniza.ts).
 *
 * Com a conta ligada:
 *  - Salvar grava aqui e na conta. Sem internet, fica 'pendente' e vai na próxima conferência: a próxima
 *    leitura da conta (abrir o app, voltar pra ele, ou a leitura velha de 5 min ser refeita ao montar uma
 *    tela) que vier depois de RETRY_MS da última tentativa. Não há relógio rodando.
 *    'avatar_off' = fica só aqui, sem aviso. 'avatar_invalid' = fica aqui, 'recusado', e não insiste.
 *  - 'premium_required' = o look fica 'recusado' e sem `base`, e a conta é lida de novo: o aparelho volta
 *    pro look que a conta aceitou (é com ele que o editor abre, então as peças "já vestidas" da página
 *    batem com as da conta). O look recusado fica guardado na memória: se a assinatura chegar nesta sessão
 *    (comprou no paywall que o Salvar abriu), ele volta e sobe na hora (retomaPremium). Quem salvou no
 *    editor recebe a resposta (o editor abre o /premium).
 *  - 'item_required' (v4) = uma peça ganha fora do inventário da conta (o dia da caixa que a deu foi
 *    desfeito): como o premium_required, o look fica 'recusado' e sem `base` e o aparelho volta pro look da
 *    conta, mas nada espera na memória (não há assinatura que destrave). Quem salvou no editor recebe um
 *    aviso (app/boneco.tsx). Se a conta não tem look nenhum, o do aparelho fica 'recusado' até um Salvar
 *    sem a peça; o inventário é relido (lib/api/avatar.ts), então a peça aparece trancada da próxima vez.
 *  - A conta tem um look mais novo (outro aparelho), ou o aparelho não tem nenhum (celular novo,
 *    reinstalou): o aparelho passa a usar o da conta, SEM foto (a página no modo 'vivo' não devolve foto;
 *    o Perfil completo desenha o boneco ao vivo, e o topo e a barra mostram o Emblema até o próximo
 *    Salvar no editor).
 * Com a conta desligada nada disso roda: o aparelho é a única cópia, como antes.
 *
 * "Ainda não carregou" lê como "sem boneco": a aba Perfil mostra o Emblema até o registro desta conta ser
 * conhecido, nunca o de outra.
 */

type Grava = Extract<DaPagina, { t: 'grava' }>;

type Sync = { estado: EstadoSync; base: string | null };

/** o que vai pro disco: o registro e o pé em que ele está com a conta */
type Registro = BonecoGuardado & { sync: Sync };

interface BonecoStoreState {
  /** Whose record is loaded (auth user id); null before the first hydrate. */
  owner: string | null;
  status: 'unknown' | 'ready';
  guardado: BonecoGuardado | null;
  /** o pé do registro com a conta; null sem registro */
  sync: Sync | null;
  /**
   * A leitura da conta (o `dataUpdatedAt` dela) que a última conferência já viu, desta conta. O editor
   * espera ela alcançar a leitura atual antes de abrir a página (useBoneco `esperaContaSempre`).
   */
  conferido: number;
  hydrate: (owner: string) => Promise<void>;
  /** Signed out: forget the record in memory (the disk copy stays). */
  reset: () => void;
  /**
   * Keep a Salvar from the editor. A null photo (the capture failed) keeps the previous one. Returns
   * whether this was the account's first avatar, or null when nothing was kept (no account loaded yet).
   * Com `gravador` (a conta guarda boneco), a gravação na conta sai na hora e `envio` é a resposta dela.
   */
  salva: (
    grava: Grava,
    gravador?: AvatarGravador | null,
  ) => Promise<{ first: boolean; envio: Promise<AvatarSaveResult | null> | null } | null>;
  /**
   * Confere o registro deste aparelho com a linha da conta (`servidor`, null = a conta não tem), lida em
   * `lidaEm`, e aplica a decisão: usar o da conta, anotar que está igual ou gravar o daqui na conta.
   */
  reconcilia: (
    owner: string,
    servidor: AvatarServerLook | null,
    gravador: AvatarGravador,
    lidaEm: number,
  ) => void;
  /**
   * A assinatura chegou: o look que a conta recusou pelo Premium nesta sessão volta pra conferência (que
   * o grava, a menos que a conta tenha um Salvar mais novo), e as tentativas recentes deixam de segurar.
   */
  retomaPremium: (owner: string) => void;
}

const KEY_PREFIX = 'rpgtasks.boneco.v1.';
const storageKey = (owner: string) => `${KEY_PREFIX}${owner}`;

const PHOTO_PREFIX = 'data:image/png;base64,';
/** Same ceiling the protocol applies to a fresh photo (leMensagem). */
const PHOTO_MAX = 600_000;
const PREMIUM_MAX = 64;

/**
 * Uma gravação pendente que falhou só é tentada de novo numa conferência que venha depois disto (a
 * conferência roda a cada leitura nova da conta; não há relógio).
 */
const RETRY_MS = 10 * 60_000;

/** Accepts only the known shape; anything else is "no avatar". */
function sanitize(raw: unknown): BonecoGuardado | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const look = o.look as BonecoLook | undefined;
  if (!look || typeof look !== 'object' || Array.isArray(look) || typeof look.v !== 'number') {
    return null;
  }
  const premium = Array.isArray(o.premium)
    ? o.premium.filter((p): p is string => typeof p === 'string').slice(0, PREMIUM_MAX)
    : [];
  const foto =
    typeof o.foto === 'string' && o.foto.startsWith(PHOTO_PREFIX) && o.foto.length < PHOTO_MAX
      ? o.foto
      : null;
  return {
    protocolo: typeof o.protocolo === 'number' ? o.protocolo : PROTOCOLO,
    look,
    premium,
    foto,
    em: typeof o.em === 'string' ? o.em : new Date(0).toISOString(),
  };
}

/**
 * O pé com a conta, lido do disco. Um registro de antes da conta guardar boneco não tem `sync`: ele
 * nunca foi pra conta, então é 'pendente'.
 */
function leSync(raw: unknown): Sync {
  const s = (raw as { sync?: unknown } | null)?.sync as Record<string, unknown> | undefined;
  const estado =
    s?.estado === 'sincronizado' || s?.estado === 'recusado' || s?.estado === 'pendente'
      ? s.estado
      : 'pendente';
  return { estado, base: typeof s?.base === 'string' ? s.base : null };
}

/**
 * Escritas no disco em fila, cada uma com o retrato do estado na hora em que foi pedida: a última a
 * chegar ao disco é sempre a mais nova, mesmo com a resposta da conta chegando durante um Salvar.
 */
let escrita: Promise<void> = Promise.resolve();
function persiste(owner: string, registro: Registro): Promise<void> {
  const run = escrita.then(() =>
    AsyncStorage.setItem(storageKey(owner), JSON.stringify(registro)).catch(() => {
      // best effort: memory already holds it for this session
    }),
  );
  escrita = run;
  return run;
}

/** One read per account at a time: every surface calls hydrate on mount. */
let inflight: { owner: string; done: Promise<void> } | null = null;

/** Gravações na conta, uma por vez (a ordem de chegada é a ordem do Salvar). */
let fila: Promise<unknown> = Promise.resolve();
/** Quantas gravações de cada conta estão na fila ou no ar: enquanto houver, a resposta delas decide. */
const noAr = new Map<string, number>();
/** A última tentativa de gravar cada look (`conta:em`), pra conferência não insistir a cada leitura. */
const tentativas = new Map<string, number>();
/**
 * O registro que a conta recusou pelo Premium, por conta, só nesta sessão (nunca no disco): volta se a
 * assinatura chegar (retomaPremium). Um Salvar novo o descarta.
 */
const recusadoPremium = new Map<string, BonecoGuardado>();

/** Esquece as tentativas recentes desta conta: a próxima conferência pode gravar na hora. */
function liberaTentativas(owner: string) {
  for (const k of [...tentativas.keys()]) if (k.startsWith(`${owner}:`)) tentativas.delete(k);
}

export const useBonecoStore = create<BonecoStoreState>((set, get) => {
  /** o registro atual, pro disco */
  const registro = (): Registro | null => {
    const { guardado, sync } = get();
    return guardado && sync ? { ...guardado, sync } : null;
  };
  const guardaNoDisco = (owner: string) => {
    const r = registro();
    if (r) void persiste(owner, r);
  };

  /** a resposta da conta sobre o look salvo em `em` */
  const aplica = (owner: string, em: string, r: AvatarSaveResult) => {
    const cur = get();
    if (cur.owner !== owner || !cur.guardado || !cur.sync) return;
    const mesmo = cur.guardado.em === em;
    let sync: Sync;
    if (r.ok) {
      // um Salvar mais novo esperando a vez: a conta tem o anterior, e o novo segue pendente
      sync = mesmo
        ? { estado: 'sincronizado', base: r.updatedAt }
        : { ...cur.sync, base: maisRecente(cur.sync.base, r.updatedAt) };
    } else if (!mesmo) {
      return;
    } else if (r.reason === 'avatar_invalid') {
      if (__DEV__) console.warn('[boneco] a conta recusou o look (avatar_invalid)');
      sync = { ...cur.sync, estado: 'recusado' };
    } else if (r.reason === 'premium_required') {
      // sem `base`, a próxima conferência traz o look que a conta aceitou (se ela tiver um); o recusado
      // espera na memória pela assinatura
      recusadoPremium.set(owner, cur.guardado);
      sync = { estado: 'recusado', base: null };
    } else if (r.reason === 'item_required') {
      if (__DEV__) console.warn('[boneco] a conta recusou uma peça ganha fora do inventário (item_required)');
      sync = { estado: 'recusado', base: null };
    } else {
      // rede ou 'avatar_off': segue pendente
      return;
    }
    set({ sync });
    guardaNoDisco(owner);
  };

  /** Grava na conta o look que está no aparelho agora (sem as escolhas que ficam só aqui). */
  const envia = (owner: string, gravador: AvatarGravador): Promise<AvatarSaveResult | null> => {
    const cur = get();
    if (cur.owner !== owner || !cur.guardado) return Promise.resolve(null);
    const { look, em } = cur.guardado;
    tentativas.set(`${owner}:${em}`, Date.now());
    noAr.set(owner, (noAr.get(owner) ?? 0) + 1);
    const run = fila.then(async (): Promise<AvatarSaveResult | null> => {
      try {
        const r = await gravador(owner, paraConta(look), em).catch(
          (): AvatarSaveResult => ({ ok: false, reason: 'network' }),
        );
        aplica(owner, em, r);
        return r;
      } finally {
        noAr.set(owner, Math.max(0, (noAr.get(owner) ?? 1) - 1));
      }
    });
    fila = run.catch(() => undefined);
    return run;
  };

  return {
    owner: null,
    status: 'unknown',
    guardado: null,
    sync: null,
    conferido: 0,

    hydrate: (owner) => {
      const cur = get();
      if (cur.owner === owner && cur.status === 'ready') return Promise.resolve();
      if (inflight?.owner === owner) return inflight.done;
      // Another account's avatar must never show while this one loads.
      if (cur.owner !== owner) {
        set({ owner, status: 'unknown', guardado: null, sync: null, conferido: 0 });
      }
      const done = (async () => {
        let guardado: BonecoGuardado | null = null;
        let sync: Sync | null = null;
        try {
          // o que ainda está na fila do disco chega antes da leitura (trocou de conta e voltou)
          await escrita;
          const raw = await AsyncStorage.getItem(storageKey(owner));
          if (raw) {
            const parsed: unknown = JSON.parse(raw);
            guardado = sanitize(parsed);
            sync = guardado ? leSync(parsed) : null;
          }
        } catch {
          // unreadable = no avatar; the next Salvar writes a fresh record
        }
        // A newer hydrate (account switch) won the race: drop this result.
        if (get().owner !== owner) return;
        set({ status: 'ready', guardado, sync });
      })();
      inflight = { owner, done };
      void done.finally(() => {
        if (inflight?.done === done) inflight = null;
      });
      return done;
    },

    reset: () => {
      inflight = null;
      set({ owner: null, status: 'unknown', guardado: null, sync: null, conferido: 0 });
    },

    salva: async (grava, gravador) => {
      const { owner, status, guardado: prev, sync: prevSync } = get();
      // Before the stored record loads, a write would land over it blind.
      if (!owner || status !== 'ready') return null;
      const next = sanitize({
        protocolo: PROTOCOLO,
        look: grava.look,
        premium: grava.premium,
        foto: grava.foto ?? prev?.foto ?? null,
        em: grava.em,
      });
      if (!next) return null;
      // um Salvar novo vale mais que o look recusado que esperava a assinatura
      recusadoPremium.delete(owner);
      set({ guardado: next, sync: { estado: 'pendente', base: prevSync?.base ?? null } });
      // a gravação na conta entra na fila agora, antes de qualquer conferência ver o 'pendente'
      const envio = gravador ? envia(owner, gravador) : null;
      const r = registro();
      if (r) await persiste(owner, r);
      return { first: prev == null, envio };
    },

    reconcilia: (owner, servidor, gravador, lidaEm) => {
      const cur = get();
      if (cur.owner !== owner || cur.status !== 'ready') return;
      if (lidaEm > cur.conferido) set({ conferido: lidaEm });
      // uma gravação desta conta no ar: a resposta dela é que diz em que pé ficou
      if ((noAr.get(owner) ?? 0) > 0) return;
      const { guardado, sync } = cur;
      const local = guardado && sync ? { em: guardado.em, ...sync } : null;
      const igual = servidor != null && guardado != null && mesmoNaConta(guardado.look, servidor.look);
      switch (decide(local, servidor, igual)) {
        case 'usaServidor':
          if (!servidor) return;
          set({
            guardado: {
              protocolo: PROTOCOLO,
              // as escolhas de inclusão daqui voltam por cima do neutro que a conta guarda
              look: comAparelho(servidor.look, guardado?.look),
              // o app não abre o look: as peças Premium vestidas só a página sabe, no próximo Salvar
              premium: [],
              // a foto era de outro look (ou não existe neste aparelho): sai até o próximo Salvar
              foto: null,
              em: servidor.savedAt,
            },
            sync: { estado: 'sincronizado', base: servidor.updatedAt },
          });
          guardaNoDisco(owner);
          return;
        case 'confirma':
          if (!servidor || !sync) return;
          set({
            sync: { estado: 'sincronizado', base: maisRecente(sync.base, servidor.updatedAt) },
          });
          guardaNoDisco(owner);
          return;
        case 'envia': {
          if (!guardado) return;
          const ultima = tentativas.get(`${owner}:${guardado.em}`);
          if (ultima != null && Date.now() - ultima < RETRY_MS) return;
          void envia(owner, gravador);
          return;
        }
        case 'nada':
          return;
      }
    },

    retomaPremium: (owner) => {
      liberaTentativas(owner);
      const guardado = recusadoPremium.get(owner);
      recusadoPremium.delete(owner);
      const cur = get();
      if (!guardado || cur.owner !== owner || cur.status !== 'ready') return;
      // sem `base`: se a conta tiver um Salvar mais novo (outro aparelho), ele ganha na conferência
      set({ guardado, sync: { estado: 'pendente', base: null } });
      guardaNoDisco(owner);
    },
  };
});

/**
 * The boneco of whoever is signed in, hydrated on first use. Nothing is read — on the device or on the
 * server — while the boneco is off for this build (bonecoLiberado), so the store app never touches the
 * key nor asks the account. `guardado` is null until this account's record is loaded, and null when
 * there is none.
 *
 * Com a conta ligada, cada leitura da conta confere o registro com ela (reconcilia; várias telas chamam
 * este hook, e a conferência repetida não faz nada). Sem nada no aparelho, `ready` espera a conta
 * responder: num celular novo, "Monte o seu boneco" piscaria antes do boneco salvo chegar. Com
 * `esperaContaSempre` (o editor), espera mesmo com registro no aparelho, até a conferência ver a leitura
 * atual: a página fixa o look na abertura, e o Salvar dela vai direto pra conta. Sem resposta (erro, sem
 * internet, o prazo de 15 s de cada leitura) segue com o aparelho. Uma vez pronto, fica pronto: uma
 * leitura nova da conta nunca desmonta a página aberta.
 */
export function useBoneco(opcoes?: { esperaContaSempre?: boolean }): {
  ready: boolean;
  guardado: BonecoGuardado | null;
} {
  const esperaContaSempre = opcoes?.esperaContaSempre === true;
  const on = bonecoLiberado();
  const uid = useAuthUserId();
  const owner = useBonecoStore((s) => s.owner);
  const status = useBonecoStore((s) => s.status);
  const guardado = useBonecoStore((s) => s.guardado);
  const conferido = useBonecoStore((s) => s.conferido);
  const hydrate = useBonecoStore((s) => s.hydrate);
  const reset = useBonecoStore((s) => s.reset);
  const reconcilia = useBonecoStore((s) => s.reconcilia);
  const retomaPremium = useBonecoStore((s) => s.retomaPremium);
  const qc = useQueryClient();

  useEffect(() => {
    if (!on) return;
    if (uid) void hydrate(uid);
    else reset();
  }, [on, uid, hydrate, reset]);

  const local = on && uid != null && owner === uid && status === 'ready';

  // a conta só é consultada por quem vê o boneco
  const access = useAvatarAccess(on && uid != null);
  const naConta = access.data?.enabled === true;
  const conta = useAvatarLook(on && naConta);
  const { mutateAsync } = useSaveAvatar();
  const gravador = useCallback<AvatarGravador>(
    (dono, look, em) => mutateAsync({ uid: dono, look, em }),
    [mutateAsync],
  );

  const contaLida = conta.status === 'success';
  const daConta = conta.data;
  // muda a cada leitura, mesmo quando a linha veio igual (o cache mantém o mesmo objeto): é o que deixa
  // uma gravação pendente ser tentada de novo com o app aberto
  const lidaEm = conta.dataUpdatedAt;
  useEffect(() => {
    if (!local || !naConta || !uid || !contaLida || lidaEm === 0) return;
    reconcilia(uid, daConta ?? null, gravador, lidaEm);
  }, [local, naConta, uid, contaLida, daConta, lidaEm, reconcilia, gravador]);

  // A assinatura chegou nesta sessão (comprou no paywall): o look recusado pelo Premium volta, e a conta
  // é lida de novo pra conferência gravá-lo já. (null = o perfil ainda não carregou: não é uma mudança.)
  const { data: character } = useCharacter();
  const premium = character ? character.profile.subscription_tier === 'premium' : null;
  const premiumAntes = useRef(premium);
  useEffect(() => {
    const antes = premiumAntes.current;
    premiumAntes.current = premium;
    if (antes !== false || premium !== true || !local || !naConta || !uid) return;
    retomaPremium(uid);
    void qc.invalidateQueries({ queryKey: avatarKeys.look(uid) });
  }, [premium, local, naConta, uid, retomaPremium, qc]);

  const lendoConta =
    access.isLoading ||
    (naConta && (conta.isLoading || (!contaLida && conta.fetchStatus === 'fetching')));
  const esperaConta =
    local &&
    (guardado == null
      ? access.isLoading || (naConta && (conta.isLoading || daConta != null))
      : esperaContaSempre && (lendoConta || (naConta && contaLida && conferido < lidaEm)));

  // uma vez pronto (para esta conta), fica pronto
  const [prontoPara, setProntoPara] = useState<string | null>(null);
  useEffect(() => {
    if (local && !esperaConta && uid) setProntoPara(uid);
  }, [local, esperaConta, uid]);

  const ready = local && (!esperaConta || prontoPara === uid);
  return { ready, guardado: ready ? guardado : null };
}

/** Only the face photo (the Perfil tab cover and its bar icon). */
export function useBonecoFoto(): string | null {
  return useBoneco().guardado?.foto ?? null;
}
