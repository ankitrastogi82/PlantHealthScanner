import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Notice } from '@/components/ui';
import { errorMessage, saveName } from '@/lib/api';
import { colors } from '@/lib/theme';

export function NameForm({ onSaved }: { onSaved: (name: string) => void }) {
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const name = value.trim();
    if (busy) return;
    if (!name) {
      setError('Please enter your name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveName(name);
      onSaved(name);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <Text accessibilityRole="header" style={styles.title}>
        What is your name?
      </Text>
      <TextInput
        accessibilityLabel="Your name"
        placeholder="Your name"
        placeholderTextColor={colors.muted}
        value={value}
        onChangeText={setValue}
        onSubmitEditing={save}
        editable={!busy}
        maxLength={80}
        autoCapitalize="words"
        autoComplete="name"
        returnKeyType="done"
        style={styles.input}
      />
      {error && <Notice tone="error">{error}</Notice>}
      <Button look="primary" icon="arrow-forward" label="Continue" onPress={save} busy={busy} />
      <Text style={styles.hint}>
        {busy
          ? 'Saving. The first time can take a minute.'
          : 'We save your name and your IP address on our server. You can delete them at any time under Privacy and about.'}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: colors.text },
  input: {
    minHeight: 54,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    fontSize: 17,
    color: colors.text,
  },
  hint: { fontSize: 15, lineHeight: 21, color: colors.muted },
});
