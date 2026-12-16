'use no memo';
// ^ The React Compiler (app.json experiments.reactCompiler) must leave this
//   file alone: the widget library calls these functions as plain functions
//   to build its tree, with no React renderer behind them. No hooks here.

import {
  FlexWidget,
  ListWidget,
  SvgWidget,
  TextWidget as SystemTextWidget,
  type TextWidgetProps,
} from 'react-native-android-widget';

import { translate } from '@/lib/i18n';
import { formatAmount, measureUnitLabel } from '@/lib/measure';
import type { LanguageCode } from '@/lib/settings';
import { formatCompactDate, formatNumber } from '@/lib/time';

import {
  checkMark,
  chevron,
  closeMark,
  coinMark,
  grainMark,
  pauseMark,
  playMark,
  plusMark,
  progressRing,
  radarChart,
  tabIcon,
  undoMark,
  waitMark,
  type Hex,
  type WidgetPalette,
} from './look';
import {
  DIMENSION_IDS,
  SUB_DIMENSION,
  SUB_IDS,
  WIDGET_ACTION,
  WIDGET_LINK,
  WIDGET_TABS,
  type LearnData,
  type PageData,
  type PageProblem,
  type PageState,
  type PracticeRow,
  type PracticesData,
  type ProfileData,
  type RewardRow,
  type RewardsData,
  type WidgetAudio,
  type WidgetGrain,
  type WidgetTab,
  type WidgetUi,
} from './model';

/**
 * Widget "Hoje" — the picture. The system draws this tree as an image plus
 * tap areas, so only the library's own primitives work, nothing moves by
 * itself, and every change on screen is a whole new drawing.
 *
 * Shape: a header, one page, and the tab bar that switches pages (a widget
 * cannot be swiped sideways: the launcher owns that gesture). Lists are real
 * scrolling lists. Sizes are in dp, tap targets at least 44.
 */

/**
 * The app's typeface (Manrope), one file per weight, shipped in the binary's
 * assets/fonts from build 13 on (app.json, the widget plugin's `fonts`). A
 * binary without the files draws the same text in the phone's own font: the
 * native side falls back by itself, so the heights below hold for both.
 *
 * Manrope's line is taller than the system font's (a single line takes about
 * 1.5x its size against 1.33x), and a little wider: every fixed height in
 * this file is sized for it.
 */
const APP_FONT: Partial<Record<NonNullable<TextWidgetProps['style']>['fontWeight'] & string, string>> = {
  '500': 'Manrope_500Medium',
  '600': 'Manrope_600SemiBold',
  '700': 'Manrope_700Bold',
  '800': 'Manrope_800ExtraBold',
};

/** The library's text, in the app's typeface for the weight asked. */
function TextWidget(props: TextWidgetProps) {
  const family = props.style?.fontWeight ? APP_FONT[props.style.fontWeight] : undefined;
  return <SystemTextWidget {...props} style={family ? { ...props.style, fontFamily: family } : props.style} />;
}

const PAD = 10;
const GAP = 6;
const HEADER = 40;
const TABS = 44;
const NOTICE = 20;
/** The bar of the audio playing from the widget, above the tabs. */
const STRIP = 38;
/** Perfil's 6 / 12 pill: the width it takes beside the XP figure, and the
 *  height of its own line when it goes under the figures. */
const PILL_WIDTH = 56;
const PILL_ROW = 34;
const MIN_BODY = 40;
/** A list card at the phone's normal font size; a list item is the card
 *  plus GAP under it. */
const CARD = 48;

/** The page being drawn, with its own data type. */
export type WidgetPage = {
  [K in WidgetTab]: { tab: K; state: PageState<PageData[K]> };
}[WidgetTab];

export interface WidgetViewProps {
  page: WidgetPage;
  ui: WidgetUi;
  language: LanguageCode;
  palette: WidgetPalette;
  /** The widget's size in dp. */
  width: number;
  height: number;
  /** The phone's font size setting (1 = normal). Text in the lists and
   *  cards follows it, so the room kept for that text has to as well. */
  fontScale: number;
  now: Date;
  /** What the widget's own player is doing, if anything. */
  audio: WidgetAudio | null;
  /** Aprender's rows play here (false: they open the app, as they did
   *  before the widget could play — and as they do again for a while after
   *  the phone refused it). */
  listenHere: boolean;
  /** Perfil: 6 or 12 points. */
  grain: WidgetGrain;
}

interface Ctx {
  p: WidgetPalette;
  language: LanguageCode;
  t: (key: string, options?: Record<string, string | number>) => string;
  ui: WidgetUi;
  width: number;
  /** Height left for the page between the header and the tab bar. */
  bodyHeight: number;
  /** Height of one list card, grown with the phone's font size. */
  card: number;
  /** What a height reserved for scaled text is multiplied by (>= 1). */
  textScale: number;
  audio: WidgetAudio | null;
  listenHere: boolean;
  grain: WidgetGrain;
}

type Click = { clickAction: string; clickActionData?: Record<string, string | number | boolean> };

const openApp: Click = { clickAction: 'OPEN_APP' };
const refresh: Click = { clickAction: WIDGET_ACTION.refresh };
const openUri = (uri: string): Click => ({ clickAction: 'OPEN_URI', clickActionData: { uri } });

export function WidgetView({
  page,
  ui,
  language,
  palette: p,
  width,
  height,
  fontScale,
  now,
  audio,
  listenHere,
  grain,
}: WidgetViewProps) {
  const t: Ctx['t'] = (key, options) => translate(`widget.${key}`, { ...options, locale: language });
  const textScale = Math.max(1, Number.isFinite(fontScale) ? fontScale : 1);

  // Every block has a fixed height and nothing shrinks, so what does not fit
  // is left out: a widget two cells tall has no header (the page and the
  // tabs are what it is for), and the failure line takes the header's place
  // before it pushes the tabs out.
  // The smallest widget gives up some of its frame so that one whole row fits.
  const padV = height < 150 ? 6 : PAD;
  const room = height - padV * 2 - TABS - GAP;
  // Cards grow with the text up to a point (past it a second line of a row
  // would cost more of a small widget than it gives), and never past the
  // room there is: one whole card always shows.
  const card = Math.min(Math.round(CARD * Math.min(1.7, textScale)), Math.max(CARD, room));
  const wantsNotice = ui.notice != null;
  // "Fits" = one whole list card is still there under it. The bar of the
  // audio comes first: it is the only way to pause from a page that does not
  // list the material (the smallest widget has the row itself, in Aprender).
  const strip = audio != null && room - (STRIP + GAP) >= card;
  const left = room - (strip ? STRIP + GAP : 0);
  const header = height >= 150 && left - (HEADER + GAP) - (wantsNotice ? NOTICE : 0) >= card;
  const notice = wantsNotice && left - (header ? HEADER + GAP : 0) - NOTICE >= card;
  const bodyHeight = Math.max(MIN_BODY, left - (header ? HEADER + GAP : 0) - (notice ? NOTICE : 0));
  const ctx: Ctx = { p, language, t, ui, width, bodyHeight, card, textScale, audio, listenHere, grain };

  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: 'match_parent',
        flexDirection: 'column',
        borderRadius: 22,
        paddingHorizontal: PAD,
        paddingVertical: padV,
        backgroundGradient: { from: p.bgFrom, to: p.bgTo, orientation: 'TL_BR' },
      }}
    >
      {header ? <Header ctx={ctx} page={page} now={now} /> : null}
      {notice ? (
        <FlexWidget style={{ width: 'match_parent', height: NOTICE, justifyContent: 'center', paddingHorizontal: 4 }}>
          <TextWidget
            text={t(`notice.${ui.notice}`)}
            maxLines={1}
            truncate="END"
            // A bar of fixed height, like the header and the tabs.
            allowFontScaling={false}
            style={{ fontSize: 11, fontWeight: '700', color: p.warn }}
          />
        </FlexWidget>
      ) : null}
      <FlexWidget style={{ width: 'match_parent', height: bodyHeight, marginTop: header ? GAP : 0 }}>
        <Body ctx={ctx} page={page} />
      </FlexWidget>
      {strip && audio ? <NowPlaying ctx={ctx} audio={audio} /> : null}
      <TabBar ctx={ctx} active={page.tab} />
    </FlexWidget>
  );
}

// ------------------------------------------------------------------ header

function Header({ ctx, page, now }: { ctx: Ctx; page: WidgetPage; now: Date }) {
  const { p, t, language } = ctx;
  const stale = page.state.kind === 'ready' && page.state.stale;
  // The hint under the title promises what a tap does: only when the page
  // is there to be tapped.
  const sub = stale
    ? t('offline')
    : page.tab === 'practices'
      ? formatCompactDate(now, language)
      : page.state.kind === 'ready'
        ? t(`sub.${page.tab}`)
        : null;
  const click: Click = stale
    ? refresh
    : page.tab === 'practices'
      ? openApp
      : openUri(WIDGET_LINK[page.tab]);

  return (
    <FlexWidget
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        width: 'match_parent',
        height: HEADER,
        paddingHorizontal: 4,
      }}
      accessibilityLabel={t(`title.${page.tab}`)}
      {...click}
    >
      {/* Takes what the chip leaves, and cuts its own text to fit. The bar
          has a fixed height, so its text does not follow the phone's font
          size (same as the tab bar). */}
      <FlexWidget style={{ flex: 1, width: 0, flexDirection: 'column', justifyContent: 'center', height: HEADER }}>
        <TextWidget
          text={t(`title.${page.tab}`)}
          maxLines={1}
          truncate="END"
          allowFontScaling={false}
          style={{ fontSize: 15, fontWeight: '800', color: p.hi }}
        />
        {sub ? (
          <TextWidget
            text={sub}
            maxLines={1}
            truncate="END"
            allowFontScaling={false}
            style={{ fontSize: 10, fontWeight: '700', color: stale ? p.warn : p.mid }}
          />
        ) : null}
      </FlexWidget>
      {/* Called, not rendered: the library's tree builder cannot take a
          component that returns nothing, only an empty slot. */}
      {headerChip(ctx, page)}
    </FlexWidget>
  );
}

function headerChip(ctx: Ctx, page: WidgetPage) {
  const { p, t, language } = ctx;
  if (page.state.kind !== 'ready') return null;

  let icon: string | null = null;
  let text: string;
  let color: Hex = p.hi;
  if (page.tab === 'practices') {
    const rows = page.state.data.rows;
    const done = rows.filter((r) => r.done).length;
    if (rows.length === 0) return null;
    icon = progressRing(done, rows.length, p);
    text = `${done}/${rows.length}`;
  } else if (page.tab === 'rewards') {
    icon = coinMark(p);
    text = formatNumber(page.state.data.coins, language);
    color = p.coinText;
  } else if (page.tab === 'profile') {
    text = t('profile.level', { level: page.state.data.level });
    color = p.violet;
  } else {
    return null;
  }

  return (
    <FlexWidget
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        height: 28,
        borderRadius: 14,
        paddingHorizontal: 9,
        backgroundColor: p.row,
      }}
    >
      {icon ? <SvgWidget svg={icon} style={{ width: 18, height: 18, marginRight: 5 }} /> : null}
      <TextWidget
        text={text}
        maxLines={1}
        allowFontScaling={false}
        style={{ fontSize: 13, fontWeight: '800', color }}
      />
    </FlexWidget>
  );
}

// -------------------------------------------------------------------- body

function Body({ ctx, page }: { ctx: Ctx; page: WidgetPage }) {
  const { t } = ctx;
  if (page.state.kind !== 'ready') return <Problem ctx={ctx} tab={page.tab} problem={page.state.kind} />;

  switch (page.tab) {
    case 'practices':
      return page.state.data.rows.length === 0 ? (
        <Message ctx={ctx} text={t('practices.empty')} click={openApp} />
      ) : (
        <PracticesList ctx={ctx} data={page.state.data} />
      );
    case 'rewards':
      // A redeemed row is drawn from what the widget remembers: it must show
      // even when it was the last reward on the list.
      return page.state.data.rows.length === 0 && ctx.ui.redeemed == null ? (
        <Message ctx={ctx} text={t('rewards.empty')} click={openUri(WIDGET_LINK.rewards)} />
      ) : (
        <RewardsList ctx={ctx} data={page.state.data} />
      );
    case 'profile':
      return <ProfileCard ctx={ctx} data={page.state.data} />;
    case 'learn':
      return page.state.data.rows.length === 0 ? (
        <Message ctx={ctx} text={t('learn.empty')} click={openUri(WIDGET_LINK.learn)} />
      ) : (
        <LearnList ctx={ctx} data={page.state.data} />
      );
  }
}

function Problem({ ctx, tab, problem }: { ctx: Ctx; tab: WidgetTab; problem: PageProblem }) {
  const { t } = ctx;
  // Signed out → the app. Locked → the app, at the tab that still has its
  // door. Loading or unavailable → try again.
  const click =
    problem === 'signedOut' || (problem === 'locked' && tab === 'practices')
      ? openApp
      : problem === 'locked'
        ? openUri(WIDGET_LINK[tab as Exclude<WidgetTab, 'practices'>])
        : refresh;
  return <Message ctx={ctx} text={t(`problem.${problem}`)} click={click} />;
}

function Message({ ctx, text, click }: { ctx: Ctx; text: string; click: Click }) {
  const { p, bodyHeight } = ctx;
  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: bodyHeight,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 16,
        paddingHorizontal: 14,
        backgroundColor: p.rowMuted,
      }}
      accessibilityLabel={text}
      {...click}
    >
      <TextWidget
        text={text}
        // As many lines as the height holds: the cut-off sign goes on the
        // last line shown, not on a fourth one that is not there.
        maxLines={Math.max(1, Math.min(4, Math.floor((bodyHeight - 4) / (18 * ctx.textScale))))}
        truncate="END"
        style={{ fontSize: 13, fontWeight: '600', color: p.hi, textAlign: 'center' }}
      />
    </FlexWidget>
  );
}

/** A filled bar: `fraction` of the width in `color`, the rest in the track. */
function Bar({ fraction, color, track }: { fraction: number; color: Hex; track: Hex }) {
  const filled = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  return (
    <FlexWidget
      style={{
        flexDirection: 'row',
        width: 'match_parent',
        height: 3,
        marginTop: 3,
        borderRadius: 2,
        backgroundColor: track,
      }}
    >
      {filled > 0 ? <FlexWidget style={{ flex: filled, height: 3, borderRadius: 2, backgroundColor: color }} /> : null}
      {filled < 100 ? <FlexWidget style={{ flex: 100 - filled, height: 3 }} /> : null}
    </FlexWidget>
  );
}

/** The frame every list row shares: a card with room under it. The tap
 *  belongs to the card (`click`); `right` may carry its own. On the card and
 *  not on the list item around it: that is the form the system answers with
 *  its own ripple the moment the finger lands, before any of this code runs. */
function RowCard({
  ctx,
  click,
  label,
  background,
  border,
  left,
  right,
  children,
}: {
  ctx: Ctx;
  click?: Click;
  label: string;
  background: Hex;
  border?: Hex;
  left?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <FlexWidget
      style={{ width: 'match_parent', height: ctx.card + GAP, paddingBottom: GAP }}
      // A row that cannot be tapped is named here: the library only keeps
      // the name of an inner view when that view has a tap.
      accessibilityLabel={click ? undefined : label}
    >
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          width: 'match_parent',
          height: ctx.card,
          borderRadius: 14,
          paddingLeft: 10,
          backgroundColor: background,
          ...(border ? { borderWidth: 1, borderColor: border } : {}),
        }}
        accessibilityLabel={label}
        {...click}
      >
        {left}
        <FlexWidget
          style={{
            flex: 1,
            height: ctx.card,
            flexDirection: 'column',
            justifyContent: 'center',
            paddingLeft: left ? 10 : 2,
            paddingRight: 8,
          }}
        >
          {children}
        </FlexWidget>
        {right}
      </FlexWidget>
    </FlexWidget>
  );
}

function Title({ text, color }: { text: string; color: Hex }) {
  return <TextWidget text={text} maxLines={1} truncate="END" style={{ fontSize: 14, fontWeight: '700', color }} />;
}

function Sub({ text, color }: { text: string; color: Hex }) {
  return <TextWidget text={text} maxLines={1} truncate="END" style={{ fontSize: 11, fontWeight: '700', color }} />;
}

/** The mark at the right edge of a row, inside a 44dp-wide area. */
function Mark({
  ctx,
  svg,
  size = 26,
  click,
  label,
}: {
  ctx: Ctx;
  svg: string;
  size?: number;
  click?: Click;
  label?: string;
}) {
  return (
    <FlexWidget
      style={{ width: 44, height: ctx.card, alignItems: 'center', justifyContent: 'center' }}
      accessibilityLabel={label}
      {...click}
    >
      <SvgWidget svg={svg} style={{ width: size, height: size }} />
    </FlexWidget>
  );
}

// ---------------------------------------------------------------- Práticas

function PracticesList({ ctx, data }: { ctx: Ctx; data: PracticesData }) {
  return (
    <ListWidget style={{ width: 'match_parent', height: ctx.bodyHeight }}>
      {data.rows.map((row) => (
        <PracticeItem key={row.id} ctx={ctx} row={row} />
      ))}
    </ListWidget>
  );
}

function PracticeItem({ ctx, row }: { ctx: Ctx; row: PracticeRow }) {
  const { p, t, language } = ctx;
  const accent = row.accent === 'coin' ? p.coin : row.accent ? p.dimension[row.accent] : p.violet;
  const measured = row.measure != null && !row.done;

  // One tap completes (or adds one step of a measured practice), and one tap
  // on a practice done today unchecks it. A measured one that is done opens
  // the app: its amounts are undone there (and so does a row from a copy of
  // the list saved before the widget kept track of the completions).
  const undoable = row.done && !row.measure && row.doneIds != null;
  const click: Click = row.done
    ? undoable
      ? { clickAction: WIDGET_ACTION.uncomplete, clickActionData: { taskId: row.id } }
      : openApp
    : measured
      ? { clickAction: WIDGET_ACTION.measure, clickActionData: { taskId: row.id, step: row.measure!.step } }
      : { clickAction: WIDGET_ACTION.complete, clickActionData: { taskId: row.id } };

  const unit = (key: string) => translate(key, { locale: language });
  const progress = row.measure
    ? `${formatAmount(row.measure.total, language)} / ${formatAmount(row.measure.target, language)} ${measureUnitLabel(row.measure.unit, unit)}`
    : null;

  return (
    <RowCard
      ctx={ctx}
      click={click}
      label={
        row.done ? t(undoable ? 'practices.doneLabelUndo' : 'practices.doneLabel', { title: row.title }) : row.title
      }
      background={row.done ? p.rowMuted : p.row}
      left={<FlexWidget style={{ width: 4, height: 26, borderRadius: 2, backgroundColor: row.done ? p.xp : accent }} />}
      right={<Mark ctx={ctx} svg={measured ? plusMark(p) : checkMark(row.done, p)} />}
    >
      <Title text={row.title} color={row.done ? p.mid : p.hi} />
      {measured && progress ? (
        <Sub text={progress} color={p.mid} />
      ) : (
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
          {row.xp > 0 ? <Sub text={`+${row.xp} XP`} color={p.xp} /> : null}
          {row.coins > 0 ? (
            <SvgWidget svg={coinMark(p)} style={{ width: 11, height: 11, marginLeft: row.xp > 0 ? 8 : 0, marginRight: 3 }} />
          ) : null}
          {row.coins > 0 ? <Sub text={`+${row.coins}`} color={p.coinText} /> : null}
        </FlexWidget>
      )}
      {measured ? <Bar fraction={row.measure!.total / row.measure!.target} color={accent} track={p.line} /> : null}
    </RowCard>
  );
}

// ------------------------------------------------------------- Recompensas

function RewardsList({ ctx, data }: { ctx: Ctx; data: RewardsData }) {
  const { redeemed, armed } = ctx.ui;
  // The row the person is acting on goes first: every drawing sends the
  // list back to the top, and the question ("redeem for 120?") or the way
  // back ("tap to undo") must be where the eyes are. The redeemed row is
  // drawn from what the widget remembers of it: a one-shot reward leaves
  // the list the moment it is owned.
  const pinnedId = redeemed?.rewardId ?? armed;
  const pinned: RewardRow[] = redeemed
    ? [{ id: redeemed.rewardId, title: redeemed.title, cost: redeemed.cost, oneShot: redeemed.oneShot }]
    : data.rows.filter((r) => r.id === pinnedId);
  const others = data.rows.filter((r) => r.id !== pinnedId);
  // Then what the balance reaches, in the person's order; then the rest,
  // closest first.
  const reach = others.filter((r) => r.cost <= data.coins);
  const rest = others.filter((r) => r.cost > data.coins).sort((a, b) => a.cost - b.cost);
  return (
    <ListWidget style={{ width: 'match_parent', height: ctx.bodyHeight }}>
      {[...pinned, ...reach, ...rest].map((row) => (
        <RewardItem key={row.id} ctx={ctx} row={row} coins={data.coins} />
      ))}
    </ListWidget>
  );
}

function RewardItem({ ctx, row, coins }: { ctx: Ctx; row: RewardRow; coins: number }) {
  const { p, t, ui, language } = ctx;
  const cost = formatNumber(row.cost, language);

  // Just redeemed here: the row says so and gives the way back.
  if (ui.redeemed?.rewardId === row.id) {
    const settled = ui.redeemed.redemptionId != null;
    return (
      <RowCard
      ctx={ctx}
        click={settled ? { clickAction: WIDGET_ACTION.rewardUndo, clickActionData: { rewardId: row.id } } : undefined}
        label={`${row.title}. ${t('rewards.redeemed', { cost })}. ${settled ? t('rewards.undoHint') : ''}`}
        background={p.xpSoft}
        border={p.xp}
        right={settled ? <Mark ctx={ctx} svg={undoMark(p.mid)} size={22} /> : undefined}
      >
        <Title text={t('rewards.redeemed', { cost })} color={p.hi} />
        <Sub text={settled ? t('rewards.undoHint') : t('rewards.redeeming')} color={p.mid} />
      </RowCard>
    );
  }

  // Waiting for the second tap. The whole row confirms; the ✕ backs out.
  if (ui.armed === row.id) {
    return (
      <RowCard
      ctx={ctx}
        click={{ clickAction: WIDGET_ACTION.rewardConfirm, clickActionData: { rewardId: row.id } }}
        label={`${t('rewards.confirm', { cost })}. ${t('rewards.confirmHint')}`}
        background={p.coinSoft}
        border={p.coin}
        right={
          <Mark
            ctx={ctx}
            svg={closeMark(p.mid)}
            size={20}
            label={t('rewards.cancel')}
            click={{ clickAction: WIDGET_ACTION.rewardArm, clickActionData: { rewardId: '' } }}
          />
        }
      >
        <Title text={t('rewards.confirm', { cost })} color={p.hi} />
        <Sub text={t('rewards.confirmHint')} color={p.coinText} />
      </RowCard>
    );
  }

  const reach = row.cost <= coins;
  return (
    <RowCard
      ctx={ctx}
      // Out of reach: nothing to confirm, the tap opens Recompensas.
      click={
        reach
          ? { clickAction: WIDGET_ACTION.rewardArm, clickActionData: { rewardId: row.id } }
          : openUri(WIDGET_LINK.rewards)
      }
      label={`${row.title}, ${cost}`}
      background={reach ? p.row : p.rowMuted}
      left={<SvgWidget svg={coinMark(p)} style={{ width: 20, height: 20 }} />}
      right={
        reach ? (
          <FlexWidget
            style={{
              height: 26,
              marginRight: 10,
              borderRadius: 13,
              paddingHorizontal: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: p.coin,
            }}
          >
            <TextWidget
              text={t('rewards.redeem')}
              maxLines={1}
              allowFontScaling={false}
              style={{ fontSize: 11, fontWeight: '800', color: p.coinInk }}
            />
          </FlexWidget>
        ) : (
          <FlexWidget style={{ width: 10, height: ctx.card }} />
        )
      }
    >
      <Title text={row.title} color={reach ? p.hi : p.mid} />
      <Sub
        text={reach ? cost : `${cost} · ${t('rewards.missing', { missing: formatNumber(row.cost - coins, language) })}`}
        color={reach ? p.coinText : p.mid}
      />
      {reach ? null : <Bar fraction={coins / row.cost} color={p.coin} track={p.line} />}
    </RowCard>
  );
}

// ------------------------------------------------------------------ Perfil

function ProfileCard({ ctx, data }: { ctx: Ctx; data: ProfileData }) {
  const { p, t, language, width, bodyHeight, textScale } = ctx;
  const inner = bodyHeight - 16;
  // The chart shrinks with the card; the lines beside it are dropped, from
  // the least important up, when the height cannot hold them (heights are
  // for normal-size text, so they grow with the phone's font size).
  const hex = Math.round(Math.max(20, Math.min(inner, (width - PAD * 2) * 0.46, 176)));
  const roomy = inner >= 32 * textScale;

  // The 6 / 12 pill, like the one on the app's hexagons: it shows the count
  // on screen now, and a tap flips it. Its own tap area, on top of the
  // card's (which opens the app). Beside the XP figure when both fit the
  // column's width; on a line of its own under the figures when they do not
  // (a narrow widget with a tall chart) — the headline number is never the
  // one that gets cut.
  const pill = data.xp30 > 0 && Array.isArray(data.subRatios);
  const xpText = `${formatNumber(data.xp30, language)} XP`;
  const column = width - PAD * 2 - 16 - hex - 8;
  const textWidth = (size: number) => xpText.length * size * 0.56 * textScale;
  const lineOf = (size: number) => Math.round(size * 1.55 * textScale);
  let xpSize = roomy ? 20 : 15;
  let pillAt: 'beside' | 'below' | null = pill ? 'beside' : null;
  if (pill && textWidth(xpSize) > column - PILL_WIDTH) {
    if (textWidth(15) <= column - PILL_WIDTH) xpSize = 15;
    else if (inner >= lineOf(xpSize) + PILL_ROW) pillAt = 'below';
    else xpSize = 15;
  }
  // With the column to itself, the figure still has to fit it.
  if (pillAt !== 'beside' && textWidth(xpSize) > column) xpSize = 15;
  // What the pill adds to the height of the lines.
  const extra = pillAt === 'below' ? PILL_ROW : pillAt === 'beside' ? Math.max(0, 24 - lineOf(xpSize)) : 0;
  const fits = (height: number) => inner >= height * textScale + extra;
  const showTrend = fits(48);

  // 12 points only when the saved copy carries them (one saved by an older
  // version of the widget does not: it draws 6 until the next read).
  const subs = ctx.grain === 'subs' && data.subRatios?.length === SUB_IDS.length ? data.subRatios : null;
  const chart = subs
    ? radarChart(
        subs,
        SUB_IDS.map((id) => p.dimension[SUB_DIMENSION[id]]),
        p,
      )
    : radarChart(
        data.ratios,
        DIMENSION_IDS.map((id) => p.dimension[id]),
        p,
      );

  // Nothing practised in the window: the card says how to start, and a
  // "-100%" beside it would only be noise.
  let trend: { text: string; color: Hex } | null = null;
  if (data.xp30 <= 0) {
    trend = null;
  } else if (data.xpPrev30 > 0) {
    const pct = Math.round(((data.xp30 - data.xpPrev30) / data.xpPrev30) * 100);
    trend = { text: `${pct >= 0 ? '▲ +' : '▼ '}${pct}%`, color: pct >= 0 ? p.xp : p.warn };
  } else {
    trend = { text: t('profile.trendNew'), color: p.xp };
  }

  // The names: with 12 points, one line per dimension naming its two subs
  // (in the order of their dots) when the height holds six lines; otherwise
  // the six dimensions, two per line, whose colours the dots carry anyway.
  const subLegend = subs != null && fits(176);
  const dimLegend = !subLegend && fits(124);
  const showCaption = !subLegend && fits(64);
  const pairs = [0, 2, 4].map((i) => [DIMENSION_IDS[i], DIMENSION_IDS[i + 1]] as const);
  const subName = (id: (typeof SUB_IDS)[number]) =>
    id === 'circle' ? t('profile.circleShort') : translate(`subs.${id}.label`, { locale: language });
  const legendText = { fontSize: 10, fontWeight: '600', color: p.mid, marginLeft: 4 } as const;

  // Beside the figure, the pill's tap area is as tall as the height left
  // over allows (up to 40): the lines chosen above need at most `need`.
  const need = subLegend ? 176 : dimLegend ? 124 : showCaption ? 64 : showTrend ? 48 : roomy ? 32 : 24;
  const spare = Math.max(0, Math.floor(inner - need * textScale - extra));
  const pillHeight = Math.min(40, Math.max(24, lineOf(xpSize)) + spare);
  const pillView = (height: number, padLeft: number, padRight: number) => (
    <FlexWidget
      style={{ height, paddingLeft: padLeft, paddingRight: padRight, alignItems: 'center', justifyContent: 'center' }}
      accessibilityLabel={translate(subs ? 'hex.showDims' : 'hex.showSubs', { locale: language })}
      clickAction={WIDGET_ACTION.grain}
    >
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          height: 24,
          borderRadius: 12,
          paddingHorizontal: 8,
          backgroundColor: p.violetSoft,
        }}
      >
        <SvgWidget svg={grainMark(p.violet)} style={{ width: 13, height: 13, marginRight: 4 }} />
        <TextWidget
          text={subs ? '12' : '6'}
          maxLines={1}
          allowFontScaling={false}
          style={{ fontSize: 12, fontWeight: '800', color: p.violet }}
        />
      </FlexWidget>
    </FlexWidget>
  );

  return (
    <FlexWidget
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        width: 'match_parent',
        height: bodyHeight,
        borderRadius: 16,
        padding: 8,
        backgroundColor: p.row,
      }}
      accessibilityLabel={t('title.profile')}
      {...openUri(WIDGET_LINK.profile)}
    >
      <SvgWidget svg={chart} style={{ width: hex, height: hex }} />
      <FlexWidget style={{ flex: 1, height: inner, flexDirection: 'column', justifyContent: 'center', paddingLeft: 8 }}>
        {data.xp30 > 0 ? (
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
            {/* Takes what the pill leaves, and cuts its own text to fit. */}
            <FlexWidget style={{ flex: 1, width: 0, flexDirection: 'column', justifyContent: 'center' }}>
              <TextWidget
                text={xpText}
                maxLines={1}
                truncate="END"
                style={{ fontSize: xpSize, fontWeight: '800', color: p.hi }}
              />
            </FlexWidget>
            {pillAt === 'beside' ? pillView(pillHeight, 6, 0) : null}
          </FlexWidget>
        ) : (
          <TextWidget
            text={t('profile.empty')}
            maxLines={Math.max(1, Math.min(4, Math.floor((inner - (dimLegend ? 60 * textScale : 0)) / (17 * textScale))))}
            truncate="END"
            style={{ fontSize: 12, fontWeight: '600', color: p.mid }}
          />
        )}
        {trend && showTrend ? <Sub text={trend.text} color={trend.color} /> : null}
        {trend && showCaption && data.xpPrev30 > 0 ? (
          <TextWidget
            text={t('profile.trendCaption')}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 10, fontWeight: '600', color: p.mid }}
          />
        ) : null}
        {pillAt === 'below' ? (
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', height: PILL_ROW }}>
            {pillView(PILL_ROW, 0, 12)}
          </FlexWidget>
        ) : null}
        {subLegend
          ? DIMENSION_IDS.map((id, d) => (
              <FlexWidget
                key={id}
                style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginTop: d === 0 ? 8 : 3 }}
              >
                <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.dimension[id] }} />
                <FlexWidget style={{ flex: 1, width: 0, flexDirection: 'column' }}>
                  <TextWidget
                    text={`${subName(SUB_IDS[2 * d])} · ${subName(SUB_IDS[2 * d + 1])}`}
                    maxLines={1}
                    truncate="END"
                    style={legendText}
                  />
                </FlexWidget>
              </FlexWidget>
            ))
          : null}
        {dimLegend
          ? pairs.map(([a, b], i) => (
              <FlexWidget key={a} style={{ flexDirection: 'row', width: 'match_parent', marginTop: i === 0 ? 8 : 3 }}>
                {[a, b].map((id) => (
                  // width 0 + flex: two columns of the same width, whatever the names.
                  <FlexWidget key={id} style={{ flex: 1, width: 0, flexDirection: 'row', alignItems: 'center' }}>
                    <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.dimension[id] }} />
                    <TextWidget
                      text={translate(`dimensions.${id}.label`, { locale: language })}
                      maxLines={1}
                      truncate="END"
                      style={legendText}
                    />
                  </FlexWidget>
                ))}
              </FlexWidget>
            ))
          : null}
      </FlexWidget>
    </FlexWidget>
  );
}

// ---------------------------------------------------------------- Aprender

/** What the widget's player is doing, in words. */
function audioLine(ctx: Ctx, audio: WidgetAudio): string {
  return ctx.t(audio.phase === 'loading' ? 'learn.loadingAudio' : audio.phase === 'playing' ? 'learn.playing' : 'learn.paused');
}

function audioMark(ctx: Ctx, phase: WidgetAudio['phase'] | null): string {
  return phase === 'playing' ? pauseMark(ctx.p) : phase === 'loading' ? waitMark(ctx.p) : playMark(ctx.p);
}

function listenClick(slug: string, path: string, title: string): Click {
  return { clickAction: WIDGET_ACTION.listen, clickActionData: { slug, path, title } };
}

function LearnList({ ctx, data }: { ctx: Ctx; data: LearnData }) {
  const { p, t, language, audio } = ctx;
  return (
    <ListWidget style={{ width: 'match_parent', height: ctx.bodyHeight }}>
      {data.rows.map((row) => {
        const here = audio != null && audio.slug === row.slug ? audio : null;
        const details = [
          row.minutes != null ? t('learn.minutes', { minutes: row.minutes }) : null,
          row.sponsor
            ? t('learn.sponsored', { name: row.sponsor })
            : row.dimension
              ? translate(`dimensions.${row.dimension}.label`, { locale: language })
              : null,
          row.otherLanguage,
        ].filter(Boolean);
        // The card plays the audio right here (and pauses it); the arrow
        // opens the material in the app, to read. Where the widget cannot
        // play (a row saved without its file, or the phone refused it a
        // while ago), the card opens the app already playing instead.
        const click = here
          ? listenClick(here.slug, here.path, here.title)
          : ctx.listenHere && row.audioPath
            ? listenClick(row.slug, row.audioPath, row.title)
            : openUri(WIDGET_LINK.material(row.slug, true));
        return (
          <RowCard
            ctx={ctx}
            key={row.slug}
            click={click}
            label={
              here
                ? `${row.title}. ${audioLine(ctx, here)}`
                : t('learn.listenLabel', { title: row.title })
            }
            background={here ? p.violetSoft : row.read ? p.rowMuted : p.row}
            left={<SvgWidget svg={audioMark(ctx, here?.phase ?? null)} style={{ width: 28, height: 28 }} />}
            right={
              <Mark
                ctx={ctx}
                svg={chevron(p.mid)}
                size={18}
                label={t('learn.openLabel', { title: row.title })}
                click={openUri(WIDGET_LINK.material(row.slug, false))}
              />
            }
          >
            <Title text={row.title} color={row.read && !here ? p.mid : p.hi} />
            <Sub
              text={here ? audioLine(ctx, here) : details.join(' · ')}
              color={here ? p.violet : row.dimension && !row.sponsor ? p.dimension[row.dimension] : p.mid}
            />
          </RowCard>
        );
      })}
      {data.more ? (
        <RowCard
          ctx={ctx}
          key="more"
          click={openUri(WIDGET_LINK.learn)}
          label={t('learn.more')}
          background={p.rowMuted}
          right={<Mark ctx={ctx} svg={chevron(p.mid)} size={18} />}
        >
          <Title text={t('learn.more')} color={p.mid} />
        </RowCard>
      ) : null}
    </ListWidget>
  );
}

/**
 * The audio playing from the widget, on every page: its title, what it is
 * doing, a tap to pause or go on, and the ✕ that ends it. Outside the lists
 * on purpose: every drawing sends a list back to its top, and the row that
 * is playing may be far below.
 */
function NowPlaying({ ctx, audio }: { ctx: Ctx; audio: WidgetAudio }) {
  const { p, t } = ctx;
  const line = audioLine(ctx, audio);
  return (
    <FlexWidget
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        width: 'match_parent',
        height: STRIP,
        marginTop: GAP,
        borderRadius: 13,
        backgroundColor: p.violetSoft,
      }}
    >
      <FlexWidget
        style={{ flex: 1, width: 0, height: STRIP, flexDirection: 'row', alignItems: 'center', paddingLeft: 8 }}
        accessibilityLabel={`${audio.title}. ${line}`}
        {...listenClick(audio.slug, audio.path, audio.title)}
      >
        <SvgWidget svg={audioMark(ctx, audio.phase)} style={{ width: 24, height: 24 }} />
        <FlexWidget style={{ flex: 1, width: 0, height: STRIP, flexDirection: 'column', justifyContent: 'center', paddingLeft: 8 }}>
          <TextWidget
            text={audio.title}
            maxLines={1}
            truncate="END"
            // A bar of fixed height, like the header and the tabs.
            allowFontScaling={false}
            style={{ fontSize: 12, fontWeight: '700', color: p.hi }}
          />
          <TextWidget
            text={line}
            maxLines={1}
            truncate="END"
            allowFontScaling={false}
            style={{ fontSize: 10, fontWeight: '700', color: p.violet }}
          />
        </FlexWidget>
      </FlexWidget>
      <FlexWidget
        style={{ width: 44, height: STRIP, alignItems: 'center', justifyContent: 'center' }}
        accessibilityLabel={t('learn.stop')}
        clickAction={WIDGET_ACTION.listenStop}
      >
        <SvgWidget svg={closeMark(p.mid)} style={{ width: 18, height: 18 }} />
      </FlexWidget>
    </FlexWidget>
  );
}

// -------------------------------------------------------------------- tabs

function TabBar({ ctx, active }: { ctx: Ctx; active: WidgetTab }) {
  const { p, t, width } = ctx;
  // Four names side by side need the width; a narrow widget keeps the icons.
  const labels = width >= 304;
  const icon = labels ? 16 : 22;
  return (
    <FlexWidget
      style={{
        flexDirection: 'row',
        width: 'match_parent',
        height: TABS,
        marginTop: GAP,
        borderRadius: 15,
        padding: 3,
        backgroundColor: p.rowMuted,
      }}
    >
      {WIDGET_TABS.map((tab) => {
        const on = tab === active;
        return (
          <FlexWidget
            key={tab}
            style={{
              flex: 1,
              width: 0,
              height: TABS - 6,
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 12,
              ...(on ? { backgroundColor: p.violetSoft } : {}),
            }}
            accessibilityLabel={t(`tab.${tab}`)}
            clickAction={WIDGET_ACTION.tab}
            clickActionData={{ tab }}
          >
            <SvgWidget svg={tabIcon(tab, on ? p.violet : p.mid)} style={{ width: icon, height: icon }} />
            {labels ? (
              <TextWidget
                text={t(`tab.${tab}`)}
                maxLines={1}
                truncate="END"
                // The bar has a fixed height: labels must not grow with the
                // phone's font size and push the icons out of it.
                allowFontScaling={false}
                style={{ fontSize: 10, fontWeight: '700', color: on ? p.violet : p.mid, marginTop: 1 }}
              />
            ) : null}
          </FlexWidget>
        );
      })}
    </FlexWidget>
  );
}
