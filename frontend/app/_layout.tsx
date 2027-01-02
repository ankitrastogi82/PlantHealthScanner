import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors } from '@/lib/theme';

// Keeps the home screen underneath when a result is opened from a link.
export const unstable_settings = { initialRouteName: 'index' };

export default function Layout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false, title: 'Plant Health Scanner' }} />
        <Stack.Screen name="scan" options={{ title: 'New scan' }} />
        <Stack.Screen name="result/[id]" options={{ title: 'Plant report' }} />
        <Stack.Screen name="about" options={{ title: 'Privacy and about' }} />
      </Stack>
    </>
  );
}
