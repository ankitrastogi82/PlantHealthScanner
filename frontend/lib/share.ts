import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Linking } from 'react-native';

import type { MedicineFix, Scan } from './api';

const bullets = (items: string[], empty: string) =>
  (items.length ? items : [empty]).map((item) => `• ${item}`).join('\n');

export const scanTitle = (scan: { plant_name: string }) => scan.plant_name || 'Your plant';

export const MEDICINE_WARNING =
  'Suggested by AI. Check with a local expert, and follow the product label.';

const medicineText = ({ name, how_to_use, amazon_url }: MedicineFix) =>
  [name, how_to_use, `Search Amazon: ${amazon_url}`].filter(Boolean).join('\n  ');

export function reportText(scan: Scan): string {
  return [
    '🌿 Plant Health Report',
    scan.is_sample ? '(Sample report, not a real analysis)' : null,
    `${scanTitle(scan)}: ${scan.health_status}`,
    `Issues\n${bullets(scan.issues, 'None found')}`,
    `What to do\n${bullets(scan.remedies, 'Keep up your usual care')}`,
    scan.home_remedies.length ? `Home remedies\n${bullets(scan.home_remedies, '')}` : null,
    scan.medicine_fixes.length
      ? `Medicines\n${bullets(scan.medicine_fixes.map(medicineText), '')}\n${MEDICINE_WARNING}`
      : null,
    scan.detailed_analysis,
    `Checked on ${new Date(scan.timestamp).toLocaleString()} with Plant Health Scanner`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

// This link opens WhatsApp when it is installed and its website when it is not.
export const shareToWhatsApp = (scan: Scan) =>
  Linking.openURL(`https://wa.me/?text=${encodeURIComponent(reportText(scan))}`);

export async function shareTextFile(scan: Scan) {
  const file = new File(Paths.cache, `plant-report-${scan.id}.txt`);
  await file.write(reportText(scan));
  await Sharing.shareAsync(file.uri, { mimeType: 'text/plain', UTI: 'public.plain-text' });
}

export const shareImage = (uri: string) =>
  Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
