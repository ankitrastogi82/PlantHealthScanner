import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Notice } from '@/components/ui';
import { deleteAllScans, errorMessage } from '@/lib/api';
import { confirmDelete } from '@/lib/confirm';
import { colors } from '@/lib/theme';

export default function About() {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const removeAll = async () => {
    if (!(await confirmDelete('Delete all your scans?', 'Every photo and report, and your saved name, will be gone for good.'))) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await deleteAllScans();
      setDeleted(true);
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <Card title="Your photos" icon="lock-closed">
        <Text style={styles.body}>
          Photos are sent to our server, then to an AI service to be checked. That service is
          OpenRouter, which passes them to the company that runs the AI model. Our server removes
          location and camera details first.
        </Text>
        <Text style={styles.body}>
          Your scans are saved so you can look back at them. Other people using the app cannot open
          them. They are tied to this phone, so they do not move to a new one.
        </Text>
      </Card>
      <Card title="Your name and IP address" icon="person">
        <Text style={styles.body}>
          Our server saves the name you enter and the IP address you entered it from. They are not
          sent to the AI service. Your name is also remembered on this device, so you are asked only
          once.
        </Text>
        <Text style={styles.body}>
          Deleting all your scans also deletes your name and IP address. The app then asks for your
          name again.
        </Text>
      </Card>
      <Card title="About the reports" icon="leaf">
        <Text style={styles.body}>
          Reports are written by AI and can be wrong. Ask a local plant expert before you use
          chemicals or remove a valuable plant.
        </Text>
      </Card>
      {error && <Notice tone="error">{error}</Notice>}
      {deleted ? (
        <Text style={styles.body}>All your scans and your name have been deleted.</Text>
      ) : (
        <Button look="danger" icon="trash" label="Delete all my scans" onPress={removeAll} busy={busy} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  body: { fontSize: 16, lineHeight: 24, color: colors.text },
});
