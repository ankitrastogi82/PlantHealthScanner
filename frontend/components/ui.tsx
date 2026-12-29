import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, statusColor } from '@/lib/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

const looks = {
  primary: { background: colors.primary, text: '#fff', border: colors.primary },
  plain: { background: colors.card, text: colors.text, border: colors.border },
  danger: { background: colors.card, text: colors.danger, border: colors.border },
};

export function Button({
  label,
  icon,
  onPress,
  look = 'plain',
  busy = false,
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
  look?: keyof typeof looks;
  busy?: boolean;
}) {
  const { background, text, border } = looks[look];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, borderColor: border, opacity: busy || pressed ? 0.7 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={text} />
      ) : (
        <Ionicons name={icon} size={22} color={text} />
      )}
      <Text style={[styles.buttonText, { color: text }]}>{label}</Text>
    </Pressable>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: statusColor(status) }]}>
      <Text style={styles.badgeText}>{status}</Text>
    </View>
  );
}

export function Card({ title, icon, children }: PropsWithChildren<{ title: string; icon: IconName }>) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Ionicons name={icon} size={22} color={colors.primary} />
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

export function Notice({ tone, children }: PropsWithChildren<{ tone: 'error' | 'sample' }>) {
  const error = tone === 'error';
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: error ? colors.dangerSoft : colors.warningSoft }]}
    >
      <Text style={[styles.noticeText, { color: error ? colors.danger : colors.warningText }]}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  buttonText: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  badgeText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  notice: { borderRadius: 12, padding: 14 },
  noticeText: { fontSize: 15, lineHeight: 21 },
});
