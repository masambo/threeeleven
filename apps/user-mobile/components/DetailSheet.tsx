/**
 * Bottom sheet that shows everything about one item (a police notice, wanted
 * or missing person, stolen item, the user's own report, a notification).
 * Phone numbers are tap-to-call and coordinates open in the maps app.
 */
import { colors, fontSizes, radii, spacing } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import {
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type BadgeTone = 'danger' | 'warning' | 'success' | 'info' | 'neutral';

export type DetailBadge = { label: string; tone: BadgeTone };

export type DetailRow = {
  label: string;
  value: string | number | null | undefined;
  /** 'phone' rows are tap-to-call. */
  kind?: 'text' | 'phone';
};

export type DetailLocation = {
  latitude?: number;
  longitude?: number;
  label?: string;
};

export type DetailContent = {
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  badges?: DetailBadge[];
  images?: string[];
  descriptionLabel?: string;
  description?: string;
  rows?: DetailRow[];
  location?: DetailLocation;
  note?: { label: string; text: string };
};

const TONES: Record<BadgeTone, { bg: string; fg: string }> = {
  danger: { bg: colors.dangerBg, fg: '#B91C1C' },
  warning: { bg: colors.warningBg, fg: '#B45309' },
  success: { bg: colors.successBg, fg: '#047857' },
  info: { bg: colors.infoBg, fg: colors.primary },
  neutral: { bg: '#F3F4F6', fg: colors.textSecondary },
};

/** Maps a report/alert status or severity to a badge colour. */
export function toneFor(value: string | undefined): BadgeTone {
  switch ((value ?? '').toLowerCase()) {
    case 'critical':
    case 'high':
    case 'rejected':
    case 'stolen':
    case 'active':
      return 'danger';
    case 'medium':
    case 'pending':
      return 'warning';
    case 'resolved':
    case 'approved':
    case 'recovered':
    case 'found':
    case 'closed':
      return 'success';
    case 'investigating':
    case 'in_progress':
    case 'low':
      return 'info';
    default:
      return 'neutral';
  }
}

/** "in_progress" -> "In progress" */
export function humanize(value: string | undefined): string {
  if (!value) return '';
  const words = value.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatDateTime(ms: number | undefined): string | undefined {
  if (ms === undefined) return undefined;
  return new Date(ms).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function openMaps(location: DetailLocation) {
  const { latitude, longitude, label } = location;
  if (latitude === undefined || longitude === undefined) {
    if (label) {
      void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(label)}`);
    }
    return;
  }
  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?ll=${latitude},${longitude}&q=${encodeURIComponent(label ?? 'Location')}`
      : `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
  void Linking.openURL(url);
}

export function DetailSheet({
  content,
  onClose,
}: {
  content: DetailContent | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const rows = (content?.rows ?? []).filter(
    (row) => row.value !== undefined && row.value !== null && String(row.value).trim() !== '',
  );
  const location = content?.location;
  const hasCoordinates = location?.latitude !== undefined && location?.longitude !== undefined;

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={content !== null}>
      <View style={styles.backdrop}>
        <Pressable accessibilityLabel="Close details" onPress={onClose} style={StyleSheet.absoluteFill} />
        {content ? (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.base }]}>
            <View style={styles.handle} />
            <View style={styles.header}>
              {content.icon ? (
                <View style={styles.headerIcon}>
                  <Ionicons color={colors.primary} name={content.icon} size={22} />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{content.title}</Text>
                {content.subtitle ? <Text style={styles.subtitle}>{content.subtitle}</Text> : null}
              </View>
              <Pressable accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={styles.closeBtn}>
                <Ionicons color={colors.textSecondary} name="close" size={22} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
              {content.badges && content.badges.length > 0 ? (
                <View style={styles.badges}>
                  {content.badges.map((badge) => (
                    <View
                      key={badge.label}
                      style={[styles.badge, { backgroundColor: TONES[badge.tone].bg }]}
                    >
                      <Text style={[styles.badgeText, { color: TONES[badge.tone].fg }]}>{badge.label}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {content.images && content.images.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.images}>
                  {content.images.map((uri) => (
                    <Pressable key={uri} onPress={() => void Linking.openURL(uri)}>
                      <Image alt="Attached photo" source={{ uri }} style={styles.image} />
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}

              {content.description ? (
                <>
                  <Text style={styles.sectionLabel}>{content.descriptionLabel ?? 'Details'}</Text>
                  <View style={styles.card}>
                    <Text style={styles.description}>{content.description}</Text>
                  </View>
                </>
              ) : null}

              {rows.length > 0 ? (
                <>
                  <Text style={styles.sectionLabel}>Information</Text>
                  <View style={styles.card}>
                    {rows.map((row, index) => (
                      <View
                        key={row.label}
                        style={[styles.row, index < rows.length - 1 ? styles.rowDivider : null]}
                      >
                        <Text style={styles.rowLabel}>{row.label}</Text>
                        {row.kind === 'phone' ? (
                          <Pressable
                            onPress={() => void Linking.openURL(`tel:${String(row.value).replace(/\s+/g, '')}`)}
                            style={styles.rowValueWrap}
                          >
                            <Text style={[styles.rowValue, styles.link]}>{String(row.value)}</Text>
                          </Pressable>
                        ) : (
                          <View style={styles.rowValueWrap}>
                            <Text style={styles.rowValue}>{String(row.value)}</Text>
                          </View>
                        )}
                      </View>
                    ))}
                  </View>
                </>
              ) : null}

              {location && (hasCoordinates || location.label) ? (
                <>
                  <Text style={styles.sectionLabel}>Location</Text>
                  <Pressable onPress={() => openMaps(location)} style={[styles.card, styles.locationCard]}>
                    <Ionicons color={colors.primary} name="location" size={22} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowValue}>{location.label ?? 'Pinned location'}</Text>
                      {hasCoordinates ? (
                        <Text style={styles.coords}>
                          {location.latitude!.toFixed(5)}, {location.longitude!.toFixed(5)}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.link}>Open in Maps</Text>
                  </Pressable>
                </>
              ) : null}

              {content.note ? (
                <>
                  <Text style={styles.sectionLabel}>{content.note.label}</Text>
                  <View style={[styles.card, styles.noteCard]}>
                    <Text style={styles.description}>{content.note.text}</Text>
                  </View>
                </>
              ) : null}
            </ScrollView>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: spacing.sm,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  title: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.textPrimary },
  subtitle: { marginTop: 2, fontSize: fontSizes.sm, color: colors.textSecondary },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSecondary,
  },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.base, paddingBottom: spacing.lg },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  badge: { paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: radii.full },
  badgeText: { fontSize: fontSizes.xs, fontWeight: '700' },
  images: { marginBottom: spacing.md },
  image: {
    width: 150,
    height: 150,
    borderRadius: 14,
    marginRight: spacing.sm,
    backgroundColor: colors.surfaceSecondary,
  },
  sectionLabel: {
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    fontSize: fontSizes.xs,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.surface,
    padding: spacing.md,
  },
  description: { fontSize: fontSizes.base, lineHeight: 22, color: colors.textPrimary },
  row: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  rowLabel: { width: 110, fontSize: fontSizes.sm, color: colors.textSecondary },
  rowValueWrap: { flex: 1 },
  rowValue: { fontSize: fontSizes.sm, fontWeight: '600', color: colors.textPrimary },
  link: { color: colors.textLink, fontWeight: '700', fontSize: fontSizes.sm },
  locationCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  coords: { marginTop: 2, fontSize: fontSizes.xs, color: colors.textSecondary },
  noteCard: { backgroundColor: colors.primaryLight, borderColor: colors.blue200 },
});
