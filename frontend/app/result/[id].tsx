import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Button, Card, Notice, StatusBadge } from '@/components/ui';
import { deleteScan, errorMessage, getScan, type Scan } from '@/lib/api';
import { confirmDelete } from '@/lib/confirm';
import { MEDICINE_WARNING, scanTitle, shareImage, shareTextFile, shareToWhatsApp } from '@/lib/share';
import { colors } from '@/lib/theme';

const Bullets = ({ items, empty }: { items: string[]; empty: string }) =>
  (items.length ? items : [empty]).map((item, index) => (
    <View key={index} style={styles.bullet}>
      <Text style={styles.body}>•</Text>
      <Text style={[styles.body, { flex: 1 }]}>{item}</Text>
    </View>
  ));

export default function ResultScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [scan, setScan] = useState<Scan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const report = useRef<ComponentRef<typeof View>>(null);

  const load = useCallback(async () => {
    try {
      setScan(await getScan(id));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!scan) {
    return (
      <View style={styles.content}>
        {error ? (
          <>
            <Notice tone="error">{error}</Notice>
            <Button icon="refresh" label="Try again" onPress={load} />
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.primary} />
        )}
      </View>
    );
  }

  const share = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch {
      setError('Sharing did not work. Please try another option.');
    }
  };

  const sharePicture = () =>
    share(async () => shareImage(await captureRef(report, { format: 'png', quality: 1 })));

  const openLink = async (url: string) => {
    setError(null);
    try {
      await Linking.openURL(url);
    } catch {
      setError('Amazon could not be opened. Please try again.');
    }
  };

  const remove = async () => {
    if (!(await confirmDelete('Delete this scan?', 'The photo and report will be gone for good.'))) {
      return;
    }
    try {
      await deleteScan(scan.id);
      router.dismissTo('/');
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
      {/* Everything inside this view ends up in the shared picture. */}
      <View ref={report} collapsable={false} style={[styles.content, styles.report]}>
        <Image
          source={{ uri: scan.image_base64 }}
          style={styles.photo}
          accessibilityLabel="Photo of the plant"
        />
        {scan.is_sample && (
          <Notice tone="sample">
            Sample report. The server has no AI key yet, so this is not about your photo.
          </Notice>
        )}
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.title}>
            {scanTitle(scan)}
          </Text>
          <StatusBadge status={scan.health_status} />
          <Text style={styles.date}>{new Date(scan.timestamp).toLocaleString()}</Text>
        </View>
        <Card title="What looks wrong" icon="alert-circle">
          <Bullets items={scan.issues} empty="Nothing stood out." />
        </Card>
        <Card title="What to do" icon="medkit">
          <Bullets items={scan.remedies} empty="Keep up your usual care." />
        </Card>
        {scan.home_remedies.length > 0 && (
          <Card title="Home remedies" icon="home">
            <Bullets items={scan.home_remedies} empty="" />
          </Card>
        )}
        {scan.medicine_fixes.length > 0 && (
          <Card title="Medicines" icon="flask">
            {scan.medicine_fixes.map((medicine, index) => (
              <View key={index} style={styles.medicine}>
                <Text style={styles.medicineName}>{medicine.name}</Text>
                {!!medicine.how_to_use && <Text style={styles.body}>{medicine.how_to_use}</Text>}
                <Text
                  accessibilityRole="link"
                  accessibilityLabel={`Search Amazon for ${medicine.name}`}
                  style={styles.link}
                  onPress={() => openLink(medicine.amazon_url)}
                >
                  See top-rated options on Amazon
                </Text>
              </View>
            ))}
            <Text style={styles.date}>{MEDICINE_WARNING}</Text>
          </Card>
        )}
        {!!scan.detailed_analysis && (
          <Card title="More detail" icon="document-text">
            <Text style={styles.body}>{scan.detailed_analysis}</Text>
          </Card>
        )}
        <Text style={styles.date}>AI can be wrong. Check with a local expert before using chemicals.</Text>
      </View>

      <View style={styles.content}>
        {error && <Notice tone="error">{error}</Notice>}
        <Button
          look="primary"
          icon="logo-whatsapp"
          label="Share on WhatsApp"
          onPress={() => share(() => shareToWhatsApp(scan))}
        />
        {Platform.OS !== 'web' && (
          <>
            <Button
              icon="image"
              label="Share as a picture"
              onPress={sharePicture}
            />
            <Button
              icon="document-text"
              label="Share as a text file"
              onPress={() => share(() => shareTextFile(scan))}
            />
          </>
        )}
        <Button icon="camera" label="Scan another plant" onPress={() => router.dismissTo('/')} />
        <Button look="danger" icon="trash" label="Delete this scan" onPress={remove} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    gap: 14,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  report: { backgroundColor: colors.background },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 18, backgroundColor: colors.border },
  heading: { gap: 8 },
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  date: { fontSize: 14, lineHeight: 20, color: colors.muted },
  bullet: { flexDirection: 'row', gap: 8 },
  medicine: { gap: 4 },
  medicineName: { fontSize: 16, lineHeight: 24, fontWeight: '700', color: colors.text },
  link: {
    fontSize: 16,
    lineHeight: 24,
    paddingVertical: 10,
    fontWeight: '600',
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  body: { fontSize: 16, lineHeight: 24, color: colors.text },
});
