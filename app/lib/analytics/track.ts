import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { BINARY_VERSION } from '@/lib/api/appConfig';
import { supabase } from '@/lib/supabase';

/**
 * Analytics mínimo (doc "Onboarding simples — proposta", Fase 1).
 *
 * Um evento é um nome e props pequenos (número do passo, nome da aba, modo
 * do destravamento) gravados em `public.app_event`. Sem texto livre, sem
 * conteúdo pessoal, sem SDK de terceiro. O cliente só insere — a tabela não
 * tem política de leitura — e `user_id`/`created_at` são carimbados pelo
 * servidor (trigger `app_event_stamp`).
 *
 * O que já vive em outras tabelas NÃO vira evento: a primeira prática feita
 * sai de `task_completion`, a Avaliação concluída sai de `psych_session`, a
 * retenção D1/D7 sai de `auth.users.last_sign_in_at`. Aqui entram só os
 * fatos que existem apenas no cliente.
 *
 * Nunca lança: analytics não pode derrubar fluxo nenhum do app.
 *
 * Todo evento leva também `app_version` (a versão do binário da loja; null
 * no Expo Go, no Perceva Dev e na web) e `os` (android | ios | web): é o que
 * diz quem ainda está numa versão antiga antes de exigir uma versão mínima
 * (app_config.min_version) ou o aceite novo da IA. Os dois vêm por último,
 * então uma prop do chamador nunca os substitui.
 */
export type AppEventName =
  /** Intro: a página que ficou visível (0..6). */
  | 'intro_page'
  /** Intro: tocou em "Pular introdução" (page = onde estava). */
  | 'intro_skip_pressed'
  /** Intro: saiu pela última página (choice = tour | assessment | skip). */
  | 'intro_done'
  /** Pacote inicial: adotou (picked = marcadas, adopted = que entraram). */
  | 'pack_done'
  /** Pacote inicial: pulou. */
  | 'pack_skipped'
  /** Tour: um módulo terminou (module, outcome = completed | skipped, step). */
  | 'tour_module'
  /** Tour: "Sair do tour" (module, step de onde saiu). */
  | 'tour_exited'
  /** Primeira vez que esta conta abriu uma aba neste aparelho (tab). */
  | 'tab_first_open'
  /** Menu v2: um atalho fora da barra foi tocado (dest, from = pill | gear | hub | hub_spotlight). */
  | 'nav_open'
  /** Paywall aberto (source = de onde veio). */
  | 'premium_opened'
  /** Tranca progressiva destravou (tab, by = progress | manual | grandfather). */
  | 'tab_unlocked'
  /** Porta animada fechada (tab, ms = tempo até tocar em "Entendi, abrir"). */
  | 'door_seen'
  /** Vídeo de uma tela aberto pra rever (tab, source = guide | settings). */
  | 'door_video_opened'
  /** Vídeo de abertura da intro (how = end | skip | fail, at = % assistido). */
  | 'intro_video'
  /*
   * Campanha de parceiro (Programa Paker Health). Props de todos:
   * `campaign` = id da campanha, `source` opcional = de onde veio
   * (banner | material | campaign | deeplink | app).
   */
  /** Cartão da campanha apareceu na Home (uma vez por conta/aparelho). */
  | 'campaign_card_seen'
  /** Tela da campanha aberta. */
  | 'campaign_opened'
  /** Entrou no programa (`join_partner_campaign`). */
  | 'campaign_joined'
  /** Adotou a prática da campanha. */
  | 'campaign_practice_adopted'
  /** Pegou o cupom (`claim_partner_coupon`). */
  | 'campaign_coupon_claimed'
  /** The unlock was written down (secure_partner_unlock), tier still open. */
  | 'campaign_unlock_secured'
  /** A free member tapped the Premium coupon tier (the invite showed). */
  | 'campaign_premium_tier_blocked'
  /** The last offer before the basic claim sent the person to the paywall. */
  | 'campaign_upsell_accepted'
  /** A store code typed on the paywall was accepted (`code`, `plan`). */
  | 'premium_code_applied'
  /** A store code typed on the paywall was refused (`reason`: unknown | unavailable | already_subscribed). */
  | 'premium_code_rejected'
  /** A purchase went through WITH a store code (`code`, `plan`) — the count the partner asks for. */
  | 'premium_code_purchased'
  /*
   * Carta pra 2027 (lib/letter.ts). Props of all: `year`. Never a wish's
   * text, nor its area: only counts and where the person came from.
   */
  /** The invitation card showed on Práticas (once per account/device). */
  | 'letter_card_seen'
  /** /carta opened (`source` = home | hub | hub_spotlight | direct). */
  | 'letter_opened'
  /** A letter was kept (`wishes`, `steps` = how many got a first step, `rewrite`). */
  | 'letter_sealed'
  /** The invitation to the witness left the share sheet (`step` = it named a first step). */
  | 'letter_shared'
  /** The card screen opened. */
  | 'letter_card_opened'
  /** The card went out as an image: the share sheet opened with it (1.5.0 binary on). */
  | 'letter_card_image_shared'
  /** The person deleted the letter. */
  | 'letter_deleted'
  /**
   * Conectividades: a source switched on or off. Props: `source` (health |
   * screen_time) ONLY, plus the envelope — never a value read from the source.
   */
  | 'connect_on'
  | 'connect_off'
  /**
   * Lembrete por prática. Counts only: never the practice's title or id.
   * `task_reminder_set`: a practice was saved with its reminder switched
   * (`on` = true | false). `task_reminder_open`: a reminder was tapped.
   */
  | 'task_reminder_set'
  | 'task_reminder_open'
  /**
   * Prática medida. Counts only: never the amount, the unit or the practice.
   * `measure_log`: an amount was logged. `measure_auto_complete`: a log
   * reached the day's target and the server completed the practice.
   */
  | 'measure_log'
  | 'measure_auto_complete'
  /**
   * Comer bem (lib/meals, Perceva Dev). Counts only: never a meal, a rating,
   * a dish, a macro or the practice. `meal_setup`: a practice was saved as
   * Refeições (`meals`, `reminders` = how many ring, `numbers`).
   * `meal_reminder_open`: a meal reminder was tapped (`how` = tap | button).
   * `meal_day_done`: every meal of a day was noted and the practice completed
   * (`via` = note | fill | close; close = a "Concluir o dia" button on a day
   * already noted).
   */
  | 'meal_setup'
  | 'meal_reminder_open'
  | 'meal_day_done'
  /*
   * Boneco (the 3D avatar, components/boneco). Only counts, origins and
   * reasons: never the look, never a piece name, nothing from the inclusion
   * items, no free text.
   */
  /** The editor opened (`source` = perfil_cta | perfil_pill | perfil_live | direct). */
  | 'avatar_editor_opened'
  /** A Salvar was kept (`premium_pieces` = how many Premium pieces worn, `first`). */
  | 'avatar_saved'
  /** A Premium piece was tapped without the subscription (the paywall opens). */
  | 'avatar_piece_locked_tapped'
  /** The 3D page could not run here (`reason`), once per account and reason. */
  | 'avatar_live_unavailable'
  /*
   * Presença (the Chama, folgas, caixa do dia, Dedicação). Only counts and
   * kinds: never what was logged.
   */
  /** The Chama screen opened (`flame` = the current count). */
  | 'presence_screen_opened'
  /** The daily box was opened (`prize` = coins | folga | item, `amount`). */
  | 'presence_box_opened'
  /** A folga was bought with presence. */
  | 'presence_folga_bought'
  /** A Dedicação started (`stake`). */
  | 'presence_dedication_started'
  /** A Chama milestone was celebrated (`milestone`), and shared as an image. */
  | 'presence_milestone_shown'
  | 'presence_milestone_shared';

export type AppEventProps = Record<string, string | number | boolean | null>;

/** Fixed for the life of the JS session: which binary and which system. */
const ENVELOPE = {
  app_version: BINARY_VERSION,
  os: Platform.OS,
} as const;

export function track(name: AppEventName, props: AppEventProps = {}): void {
  try {
    void supabase
      .from('app_event')
      .insert({ name, props: { ...props, ...ENVELOPE } })
      .then(
        ({ error }) => {
          if (error && __DEV__) console.warn(`[analytics] ${name}:`, error.message);
        },
        () => {},
      );
  } catch {
    // never let analytics throw into UI code
  }
}

const ONCE_KEY = 'rpgtasks.analytics.v1.once';

/**
 * Emite `name` uma única vez por conta neste aparelho, identificado por
 * `key`. Reinstalar ou trocar de aparelho conta de novo — o funil mede
 * primeiras aberturas, não vale a pena um round-trip pra deduplicar no
 * servidor.
 */
export async function trackOnce(
  key: string,
  name: AppEventName,
  props: AppEventProps = {},
): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user.id;
    if (!uid) return;
    const storageKey = `${ONCE_KEY}.${uid}`;
    const raw = await AsyncStorage.getItem(storageKey);
    const seen: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (seen.includes(key)) return;
    seen.push(key);
    await AsyncStorage.setItem(storageKey, JSON.stringify(seen));
    track(name, props);
  } catch {
    // best effort
  }
}
