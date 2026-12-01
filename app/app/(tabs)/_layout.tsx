import { Tabs } from 'expo-router';
import React from 'react';

import { BottomNavBar } from '@/components/BottomNavBar';
import { UnlockDoor } from '@/components/unlock/UnlockDoor';
import { useTourFinished } from '@/lib/tour/store';
import { useUnlockProgress } from '@/lib/unlock';

export default function TabLayout() {
  // Progressive locks: hydrate per user and turn usage into unlocks.
  useUnlockProgress();
  // The door of Práticas plays once, right after the first-run tour (never during it).
  const tourFinished = useTourFinished();
  return (
    <>
    <Tabs
      // The default back behaviour stays (the Android back button returns to
      // Práticas, and from Práticas leaves the app). Menu v2's hidden routes
      // — Recompensas and Ajustes — draw their own "back", which goes to the
      // tab the shortcut was tapped on (lib/nav.ts, navBackHref).
      screenOptions={{
        headerShown: false,
      }}
      tabBar={(props) => <BottomNavBar {...props} />}
    >
      {/* Every route is registered in both menus; which ones the bar
          draws, and in what order, is BottomNavBar's call. */}
      <Tabs.Screen name="index" options={{ title: 'Practices' }} />
      <Tabs.Screen name="rewards" options={{ title: 'Rewards' }} />
      <Tabs.Screen name="character" options={{ title: 'Hero' }} />
      <Tabs.Screen name="learning" options={{ title: 'Learn' }} />
      <Tabs.Screen name="profile" options={{ title: 'Settings' }} />
      <Tabs.Screen name="modules" options={{ title: 'Modules' }} />
    </Tabs>
    {tourFinished ? <UnlockDoor feature="practices" /> : null}
    </>
  );
}
