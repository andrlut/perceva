import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter, type Href } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomSafeClearance } from '@/components/BottomNavBar';
import { CONNECT_TONE, ConnectNote } from '@/components/connect/ConnectParts';
import { formatMinutes } from '@/components/connect/format';
import { AppIconImage } from '@/components/connect/ScreenTimeParts';
import { SUGGESTED_APP_PACKAGES } from '@/components/connect/suggestedApps';
import { ScreenBackground } from '@/components/ScreenBackground';
import {
  CONNECT_PLATFORM,
  useAppUsageWeek,
  useLaunchableApps,
  useScreenTimeSource,
  useTodayKey,
} from '@/lib/connect/hooks';
import { useConnectPrefs } from '@/lib/connect/store';
import type { AppInfo } from '@/lib/connect/types';
import { useT } from '@/lib/i18n';
import { normalizeSearch } from '@/lib/icons';
import { useRequireModule } from '@/lib/modules';
import { tokens } from '@/theme';

interface Section {
  key: 'suggested' | 'all';
  title: string;
  data: AppInfo[];
}

/**
 * /conectividades-apps (Android) — which apps the screen-time card follows.
 * Every app with a launcher icon, searchable: suggested ones on top (the
 * usual time sinks, when installed), then everything else with the most
 * used of the last 7 days first. One control in every row, the check; each
 * tap saves at once (lib/connect/store.ts — on this phone only).
 *
 * The list is only read once screen time is connected (its consent covers
 * it); usage only with "Acesso ao uso" too — without it the list is
 * alphabetical.
 */
export default function ConectividadesAppsScreen() {
  const router = useRouter();
  const { t, locale } = useT();
  const on = useRequireModule('conectividades');
  const android = CONNECT_PLATFORM === 'android';
  const today = useTodayKey();
  const src = useScreenTimeSource(on && android);
  const { ready: prefsReady, prefs, update } = useConnectPrefs();
  // The app list is part of what the screen-time consent covers: listed
  // only once that source is connected.
  const apps = useLaunchableApps(on && android && src.connected);
  const usage = useAppUsageWeek(today, on && android && src.canRead);
  const bottomClearance = useBottomSafeClearance();
  const [query, setQuery] = useState('');

  const picked = useMemo(() => new Set(prefs.apps), [prefs.apps]);
  const minutes = usage.data;

  const sections = useMemo((): Section[] => {
    const list = apps.data ?? [];
    const q = normalizeSearch(query);
    const matches = q ? list.filter((a) => normalizeSearch(a.label).includes(q)) : list;
    const byUse = (a: AppInfo, b: AppInfo) =>
      (minutes?.[b.packageName] ?? 0) - (minutes?.[a.packageName] ?? 0) ||
      a.label.localeCompare(b.label);
    const suggestedSet = new Set(SUGGESTED_APP_PACKAGES);
    const suggested = matches.filter((a) => suggestedSet.has(a.packageName)).sort(byUse);
    const rest = matches.filter((a) => !suggestedSet.has(a.packageName)).sort(byUse);
    const out: Section[] = [];
    if (suggested.length > 0) {
      out.push({ key: 'suggested', title: t('conectividades.apps.suggested'), data: suggested });
    }
    if (rest.length > 0) {
      out.push({ key: 'all', title: t('conectividades.apps.all'), data: rest });
    }
    return out;
  }, [apps.data, query, minutes, t]);

  const toggle = (pkg: string) => {
    if (!prefsReady) return;
    const next = picked.has(pkg) ? prefs.apps.filter((p) => p !== pkg) : [...prefs.apps, pkg];
    void update({ apps: next, appsChosen: true });
  };

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/conectividades' as Href);
  };

  const ink = CONNECT_TONE.screen.ink;

  const renderItem = ({ item }: { item: AppInfo }) => {
    const checked = picked.has(item.packageName);
    const used = minutes?.[item.packageName];
    return (
      <Pressable
        onPress={() => toggle(item.packageName)}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={item.label}
      >
        <AppIconImage uri={item.iconUri} size={36} />
        <View style={styles.rowCol}>
          <Text style={styles.rowLabel} numberOfLines={1}>
            {item.label}
          </Text>
          {used != null && used > 0 ? (
            <Text style={styles.rowSub}>
              {t('conectividades.apps.weekUsage', { time: formatMinutes(used, locale) })}
            </Text>
          ) : null}
        </View>
        <Ionicons
          name={checked ? 'checkmark-circle' : 'ellipse-outline'}
          size={26}
          color={checked ? ink : tokens.text.faint}
        />
      </Pressable>
    );
  };

  const header = (
    <View style={styles.searchWrap}>
      <Ionicons name="search" size={16} color={tokens.text.mid} />
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('conectividades.apps.search')}
        placeholderTextColor={tokens.text.dim}
        style={styles.search}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        accessibilityLabel={t('conectividades.apps.search')}
      />
      {query ? (
        <Pressable
          onPress={() => setQuery('')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('conectividades.apps.clear')}
        >
          <Ionicons name="close-circle" size={18} color={tokens.text.dim} />
        </Pressable>
      ) : null}
    </View>
  );

  let empty: ReactNode = null;
  if (!android) {
    empty = <ConnectNote text={t('conectividades.apps.androidOnly')} />;
  } else if (src.loaded && !src.connected) {
    empty = <ConnectNote text={t('conectividades.apps.needsConnect')} />;
  } else if (apps.isError) {
    empty = <ConnectNote text={t('conectividades.readFailed')} />;
  } else if (!apps.data) {
    empty = <ActivityIndicator color={tokens.text.mid} style={styles.loading} />;
  } else if (sections.length === 0) {
    empty = (
      <ConnectNote text={query ? t('conectividades.apps.noMatch') : t('conectividades.apps.none')} />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenBackground>
        <View style={styles.header}>
          <Pressable
            onPress={leave}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Ionicons name="chevron-back" size={22} color={tokens.text.hi} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerEyebrow}>{t('conectividades.screen.title')}</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {t('conectividades.apps.title')}
            </Text>
          </View>
          <View style={styles.iconBtn} />
        </View>

        <View style={styles.top}>
          <Text style={styles.lead}>
            {t('conectividades.apps.lead', { count: prefs.apps.length })}
          </Text>
          {android && src.connected ? header : null}
        </View>

        {empty ? (
          <View style={styles.emptyWrap}>{empty}</View>
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => item.packageName}
            renderItem={renderItem}
            renderSectionHeader={({ section }) => (
              <Text style={styles.sectionTitle}>{section.title}</Text>
            )}
            stickySectionHeadersEnabled={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: bottomClearance + tokens.space[4] },
            ]}
            initialNumToRender={20}
            showsVerticalScrollIndicator={false}
          />
        )}
      </ScreenBackground>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[3],
    paddingBottom: tokens.space[2],
    gap: tokens.space[3],
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerEyebrow: {
    ...tokens.type.eyebrow,
    color: tokens.text.dim,
    textTransform: 'uppercase',
    letterSpacing: 1.4,
  },
  headerTitle: { ...tokens.type.h2, color: tokens.text.hi },
  top: {
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[2],
    gap: tokens.space[3],
  },
  lead: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    paddingHorizontal: tokens.space[3],
    height: 44,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
  },
  search: {
    flex: 1,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    color: tokens.text.hi,
    paddingVertical: 0,
  },
  emptyWrap: { paddingHorizontal: tokens.space[4], paddingTop: tokens.space[4] },
  loading: { alignSelf: 'flex-start' },
  listContent: { paddingHorizontal: tokens.space[4] },
  sectionTitle: {
    ...tokens.type.eyebrow,
    color: tokens.text.dim,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    paddingTop: tokens.space[4],
    paddingBottom: tokens.space[2],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    paddingVertical: tokens.space[2],
  },
  rowCol: { flex: 1, minWidth: 0, gap: 2 },
  rowLabel: { fontFamily: 'Manrope_700Bold', fontSize: 14.5, color: tokens.text.hi },
  rowSub: { fontFamily: 'Manrope_500Medium', fontSize: 12, color: tokens.text.mid },
});
