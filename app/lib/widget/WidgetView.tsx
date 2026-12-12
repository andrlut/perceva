'use no memo';
// ^ The React Compiler (app.json experiments.reactCompiler) must leave this
//   file alone: the widget library calls these functions as plain functions
//   to build its tree, with no React renderer behind them. No hooks here.

import { FlexWidget, ListWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import { translate } from '@/lib/i18n';
import { formatAmount, measureUnitLabel } from '@/lib/measure';
import type { LanguageCode } from '@/lib/settings';
import { formatCompactDate, formatNumber } from '@/lib/time';

import {
  checkMark,
  chevron,
  closeMark,
  coinMark,
  hexChart,
  playMark,
  plusMark,
  progressRing,
  tabIcon,
  undoMark,
  type Hex,
  type WidgetPalette,
} from './look';
import {
  DIMENSION_IDS,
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

const PAD = 10;
const GAP = 6;
const HEADER = 34;
const TABS = 44;
const NOTICE = 20;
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
}

type Click = { clickAction: string; clickActionData?: Record<string, string | number | boolean> };

const openApp: Click = { clickAction: 'OPEN_APP' };
const refresh: Click = { clickAction: WIDGET_ACTION.refresh };
const openUri = (uri: string): Click => ({ clickAction: 'OPEN_URI', clickActionData: { uri } });

export function WidgetView({ page, ui, language, palette: p, width, height, fontScale, now }: WidgetViewProps) {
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
  const card = Math.min(Math.round(CARD * Math.min(1.5, textScale)), Math.max(CARD, room));
  const wantsNotice = ui.notice != null;
  // "Fits" = one whole list card is still there under it.
  const header = height >= 150 && room - (HEADER + GAP) - (wantsNotice ? NOTICE : 0) >= card;
  const notice = wantsNotice && room - (header ? HEADER + GAP : 0) - NOTICE >= card;
  const bodyHeight = Math.max(MIN_BODY, room - (header ? HEADER + GAP : 0) - (notice ? NOTICE : 0));
  const ctx: Ctx = { p, language, t, ui, width, bodyHeight, card, textScale };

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
 *  belongs to the whole item (`click`); `right` may carry its own. */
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
      accessibilityLabel={label}
      {...click}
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

  // One tap completes (or adds one step of a measured practice). A practice
  // already done opens the app: undoing, and the "+1", live there.
  const click: Click = row.done
    ? openApp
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
      label={row.done ? t('practices.doneLabel', { title: row.title }) : row.title}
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
  // The hexagon shrinks with the card; the lines beside it are dropped, from
  // the least important up, when the height cannot hold them (heights are
  // for normal-size text, so they grow with the phone's font size).
  const hex = Math.round(Math.max(20, Math.min(inner, (width - PAD * 2) * 0.46, 176)));
  const fits = (height: number) => inner >= height * textScale;
  const roomy = fits(30);
  const showTrend = fits(46);
  const showCaption = fits(60);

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

  const legend = fits(124);
  const pairs = [0, 2, 4].map((i) => [DIMENSION_IDS[i], DIMENSION_IDS[i + 1]] as const);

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
      <SvgWidget svg={hexChart(data.ratios, p)} style={{ width: hex, height: hex }} />
      <FlexWidget style={{ flex: 1, height: inner, flexDirection: 'column', justifyContent: 'center', paddingLeft: 8 }}>
        {data.xp30 > 0 ? (
          <TextWidget
            text={`${formatNumber(data.xp30, language)} XP`}
            maxLines={1}
            style={{ fontSize: roomy ? 20 : 15, fontWeight: '800', color: p.hi }}
          />
        ) : (
          <TextWidget
            text={t('profile.empty')}
            maxLines={Math.max(1, Math.min(4, Math.floor((inner - (legend ? 54 * textScale : 0)) / (17 * textScale))))}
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
        {legend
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
                      style={{ fontSize: 10, fontWeight: '600', color: p.mid, marginLeft: 4 }}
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

function LearnList({ ctx, data }: { ctx: Ctx; data: LearnData }) {
  const { p, t, language } = ctx;
  return (
    <ListWidget style={{ width: 'match_parent', height: ctx.bodyHeight }}>
      {data.rows.map((row) => {
        const details = [
          row.minutes != null ? t('learn.minutes', { minutes: row.minutes }) : null,
          row.sponsor
            ? t('learn.sponsored', { name: row.sponsor })
            : row.dimension
              ? translate(`dimensions.${row.dimension}.label`, { locale: language })
              : null,
          row.otherLanguage,
        ].filter(Boolean);
        return (
          <RowCard
      ctx={ctx}
            key={row.slug}
            // The row opens the material already playing; the arrow opens it
            // to read, without the audio.
            click={openUri(WIDGET_LINK.material(row.slug, true))}
            label={t('learn.listenLabel', { title: row.title })}
            background={row.read ? p.rowMuted : p.row}
            left={<SvgWidget svg={playMark(p)} style={{ width: 28, height: 28 }} />}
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
            <Title text={row.title} color={row.read ? p.mid : p.hi} />
            <Sub text={details.join(' · ')} color={row.dimension && !row.sponsor ? p.dimension[row.dimension] : p.mid} />
          </RowCard>
        );
      })}
    </ListWidget>
  );
}

// -------------------------------------------------------------------- tabs

function TabBar({ ctx, active }: { ctx: Ctx; active: WidgetTab }) {
  const { p, t, width } = ctx;
  // Four names side by side need the width; a narrow widget keeps the icons.
  const labels = width >= 290;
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
