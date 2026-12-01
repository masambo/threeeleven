/**
 * The reports this user has sent (crime reports and missing/lost reports),
 * with their review status. Tapping one shows everything about it, including
 * any notes from the police or admin.
 */
import {
  DetailSheet,
  formatDateTime,
  humanize,
  toneFor,
  type DetailContent,
} from '@/components/DetailSheet';
import { colors, fontSizes, radii, shadows, spacing } from '@/lib/theme';
import { api } from '@311-security/backend/convex/_generated/api';
import type { Doc } from '@311-security/backend/convex/_generated/dataModel';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const LIST_ARGS = { paginationOpts: { cursor: null, numItems: 30 } } as const;

type Tab = 'crime' | 'missing';

const STATUS_HELP: Record<string, string> = {
  pending: 'Waiting for a responder to review your report.',
  investigating: 'A responder is looking into this.',
  resolved: 'This report has been resolved.',
  closed: 'This report is closed.',
  approved: 'Approved and published to the community.',
  rejected: 'Not published. See the notes from the reviewer.',
};

function crimeDetail(report: Doc<'crimeReports'>): DetailContent {
  return {
    title: report.title,
    subtitle: `Submitted ${formatDateTime(report._creationTime)}`,
    icon: 'document-text-outline',
    badges: [
      { label: humanize(report.status), tone: toneFor(report.status) },
      { label: `${humanize(report.severity)} severity`, tone: toneFor(report.severity) },
      ...(report.isAnonymous ? [{ label: 'Anonymous', tone: 'neutral' as const }] : []),
    ],
    images: report.evidenceUrls,
    descriptionLabel: 'What happened',
    description: report.description,
    rows: [
      { label: 'Type', value: humanize(report.crimeType) },
      { label: 'When', value: formatDateTime(report.incidentAt) },
      { label: 'Town', value: report.city },
      { label: 'Region', value: report.region },
      { label: 'Landmark', value: report.locationDescription },
      { label: 'Status', value: STATUS_HELP[report.status] ?? humanize(report.status) },
    ],
    location: {
      latitude: report.latitude,
      longitude: report.longitude,
      label: report.locationDescription ?? [report.city, report.region].filter(Boolean).join(', '),
    },
    note: report.resolutionNotes
      ? { label: 'Notes from the police', text: report.resolutionNotes }
      : undefined,
  };
}

function missingDetail(report: Doc<'missingReports'>): DetailContent {
  const isPerson = report.reportType === 'missing_person' || report.reportType === 'found_person';
  return {
    title: report.personName || report.itemName || report.title,
    subtitle: `Submitted ${formatDateTime(report._creationTime)}`,
    icon: isPerson ? 'person-circle-outline' : 'cube-outline',
    badges: [
      { label: humanize(report.status), tone: toneFor(report.status) },
      { label: humanize(report.reportType), tone: 'info' },
    ],
    images: report.photoUrls,
    descriptionLabel: 'Description',
    description: report.description,
    rows: [
      { label: 'Name', value: report.personName },
      { label: 'Age', value: report.age },
      { label: 'Item', value: report.itemName },
      { label: 'Category', value: report.itemCategory },
      { label: 'Serial', value: report.serialNumber },
      { label: 'Last seen', value: report.lastSeenLocation },
      { label: 'Seen on', value: formatDateTime(report.lastSeenAt) },
      { label: 'Region', value: report.region },
      { label: 'Contact', value: report.contactPhone, kind: 'phone' },
      { label: 'Status', value: STATUS_HELP[report.status] ?? humanize(report.status) },
    ],
    location: report.lastSeenLocation ? { label: report.lastSeenLocation } : undefined,
    note: report.adminNotes ? { label: 'Notes from the reviewer', text: report.adminNotes } : undefined,
  };
}

export default function MyReportsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('crime');
  const [selected, setSelected] = useState<DetailContent | null>(null);
  const crime = useQuery(api.crimeReports.mine, LIST_ARGS);
  const missing = useQuery(api.missingReports.mine, LIST_ARGS);

  const loading = tab === 'crime' ? crime === undefined : missing === undefined;
  const crimeItems = crime?.page ?? [];
  const missingItems = missing?.page ?? [];
  const isEmpty = tab === 'crime' ? crimeItems.length === 0 : missingItems.length === 0;

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Pressable accessibilityLabel="Back" hitSlop={10} onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons color={colors.textInverse} name="chevron-back" size={22} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>Your activity</Text>
          <Text style={styles.headerTitle}>My reports</Text>
        </View>
        <Pressable
          accessibilityLabel="New report"
          onPress={() => router.push('/(tabs)/report')}
          style={styles.newBtn}
        >
          <Ionicons color={colors.primary} name="add" size={18} />
          <Text style={styles.newBtnText}>New</Text>
        </Pressable>
      </View>

      <View style={styles.segment}>
        {(
          [
            { key: 'crime', label: 'Crime reports', count: crimeItems.length },
            { key: 'missing', label: 'Missing & lost', count: missingItems.length },
          ] as const
        ).map((option) => (
          <Pressable
            key={option.key}
            onPress={() => setTab(option.key)}
            style={[styles.segmentItem, tab === option.key ? styles.segmentActive : null]}
          >
            <Text style={[styles.segmentText, tab === option.key ? styles.segmentTextActive : null]}>
              {option.label}
              {option.count > 0 ? ` (${option.count})` : ''}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing['2xl'] }]}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: spacing['2xl'] }} />
        ) : isEmpty ? (
          <View style={styles.empty}>
            <Ionicons color={colors.textTertiary} name="document-text-outline" size={44} />
            <Text style={styles.emptyTitle}>No reports yet</Text>
            <Text style={styles.emptyText}>
              Reports you send appear here, with updates from responders.
            </Text>
          </View>
        ) : tab === 'crime' ? (
          crimeItems.map((report) => (
            <ReportCard
              date={report._creationTime}
              key={report._id}
              onPress={() => setSelected(crimeDetail(report))}
              status={report.status}
              subtitle={`${humanize(report.crimeType)} · ${report.city}`}
              title={report.title}
            />
          ))
        ) : (
          missingItems.map((report) => (
            <ReportCard
              date={report._creationTime}
              key={report._id}
              onPress={() => setSelected(missingDetail(report))}
              status={report.status}
              subtitle={humanize(report.reportType)}
              title={report.personName || report.itemName || report.title}
            />
          ))
        )}
      </ScrollView>

      <DetailSheet content={selected} onClose={() => setSelected(null)} />
    </View>
  );
}

function ReportCard({
  date,
  onPress,
  status,
  subtitle,
  title,
}: {
  date: number;
  onPress: () => void;
  status: string;
  subtitle: string;
  title: string;
}) {
  const tone = toneFor(status);
  const toneColor =
    tone === 'danger'
      ? colors.danger
      : tone === 'warning'
        ? colors.warning
        : tone === 'success'
          ? colors.success
          : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed ? { opacity: 0.85 } : null]}
    >
      <View style={[styles.statusBar, { backgroundColor: toneColor }]} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={1} style={styles.cardTitle}>
          {title}
        </Text>
        <Text numberOfLines={1} style={styles.cardMeta}>
          {subtitle}
        </Text>
        <View style={styles.cardFooter}>
          <View style={[styles.statusPill, { borderColor: toneColor }]}>
            <Text style={[styles.statusText, { color: toneColor }]}>{humanize(status)}</Text>
          </View>
          <Text style={styles.cardDate}>{formatDateTime(date)}</Text>
        </View>
      </View>
      <Ionicons color={colors.textTertiary} name="chevron-forward" size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#EEF4FF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primaryHeader,
    paddingHorizontal: spacing.base,
    paddingBottom: spacing.lg,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  eyebrow: {
    color: colors.blue200,
    fontSize: fontSizes.xs,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  headerTitle: { color: colors.textInverse, fontSize: fontSizes.xl, fontWeight: '800' },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
  },
  newBtnText: { color: colors.primary, fontSize: fontSizes.sm, fontWeight: '700' },
  segment: {
    flexDirection: 'row',
    margin: spacing.base,
    padding: 4,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    ...shadows.sm,
  },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radii.md },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textSecondary },
  segmentTextActive: { color: colors.textInverse },
  list: { paddingHorizontal: spacing.base, gap: spacing.md },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.base,
    overflow: 'hidden',
    ...shadows.sm,
  },
  statusBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  cardTitle: { fontSize: fontSizes.md, fontWeight: '700', color: colors.textPrimary },
  cardMeta: { fontSize: fontSizes.sm, color: colors.textSecondary },
  cardFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 4 },
  statusPill: { borderWidth: 1, borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  statusText: { fontSize: fontSizes.xs, fontWeight: '700' },
  cardDate: { fontSize: fontSizes.xs, color: colors.textTertiary },
  empty: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing['3xl'], paddingHorizontal: spacing.xl },
  emptyTitle: { fontSize: fontSizes.md, fontWeight: '700', color: colors.textPrimary },
  emptyText: { fontSize: fontSizes.sm, color: colors.textSecondary, textAlign: 'center' },
});
