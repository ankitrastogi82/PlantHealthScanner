import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Notice } from '@/components/ui';
import { analyzePlant, ApiError } from '@/lib/api';
import { readName } from '@/lib/name';
import { chosenPhoto, preparePhoto } from '@/lib/photo';
import { colors } from '@/lib/theme';

export default function ScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [uri] = useState(chosenPhoto);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!uri) return <Redirect href="/" />;

  const analyze = async () => {
    setBusy(true);
    setError(null);
    try {
      // The home screen asks for the name. It can be missing here if the history was
      // deleted and the person then came back with the browser's Forward button.
      if (!(await readName())) {
        router.dismissTo('/');
        return;
      }
      const scan = await analyzePlant(await preparePhoto(uri));
      // Replaces this screen, so going back from the report leads home.
      router.replace({ pathname: '/result/[id]', params: { id: scan.id } });
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : 'That photo could not be read. Please try another one.',
      );
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <Image
        source={{ uri }}
        resizeMode="contain"
        style={styles.photo}
        accessibilityLabel="The photo you chose"
      />
      {error && <Notice tone="error">{error}</Notice>}
      <Button
        look="primary"
        icon="search"
        label={busy ? 'Checking your plant…' : 'Check this plant'}
        onPress={analyze}
        busy={busy}
      />
      {busy ? (
        <Text style={styles.hint}>This can take up to a minute.</Text>
      ) : (
        <Button icon="arrow-back" label="Use a different photo" onPress={() => router.dismissTo('/')} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  photo: { width: '100%', aspectRatio: 1, borderRadius: 18, backgroundColor: colors.border },
  hint: { textAlign: 'center', fontSize: 15, color: colors.muted },
});
