import { AbrilFatface_400Regular } from '@expo-google-fonts/abril-fatface';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue';
import { DMSerifDisplay_400Regular } from '@expo-google-fonts/dm-serif-display';
import {
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
  focusManager,
} from '@tanstack/react-query';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { ConfirmHost } from '@/components/ConfirmHost';
import { FirstLaunchUpdateGate } from '@/components/FirstLaunchUpdateGate';
import { MinVersionGate } from '@/components/MinVersionGate';
import { OtaUpdateGate } from '@/components/OtaUpdateGate';
import { InstrumentTeaserHost } from '@/components/premium/InstrumentTeaserHost';
import { LimitReachedHost } from '@/components/premium/LimitReachedHost';
import { useRecoveryStore, useRegisterRecoveryListener, useSession } from '@/lib/auth';
import { useNotificationsSetup } from '@/lib/notifications/useNotificationsSetup';
import {
  ONB_SEGMENT,
  dropOnboardingBelow,
  enterOnboarding,
  useOnboardingGate,
} from '@/lib/onboarding/gate';
import { usePurchasesSetup } from '@/lib/purchases';
import { ROUTE_MODULE_PATH } from '@/lib/tour/constants';
import { useNextRouteModule, useTourReady } from '@/lib/tour/store';
import { freeLimitEntity, useLimitModalStore } from '@/lib/premium';
import { ACTIVE_THEME } from '@/theme';
import {
  useAndroidNavBarTheme,
  useThemeSystemSync,
} from '@/theme/useThemeSystemSync';

export const unstable_settings = {
  anchor: '(tabs)',
};

function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, user } = useSession();
  const isRecovering = useRecoveryStore((s) => s.isRecovering);
  const segments = useSegments();
  const router = useRouter();
  // Hydrate the post-login tour store keyed on the current user id —
  // nothing below reads it until it holds THIS user's data.
  const tourReady = useTourReady(user?.id ?? null);
  const nextRouteModule = useNextRouteModule();
  // The new first-run flow (/comeco). With its flag off this answers
  // { ready: true, target: 'none', holdOldTour: false } on the first render
  // and nothing below changes.
  const onb = useOnboardingGate({
    isLoading,
    isAuthenticated,
    userId: user?.id ?? null,
    userCreatedAt: user?.created_at ?? null,
    userLastSignInAt: user?.last_sign_in_at ?? null,
    tourReady,
    segments,
  });
  useRegisterRecoveryListener();

  useEffect(() => {
    if (isLoading) return;
    const top = segments[0];
    const onLogin = top === 'login';
    const onForgot = top === 'forgot-password';
    const onReset = top === 'reset-password';
    const onTour = top === 'tour';
    const onOnb = top === ONB_SEGMENT;

    // Password recovery overrides everything else: the user has a session
    // (set by the email link) but they need to choose a new password before
    // we let them anywhere else.
    if (isAuthenticated && isRecovering) {
      if (!onReset) router.replace('/reset-password');
      return;
    }

    // Device record and draft of the new flow not read yet: decide nothing.
    // With the flag off `ready` is true on the first render.
    if (!onb.ready) return;

    if (isAuthenticated) {
      // A draft waits to be saved, or the flow's last screens are pending.
      if (onb.target === 'flow') {
        if (!onOnb) enterOnboarding(router);
        return;
      }
      // Saved by the new flow, tour modules not stamped yet: never the old intro.
      if (onb.holdOldTour) return;
      // Post-login onboarding. The first unanswered full-screen module
      // (intro → pack) is re-opened on EVERY boot until it is answered, so
      // killing the app mid-onboarding resumes it instead of stranding the
      // guided tour behind a module nothing mounts. tourReady keeps a cold
      // start from flashing /tour before the store hydrates.
      if (tourReady && nextRouteModule && !onTour) {
        // Password recovery started on the login the new flow pushed: nothing
        // of the flow stays under the tour. Does nothing with the flag off.
        if (onLogin || onForgot || onReset || onOnb) dropOnboardingBelow(router);
        router.replace(ROUTE_MODULE_PATH[nextRouteModule]);
        return;
      }
      if (onLogin || onForgot || onReset || onOnb) {
        // "Já tenho conta" pushed login on top of the flow: drop the flow's
        // screens before going home, so nothing of it stays under the app.
        if (router.canDismiss()) router.dismissAll();
        router.replace('/');
      }
      return;
    }

    // Signed out, first install on the new flow.
    if (onb.target === 'flow') {
      // Login and forgot-password stay reachable from inside the flow
      // ("Já tenho conta", "Continuar com e-mail"); back returns to it.
      if (!onOnb && !onLogin && !onForgot) enterOnboarding(router);
      return;
    }

    // Not authenticated. The method intro lives AFTER login now, so a new
    // install lands straight on the login screen.
    if (!onLogin && !onForgot) router.replace('/login');
  }, [
    isAuthenticated,
    isRecovering,
    isLoading,
    segments,
    router,
    tourReady,
    nextRouteModule,
    onb.ready,
    onb.target,
    onb.holdOldTour,
  ]);

  return <>{children}</>;
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // Any create/adopt mutation that trips a free-tier limit trigger
        // pops the premium limit modal, regardless of which screen fired it.
        // Screens still `if (freeLimitEntity(e)) return` to skip their own
        // generic error dialog.
        mutationCache: new MutationCache({
          onError: (error) => {
            const entity = freeLimitEntity(error);
            if (entity) useLimitModalStore.getState().open(entity);
          },
        }),
      }),
  );
  // TanStack only knows about browser focus. On native, tell it when the
  // app comes back to the foreground so every mounted query that went
  // stale in the background refetches on its own — that is the "close and
  // reopen the app" the user was doing by hand to see fresh data. Web
  // keeps the built-in visibilitychange listener.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => {
      focusManager.setFocused(state === 'active');
    });
    return () => sub.remove();
  }, []);
  // Push-notification system — installs the foreground handler, reacts
  // to the Settings master switch, and re-stamps the daily "open" on
  // foreground events. No-op until the user toggles notifications on.
  useNotificationsSetup(queryClient);
  // RevenueCat identity — binds Purchases.logIn to the Supabase uid so
  // store subscriptions land on the right profile row (via webhook).
  // No-op in Expo Go / binaries without the native module.
  usePurchasesSetup();
  // Reload into the matching palette when the OS theme flips
  // mid-session (boot-time token capture — the persisted pref itself is
  // applied by the entry gate in index.js, before this module loads).
  useThemeSystemSync();
  // Android nav-bar buttons follow the app palette (white icons vanish
  // over porcelain backgrounds otherwise).
  useAndroidNavBarTheme();
  // Second return value is the load ERROR. Without it a single failed
  // TTF leaves the root rendering null forever — a blank app with no
  // crash and no log. Booting with fallback system fonts is strictly
  // better than not booting.
  const [fontsLoaded, fontError] = useFonts({
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    // Display fonts for Learning material book-cover titles. Each material
    // gets one of these picked deterministically from its slug — gives the
    // feed a "shelf of varied book covers" feel instead of one app font.
    PlayfairDisplay_700Bold,
    BebasNeue_400Regular,
    AbrilFatface_400Regular,
    DMSerifDisplay_400Regular,
    // Icon fonts up front. User-chosen icons (task / reward / skill) can be
    // MaterialCommunityIcons since 2026-09-22 (`mdi:` ids, see lib/icons);
    // preloading both families means a card never paints an empty tile
    // while the glyph font streams in.
    ...Ionicons.font,
    ...MaterialCommunityIcons.font,
  });

  // A failed font is survivable but never silent: say WHICH one, so a tofu
  // screen (icons as CJK glyphs) can be traced instead of guessed.
  useEffect(() => {
    if (fontError) console.warn("[fonts] load failed:", fontError.message);
  }, [fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider
          value={
            // The app's palette is our own boot-time choice (ACTIVE_THEME),
            // not the device scheme — keep react-navigation's chrome (modal
            // sheets, default backgrounds) in lockstep with it.
            ACTIVE_THEME === 'light' ? DefaultTheme : DarkTheme
          }
        >
          {/* A store install first moves to the newest OTA, then boots. */}
          <FirstLaunchUpdateGate>
          <AuthGate>
            <Stack>
            <Stack.Screen name="login" options={{ headerShown: false }} />
            <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
            <Stack.Screen name="reset-password" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="tour/intro" options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="tour/pack" options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="comeco" options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="tour-replay" options={{ headerShown: false }} />
            <Stack.Screen
              name="task-form"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="reward-form"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen name="rewards-manage" options={{ headerShown: false }} />
            <Stack.Screen name="rewards-history" options={{ headerShown: false }} />
            <Stack.Screen name="skill/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="material/[slug]" options={{ headerShown: false }} />
            <Stack.Screen name="campaign/[id]" options={{ headerShown: false }} />
            {/* A screen's door video, to rewatch — closable (the door itself is not). */}
            <Stack.Screen
              name="door-video"
              options={{
                headerShown: false,
                presentation: 'fullScreenModal',
                animation: 'fade',
              }}
            />
            <Stack.Screen
              name="reels"
              options={{
                headerShown: false,
                presentation: 'fullScreenModal',
                animation: 'fade',
              }}
            />
            <Stack.Screen
              name="idea/[slug]"
              options={{
                headerShown: false,
                presentation: 'fullScreenModal',
                animation: 'slide_from_bottom',
              }}
            />
            <Stack.Screen name="collection" options={{ headerShown: false }} />
            <Stack.Screen name="idea-review" options={{ headerShown: false }} />
            <Stack.Screen name="idea-train" options={{ headerShown: false }} />
            <Stack.Screen name="skills" options={{ headerShown: false }} />
            <Stack.Screen name="tasks" options={{ headerShown: false }} />
            <Stack.Screen name="all-practices" options={{ headerShown: false }} />
            <Stack.Screen name="history" options={{ headerShown: false }} />
            <Stack.Screen name="semana" options={{ headerShown: false }} />
            <Stack.Screen
              name="semana-montar"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="dedicacao-history"
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="skill-form"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="dimension/[id]"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="sub/[id]"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="quests"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="goals"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="quest-detail/[id]"
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="quest-create"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="self-assessment"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="mood-checkin"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="day-voice"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen name="insights" options={{ headerShown: false }} />
            <Stack.Screen name="perfil" options={{ headerShown: false }} />
            <Stack.Screen name="vida" options={{ headerShown: false }} />
            <Stack.Screen name="vida-form" options={{ headerShown: false }} />
            <Stack.Screen name="conectividades" options={{ headerShown: false }} />
            <Stack.Screen name="conectividades-conectar" options={{ headerShown: false }} />
            <Stack.Screen name="conectividades-apps" options={{ headerShown: false }} />
            <Stack.Screen name="norte-form" options={{ headerShown: false }} />
            <Stack.Screen name="sobre-voce" options={{ headerShown: false }} />
            <Stack.Screen name="week" options={{ headerShown: false }} />
            <Stack.Screen name="conector" options={{ headerShown: false }} />
            <Stack.Screen name="sua-ia" options={{ headerShown: false }} />
            <Stack.Screen name="carta" options={{ headerShown: false }} />
            <Stack.Screen
              name="carta-cartao"
              options={{ headerShown: false, animation: 'fade' }}
            />
            <Stack.Screen
              name="questionnaire"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="profile-mirror"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="big-five"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="schwartz"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="ecr-r"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="disc"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="strengths"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="types"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen
              name="premium"
              options={{ presentation: 'modal', headerShown: false }}
            />
            <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
          </Stack>
        </AuthGate>
          </FirstLaunchUpdateGate>
        <ConfirmHost />
        <InstrumentTeaserHost />
        <LimitReachedHost />
        <OtaUpdateGate />
        <MinVersionGate />
        <StatusBar style={ACTIVE_THEME === 'light' ? 'dark' : 'light'} />
      </ThemeProvider>
    </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
