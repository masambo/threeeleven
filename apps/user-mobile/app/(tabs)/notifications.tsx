import { colors, fontSizes, radii, shadows, spacing } from '@/lib/theme';
import { api } from '@311-security/backend/convex/_generated/api';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Linking, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  DetailSheet,
  formatDateTime,
  humanize,
  type DetailContent,
} from '@/components/DetailSheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const PAGINATION = { paginationOpts: { cursor: null, numItems: 30 } } as const;

interface NotifMeta {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBg: string;
}

function getNotifMeta(type: string): NotifMeta {
  switch (type) {
    case 'alert_published':
      return { icon: 'warning-outline', iconColor: colors.warning, iconBg: colors.warningBg };
    case 'report_status_change':
      return { icon: 'checkmark-circle-outline', iconColor: colors.success, iconBg: colors.successBg };
    case 'emergency_acknowledged':
      return { icon: 'shield-checkmark-outline', iconColor: colors.primary, iconBg: colors.primaryLight };
    case 'missing_update':
      return { icon: 'person-outline', iconColor: '#8B5CF6', iconBg: '#EDE9FE' };
    case 'danger_zone_nearby':
    case 'crime_nearby':
      return { icon: 'location-outline', iconColor: colors.danger, iconBg: colors.dangerBg };
    case 'system':
    default:
      return { icon: 'information-circle-outline', iconColor: colors.info, iconBg: colors.infoBg };
  }
}

function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return '1d ago';
  return `${diffDays}d ago`;
}

export default function NotificationsScreen() {
  const notificationsResult = useQuery(api.notifications.mine, PAGINATION);
  const insets = useSafeAreaInsets();
  const items = notificationsResult?.page ?? [];

  const unreadCount = items.filter((n) => !n.isRead).length;
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);
  const [selected, setSelected] = useState<DetailContent | null>(null);

  const openNotification = (item: (typeof items)[number]) => {
    if (!item.isRead) {
      void markRead({ notificationId: item._id }).catch(() => undefined);
    }
    setSelected({
      title: item.title,
      subtitle: formatDateTime(item._creationTime),
      icon: getNotifMeta(item.type ?? 'system').icon,
      badges: [{ label: humanize(item.type), tone: 'info' }],
      descriptionLabel: 'Message',
      description: item.message,
    });
  };

  return (
    <SafeAreaView style={notifStyles.safe}>
      {/* ── Header ── */}
      <View style={[notifStyles.header, { paddingTop: insets.top + spacing.md }]}>
        <Text style={notifStyles.headerTitle}>Notifications</Text>
        <View style={notifStyles.headerActions}>
          {unreadCount > 0 ? (
            <Pressable
              accessibilityLabel="Mark all as read"
              hitSlop={8}
              onPress={() => void markAllRead({}).catch(() => undefined)}
            >
              <Text style={notifStyles.markAll}>Mark all read</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityLabel="Notification settings"
            hitSlop={8}
            onPress={() => void Linking.openSettings()}
          >
            <Ionicons color={colors.textInverse} name="settings-outline" size={22} />
          </Pressable>
        </View>
      </View>

      {unreadCount > 0 && (
        <View style={notifStyles.unreadBanner}>
          <Ionicons color={colors.primary} name="ellipse" size={8} />
          <Text style={notifStyles.unreadText}>
            {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''}
          </Text>
        </View>
      )}

      <ScrollView
        contentContainerStyle={[notifStyles.scrollContent, { paddingBottom: insets.bottom + spacing.xl }]}
        showsVerticalScrollIndicator={false}
      >
        {items.length === 0 ? (
          <View style={notifStyles.empty}>
            <Ionicons color={colors.textTertiary} name="notifications-off-outline" size={48} />
            <Text style={notifStyles.emptyTitle}>No notifications yet</Text>
            <Text style={notifStyles.emptyText}>
              You will be notified about safety alerts, report updates, and more.
            </Text>
          </View>
        ) : (
          items.map((item, index) => {
            const meta = getNotifMeta(item.type ?? 'system');
            const isLast = index === items.length - 1;

            return (
              <View key={item._id}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => openNotification(item)}
                  style={({ pressed }) => [notifStyles.item, pressed ? { opacity: 0.7 } : null]}
                >
                  <View style={[notifStyles.iconWrap, { backgroundColor: meta.iconBg }]}>
                    <Ionicons color={meta.iconColor} name={meta.icon} size={20} />
                  </View>

                  <View style={notifStyles.itemContent}>
                    <View style={notifStyles.itemTitleRow}>
                      <Text numberOfLines={1} style={notifStyles.itemTitle}>
                        {item.title}
                      </Text>
                      {!item.isRead && <View style={notifStyles.unreadDot} />}
                    </View>
                    <Text numberOfLines={2} style={notifStyles.itemMessage}>
                      {item.message}
                    </Text>
                    <Text style={notifStyles.itemTime}>
                      {formatRelativeTime(item._creationTime ?? Date.now())}
                    </Text>
                  </View>
                </Pressable>
                {!isLast && <View style={notifStyles.divider} />}
              </View>
            );
          })
        )}
      </ScrollView>
      <DetailSheet content={selected} onClose={() => setSelected(null)} />
    </SafeAreaView>
  );
}

const notifStyles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },

  header: {
    alignItems: 'center',
    backgroundColor: colors.primaryHeader,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: spacing.base,
    paddingHorizontal: spacing.base,
    paddingTop: spacing.lg,
  },
  headerTitle: { color: colors.textInverse, fontSize: fontSizes.lg, fontWeight: '700' },
  headerActions: { alignItems: 'center', flexDirection: 'row', gap: spacing.base },
  markAll: { color: colors.textInverse, fontSize: fontSizes.sm, fontWeight: '700' },

  unreadBanner: {
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
  },
  unreadText: { color: colors.primary, fontSize: fontSizes.sm, fontWeight: '600' },

  scrollContent: {
    backgroundColor: colors.surface,
    flexGrow: 1,
  },

  item: {
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.base,
  },
  iconWrap: {
    alignItems: 'center',
    borderRadius: radii.md,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  itemContent: { flex: 1, gap: 3 },
  itemTitleRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  itemTitle: {
    color: colors.textPrimary,
    flex: 1,
    fontSize: fontSizes.base,
    fontWeight: '700',
  },
  unreadDot: {
    backgroundColor: colors.primary,
    borderRadius: radii.full,
    height: 8,
    width: 8,
  },
  itemMessage: {
    color: colors.textSecondary,
    fontSize: fontSizes.sm,
    lineHeight: 18,
  },
  itemTime: { color: colors.textTertiary, fontSize: fontSizes.xs, marginTop: 2 },

  divider: {
    backgroundColor: colors.border,
    height: 1,
    marginLeft: spacing.base + 44 + spacing.md,
  },

  empty: {
    alignItems: 'center',
    flex: 1,
    gap: spacing.md,
    justifyContent: 'center',
    padding: spacing['2xl'],
    paddingTop: spacing['4xl'],
  },
  emptyTitle: { color: colors.textSecondary, fontSize: fontSizes.lg, fontWeight: '700' },
  emptyText: { color: colors.textTertiary, fontSize: fontSizes.base, lineHeight: 22, textAlign: 'center' },
});
