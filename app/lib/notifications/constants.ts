/**
 * Catalog + config for the Perceva push notification system.
 *
 * Two notifications per day, both conditional:
 *   - Daily Brief — recurring, fires every day at the user's chosen
 *                   hour (default 8:00).
 *   - Checkpoint — one-shot, fires at 12:30 if the user hasn't opened
 *                  the app since midnight.
 *
 * Tone is invitation, never guilt-trip. Celebrations stay in-app.
 */

export const NOTIFICATION_IDS = {
  DAILY_BRIEF: 'perceva-daily-brief',
  CHECKPOINT: 'perceva-checkpoint',
  NIGHTLY_CHECKIN: 'perceva-nightly-checkin',
  WEEKLY_SUMMARY: 'perceva-weekly-summary',
} as const;

/** Route a tapped nightly check-in deep-links to. */
export const NIGHTLY_CHECKIN_ROUTE = '/mood-checkin';

/** Route a tapped week-in-review notification deep-links to. */
export const WEEKLY_SUMMARY_ROUTE = '/week';

/**
 * Week in review: Monday 08:00, every week. The week runs Monday to Sunday
 * and closes at midnight; the summary is ready when the person wakes up.
 * Fixed on purpose (owner decision, 18/11) — not the Daily Brief's hour.
 * expo-notifications counts weekdays from Sunday = 1, so Monday = 2.
 */
export const WEEKLY_SUMMARY_WEEKDAY = 2;
export const WEEKLY_SUMMARY_HOUR = 8;
export const WEEKLY_SUMMARY_MINUTE = 0;

/**
 * The Daily Brief and the nightly check-in times are USER SETTINGS
 * (`AppSettings.briefHour/Minute` and `dayEndHour/Minute`) — they are passed
 * into the schedulers, not read from here.
 *
 * The checkpoint stays a constant on purpose: it means "we haven't seen you
 * at midday", which is not tied to when the user wakes or winds down. It is
 * also armed for TOMORROW and cancelled on every app open, so a user-set
 * evening hour would mean it essentially never fires — a control that does
 * nothing is worse than no control.
 */
export const CHECKPOINT_HOUR = 12;
export const CHECKPOINT_MINUTE = 30;

/** AsyncStorage key for "did the user open the app today?". */
export const LAST_OPEN_KEY = '@perceva/last_open_date';

export type NotificationLocale = 'pt-BR' | 'en-US';

export interface NotificationMessage {
  title: string;
  body: string;
}

export interface MessageCatalog {
  dailyBrief: readonly NotificationMessage[];
  checkpoint: readonly NotificationMessage[];
  nightly: readonly NotificationMessage[];
  weekly: readonly NotificationMessage[];
}

export const MESSAGES_PT: MessageCatalog = {
  dailyBrief: [
    { title: 'Bom dia 👋', body: 'Que tal ver o que tem planejado pra hoje?' },
    { title: 'Perceva', body: 'Suas práticas de hoje estão esperando.' },
    { title: 'Novo dia, nova chance', body: 'Dá uma olhada no que te espera hoje.' },
  ],
  checkpoint: [
    { title: 'Perceva', body: 'Suas práticas te esperam. Dá uma olhada quando puder.' },
    { title: 'Ainda dá tempo', body: 'Você ainda não abriu o app hoje.' },
  ],
  // Ten, so the evening nudge does not read the same every night. One is
  // picked per scheduling run (every app open re-schedules it).
  nightly: [
    { title: 'Como foi seu dia?', body: 'Um toque pra registrar como você se sentiu hoje.' },
    { title: 'Perceva', body: 'Fim do dia — como você tá se sentindo?' },
    { title: 'Antes de dormir', body: 'De 1 a 5, como foi hoje?' },
    { title: 'Hora de fechar o dia', body: 'Com que carinha esse dia termina?' },
    { title: 'Um minuto pra você', body: 'Como você se sentiu hoje? É rapidinho.' },
    { title: 'Check-in da noite', body: 'Conta pro Perceva como foi o seu dia.' },
    { title: 'E aí, como foi?', body: 'Registra o humor de hoje antes de o dia acabar.' },
    { title: 'O dia tá acabando', body: 'Qual foi o tom do seu dia?' },
    { title: 'Pausa rápida', body: 'Respira e marca como você tá agora.' },
    { title: 'Seu diário te espera', body: 'Uma nota, duas palavras ou só a carinha do dia.' },
  ],
  weekly: [
    { title: 'Sua semana fechou', body: 'O resumo da semana passada está pronto.' },
    { title: 'Resumo da semana', body: 'Veja como foi a sua semana, de segunda a domingo.' },
    { title: 'Semana nova', body: 'Antes de começar, dá uma olhada em como foi a anterior.' },
  ],
};

export const MESSAGES_EN: MessageCatalog = {
  dailyBrief: [
    { title: 'Good morning 👋', body: "What's planned for you today?" },
    { title: 'Perceva', body: "Today's practices are waiting for you." },
    { title: 'New day, new start', body: 'Take a look at what lies ahead today.' },
  ],
  checkpoint: [
    { title: 'Perceva', body: 'Your practices are waiting. Check in when you can.' },
    { title: 'Still time left', body: "You haven't opened the app yet today." },
  ],
  nightly: [
    { title: 'How was your day?', body: 'One tap to log how you felt today.' },
    { title: 'Perceva', body: 'End of the day — how are you feeling?' },
    { title: 'Before bed', body: 'From 1 to 5, how was today?' },
    { title: 'Time to close the day', body: 'What face does today end with?' },
    { title: 'A minute for you', body: 'How did you feel today? It takes a second.' },
    { title: 'Evening check-in', body: 'Tell Perceva how your day went.' },
    { title: 'So, how was it?', body: "Log today's mood before the day is over." },
    { title: 'The day is winding down', body: 'What was the tone of your day?' },
    { title: 'Quick pause', body: 'Breathe, and mark how you are right now.' },
    { title: 'Your journal is waiting', body: "A note, two words, or just the day's face." },
  ],
  weekly: [
    { title: 'Your week is closed', body: "Last week's review is ready." },
    { title: 'Week in review', body: 'See how your week went, Monday to Sunday.' },
    { title: 'A new week', body: 'Before you start, take a look at how the last one went.' },
  ],
};

/**
 * "Carta pra 2027" (lib/letter.ts): the app comes back to the letter on four
 * dates, one one-shot notification each, each with its OWN id so one can be
 * re-armed or dropped without touching the others. Only armed for whoever
 * kept a letter and has notifications on (useLetterReturns).
 */
export const LETTER_NOTIFICATION_PREFIX = 'perceva-letter-2027-';

/** Route a tapped letter notification deep-links to. */
export const LETTER_ROUTE = '/carta';

export const LETTER_MESSAGES: Record<
  NotificationLocale,
  Record<'jan' | 'feb' | 'jul' | 'dec', NotificationMessage>
> = {
  'pt-BR': {
    jan: { title: '2027 começou', body: 'Sua carta está guardada. O primeiro passo já está nas suas práticas.' },
    feb: { title: 'Ainda é isso?', body: 'Um mês de 2027. Abra a sua carta e veja se os desejos continuam os mesmos.' },
    jul: { title: 'Metade de 2027', body: 'Sua carta continua aqui. Vale reler o que você desejou.' },
    dec: { title: 'Sua carta pra 2027', body: 'Hoje o lacre abre. Veja o que você desejou há um ano.' },
  },
  'en-US': {
    jan: { title: '2027 is here', body: 'Your letter is kept. The first step is already in your practices.' },
    feb: { title: 'Still what you want?', body: 'One month into 2027. Open your letter and see if the wishes still hold.' },
    jul: { title: 'Halfway through 2027', body: 'Your letter is still here. Worth reading what you wished for.' },
    dec: { title: 'Your letter to 2027', body: 'The seal opens today. See what you wished for a year ago.' },
  },
};

/** Random pick — one per scheduling call, fixed at schedule time. */
export function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

/**
 * Lembrete por prática (docs/lembrete-widget-medida-spec.md §1): one DATED
 * notification per (practice, day), never a repeating trigger — a repeating
 * one cannot skip the day the practice was already done. The id carries the
 * practice and the local day: `perceva-task-<taskId>-<YYYY-MM-DD>`.
 */
export const TASK_REMINDER_PREFIX = 'perceva-task-';

/** Tapping a practice reminder opens Práticas › Hoje (the tap handler in
 *  useNotificationsSetup routes it by the id prefix; this is what an older
 *  bundle, which only knows `data.route`, falls back to). */
export const TASK_REMINDER_ROUTE = '/(tabs)';

/** How many days ahead reminders are armed. Whoever stays away longer than
 *  this stops getting them until the next open — on purpose: a gentle
 *  invitation does not keep calling someone who left. */
export const TASK_REMINDER_DAYS_AHEAD = 7;

/**
 * iOS keeps at most 64 pending local notifications per app and silently
 * drops the rest. Practice reminders take what is left after everything
 * else, minus a safety margin; Android is held to the same rule so there is
 * one behaviour to reason about.
 */
export const OS_PENDING_NOTIFICATION_LIMIT = 64;
export const TASK_REMINDER_SAFETY_MARGIN = 10;

/** Short and neutral: the title is the practice's own name. */
export const TASK_REMINDER_BODY: Record<NotificationLocale, string> = {
  'pt-BR': 'Quando der, ela está te esperando em Hoje.',
  'en-US': "Whenever you're ready, it's waiting in Today.",
};
