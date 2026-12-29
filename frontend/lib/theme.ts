export const colors = {
  background: '#F4F7F2',
  card: '#FFFFFF',
  text: '#1C2B20',
  muted: '#5C6B60',
  border: '#DCE5DB',
  primary: '#2E7D32',
  primarySoft: '#E4F1E4',
  danger: '#B3261E',
  dangerSoft: '#FBE9E7',
  warningSoft: '#FFF3D6',
  warningText: '#6B4A00',
};

// Dark enough for white text to stay readable on each one.
const statusColors: Record<string, string> = {
  Healthy: '#2E7D32',
  'Minor Issues': '#5B7A1D',
  'Moderate Issues': '#A85B00',
  'Severe Issues': '#C23B22',
  Critical: '#8E1B1B',
};

export const statusColor = (status: string) => statusColors[status] ?? '#5C6B60';
