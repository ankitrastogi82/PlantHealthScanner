import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NameForm } from '@/components/name-form';
import { Button, Notice, StatusBadge } from '@/components/ui';
import { errorMessage, listScans, type ScanSummary } from '@/lib/api';
import { readName } from '@/lib/name';
import { choosePhoto } from '@/lib/photo';
import { scanTitle } from '@/lib/share';
import { colors } from '@/lib/theme';

export default function Home() {
  // undefined while it is being read, null when the person has not given one yet.
  const [name, setName] = useState<string | null>();

  // Runs on every visit, because deleting the history also clears the name.
  useFocusEffect(
    useCallback(() => {
      readName().then(setName, () => setName(null));
    }, []),
  );

  if (name === undefined) return null;
  return name ? <Scans name={name} /> : <NameForm onSaved={setName} />;
}

function Scans({ name }: { name: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setScans(await listScans());
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const start = async (source: 'camera' | 'library') => {
    try {
      if (await choosePhoto(source)) router.push('/scan');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The photo could not be opened.');
    }
  };

  return (
    <FlatList
      data={scans ?? []}
      keyExtractor={(scan) => scan.id}
      refreshing={refreshing}
      onRefresh={refresh}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 },
      ]}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <View style={styles.logo}>
              <Ionicons name="leaf" size={28} color="#fff" />
            </View>
            <Text accessibilityRole="header" style={styles.title}>
              Plant Health Scanner
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Privacy and about"
              hitSlop={12}
              onPress={() => router.push('/about')}
            >
              <Ionicons name="information-circle-outline" size={28} color={colors.muted} />
            </Pressable>
          </View>
          <Text style={styles.welcome}>Welcome {name}</Text>
          <Text style={styles.intro}>
            Take a close, well lit photo of a leaf or the whole plant to see how it is doing.
          </Text>
          <Button look="primary" icon="camera" label="Take a photo" onPress={() => start('camera')} />
          <Button icon="images" label="Choose from gallery" onPress={() => start('library')} />
          {error && <Notice tone="error">{error}</Notice>}
          <Text accessibilityRole="header" style={styles.section}>
            Your scans
          </Text>
        </View>
      }
      ListEmptyComponent={
        scans ? (
          <Text style={styles.empty}>Your past scans will show up here.</Text>
        ) : error ? (
          <Button icon="refresh" label="Try again" onPress={refresh} busy={refreshing} />
        ) : (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.empty}>Loading. The first time can take a minute.</Text>
          </View>
        )
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/result/[id]', params: { id: item.id } })}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        >
          <Image source={{ uri: item.thumbnail }} style={styles.thumbnail} />
          <View style={styles.rowText}>
            <Text numberOfLines={1} style={styles.rowTitle}>
              {scanTitle(item)}
            </Text>
            <StatusBadge status={item.health_status} />
            <Text style={styles.date}>{new Date(item.timestamp).toLocaleString()}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  header: { gap: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 24, fontWeight: '800', color: colors.text },
  welcome: { fontSize: 20, fontWeight: '700', color: colors.primary },
  intro: { fontSize: 16, lineHeight: 23, color: colors.muted },
  section: { fontSize: 19, fontWeight: '700', color: colors.text, marginTop: 14 },
  empty: { fontSize: 15, color: colors.muted },
  loading: { gap: 10, alignItems: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  thumbnail: { width: 76, height: 76, borderRadius: 12, backgroundColor: colors.border },
  rowText: { flex: 1, gap: 5 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  date: { fontSize: 13, color: colors.muted },
});
