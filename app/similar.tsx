import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ActivityIndicator, FlatList, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { defaultKeepIds, type SimilarGroup } from '../src/similar/core';
import { useLibrary } from '../src/state/library';
import { useQueue } from '../src/state/queue';
import { useSettings } from '../src/state/settings';
import { useSimilar } from '../src/state/similar';
import { Callout } from '../src/ui/components/Callout';
import { PrimaryButton } from '../src/ui/components/PrimaryButton';
import { Screen } from '../src/ui/components/Screen';
import { T } from '../src/ui/components/Text';
import { TopBar } from '../src/ui/components/TopBar';
import { dateLabel } from '../src/ui/format';
import { haptic } from '../src/ui/haptics';
import { useTheme } from '../src/ui/theme';
import { useThumbs } from '../src/ui/useThumbs';

function announce(text: string) {
  try {
    AccessibilityInfo.announceForAccessibility(text);
  } catch {
    /* web */
  }
}

/**
 * Duplicates & similar shots. Each group suggests one photo to keep (a Favorite, else
 * the sharpest/largest, else the newest). Tap photos to change what stays. "Set aside"
 * moves the rest into Review — nothing is deleted here.
 */
export default function Similar() {
  const { t } = useTranslation();
  const status = useSimilar((s) => s.status);
  const done = useSimilar((s) => s.done);
  const total = useSimilar((s) => s.total);
  const groups = useSimilar((s) => s.groups);
  const scan = useSimilar((s) => s.scan);
  const prune = useSimilar((s) => s.prune);
  const libraryItems = useLibrary((s) => s.items);
  const loadQueue = useQueue((s) => s.load);
  const [banner, setBanner] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (useSimilar.getState().status === 'idle') void scan();
      else void prune();
    }, [scan, prune]),
  );
  // Photos deleted elsewhere while this list is open (or set aside in the meantime) leave it.
  useEffect(() => {
    void prune();
  }, [libraryItems, prune]);

  const scanning = status === 'scanning';
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <Screen>
      <TopBar eyebrow={t('similar.eyebrow')} backLabel={t('action.back')} />
      <FlatList
        data={groups}
        keyExtractor={(g) => g.id}
        contentContainerStyle={{ paddingBottom: 40, gap: 14 }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={4}
        windowSize={5}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 6 }}>
            <T variant="title" accessibilityRole="header">
              {t('similar.title')}
            </T>
            <T variant="body" tone="secondary">
              {t('similar.body')}
            </T>
            {banner ? <Callout>{banner}</Callout> : null}
            {/* Live progress while scanning; results below populate as groups are found. */}
            {scanning ? (
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: groups.length > 0 ? 4 : 32, justifyContent: groups.length > 0 ? 'flex-start' : 'center' }}
                accessibilityLiveRegion="polite"
              >
                <ActivityIndicator />
                <T variant="meta" tone="secondary">
                  {total > 0 ? t('similar.scanning', { done, total, pct }) : t('similar.preparing')}
                </T>
              </View>
            ) : null}
            {groups.length > 0 ? (
              <T variant="eyebrow" tone="secondary" style={{ marginTop: 6 }}>
                {t('similar.found', { count: groups.length })}
              </T>
            ) : status === 'done' ? (
              <Callout title={t('similar.noneTitle')}>{t('similar.noneBody')}</Callout>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <GroupCard
            group={item}
            onResolved={(n) => {
              if (n === null) return;
              const msg = t('similar.setAside', { count: n });
              setBanner(msg);
              announce(msg);
              void loadQueue();
            }}
          />
        )}
        ListFooterComponent={
          !scanning && status === 'done' ? (
            <View style={{ marginTop: 18, gap: 8 }}>
              <PrimaryButton label={t('similar.openReview')} variant="ghost" arrow={false} onPress={() => router.navigate('/review')} />
              <PrimaryButton label={t('similar.rescan')} variant="ghost" arrow={false} onPress={() => void scan()} />
            </View>
          ) : null
        }
      />
    </Screen>
  );
}

function GroupCard({ group, onResolved }: { group: SimilarGroup; onResolved: (setAside: number | null) => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const hapticsOn = useSettings((s) => s.settings.haptics);
  const resolve = useSimilar((s) => s.resolve);
  const dismiss = useSimilar((s) => s.dismiss);
  const thumbs = useThumbs(group.items, group.items.length);
  const includeFavorites = useSettings((s) => s.settings.includeFavorites);
  const defaultKeep = defaultKeepIds(group, includeFavorites).join('|');
  const [keep, setKeep] = useState<Set<string>>(() => new Set(defaultKeep.split('|')));
  const [busy, setBusy] = useState(false);
  useEffect(() => setKeep(new Set(defaultKeep.split('|'))), [defaultKeep]);

  const size = Math.min(132, Math.floor((width - 40 - 24) / 2.4));
  const toRemove = group.items.length - keep.size;

  const toggle = (id: string) => {
    haptic('select', hapticsOn);
    setKeep((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size > 1) next.delete(id); // always keep at least one
      } else next.add(id);
      return next;
    });
  };

  // Swipe this group one photo at a time in the familiar deck. Decisions persist to
  // Review just like any session; we drop the card from the triage list so it isn't
  // also resolved by the buttons.
  const openSwipe = () => {
    haptic('select', hapticsOn);
    const title = group.kind === 'duplicate' ? t('similar.duplicates', { count: group.items.length }) : t('similar.similar', { count: group.items.length });
    dismiss(group.id);
    router.push({ pathname: '/swipe', params: { kind: 'similar-group', key: group.id, title } });
  };

  // Three equal-width actions share one base; colour carries the hierarchy, not size.
  const actionBtn = {
    flex: 1,
    minHeight: theme.targets.cta,
    borderRadius: theme.radius.button,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
  };
  const outlineBtn = { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.line };

  return (
    <View style={{ backgroundColor: theme.colors.surface, borderRadius: theme.radius.tile, borderWidth: 1, borderColor: theme.colors.line, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <T variant="label">{group.kind === 'duplicate' ? t('similar.duplicates', { count: group.items.length }) : t('similar.similar', { count: group.items.length })}</T>
        <T variant="meta" tone="secondary">
          {dateLabel(i18n.language, group.items[0].creationTime)}
        </T>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {group.items.map((it, idx) => {
          const kept = keep.has(it.id);
          const uri = thumbs[it.id] ?? it.id;
          return (
            <Pressable
              key={it.id}
              onPress={() => toggle(it.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: kept }}
              accessibilityLabel={`${t('a11y.photo')}, ${t('a11y.indexOf', { index: idx + 1, total: group.items.length })}, ${kept ? t('similar.keepState') : t('similar.asideState')}`}
              accessibilityHint={t('similar.tileHint')}
              style={{ width: size, gap: 6 }}
            >
              <View
                style={{
                  width: size,
                  height: size * 1.25,
                  borderRadius: 10,
                  overflow: 'hidden',
                  backgroundColor: theme.colors.imageBg,
                  borderWidth: 3,
                  borderColor: kept ? theme.colors.accent : 'transparent',
                }}
                accessibilityIgnoresInvertColors
              >
                <Image source={{ uri }} style={{ flex: 1, opacity: kept ? 1 : 0.55 }} contentFit="cover" recyclingKey={it.id} />
                <View
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: kept ? theme.colors.accent : theme.colors.removeTint,
                  }}
                >
                  <Ionicons name={kept ? 'checkmark' : 'remove'} size={16} color={kept ? theme.colors.ink : theme.colors.removeIcon} />
                </View>
                {it.isFavorite ? (
                  <View style={{ position: 'absolute', bottom: 6, left: 6 }}>
                    <Ionicons name="heart" size={16} color="#FFFFFF" />
                  </View>
                ) : null}
              </View>
              <T variant="meta" tone="secondary" style={{ fontSize: 11, textAlign: 'center' }} numberOfLines={1}>
                {it.id === group.bestId ? t('similar.best') : kept ? t('similar.keepState') : t('similar.asideState')}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          onPress={() => {
            setBusy(true);
            void resolve(group.id, [...keep])
              .then((n) => onResolved(n))
              .finally(() => setBusy(false));
          }}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={toRemove > 0 ? t('similar.setAsideBtn', { count: toRemove }) : t('similar.keepAllBtn')}
          accessibilityState={{ disabled: busy, busy }}
          style={({ pressed }) => [
            actionBtn,
            { backgroundColor: toRemove > 0 ? theme.colors.text : theme.colors.accent, opacity: busy ? 0.6 : pressed ? 0.92 : 1, transform: [{ scale: pressed && !busy ? 0.98 : 1 }] },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={toRemove > 0 ? theme.colors.bg : theme.colors.ink} />
          ) : (
            <T variant="label" numberOfLines={2} style={{ color: toRemove > 0 ? theme.colors.bg : theme.colors.ink, textAlign: 'center' }}>
              {toRemove > 0 ? t('similar.setAsideBtn', { count: toRemove }) : t('similar.keepAllBtn')}
            </T>
          )}
        </Pressable>
        <Pressable
          onPress={openSwipe}
          accessibilityRole="button"
          accessibilityLabel={t('similar.sortBtn')}
          accessibilityHint={t('similar.sortHint')}
          style={({ pressed }) => [actionBtn, outlineBtn, { opacity: pressed ? 0.92 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
        >
          <Ionicons name="swap-horizontal" size={18} color={theme.colors.text} />
          <T variant="label" numberOfLines={2} style={{ color: theme.colors.text, textAlign: 'center', flexShrink: 1 }}>
            {t('similar.sortBtn')}
          </T>
        </Pressable>
        <Pressable
          onPress={() => dismiss(group.id)}
          accessibilityRole="button"
          accessibilityLabel={t('similar.skip')}
          style={({ pressed }) => [actionBtn, outlineBtn, { opacity: pressed ? 0.92 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
        >
          <T variant="label" tone="secondary" numberOfLines={2} style={{ textAlign: 'center' }}>
            {t('similar.skip')}
          </T>
        </Pressable>
      </View>
    </View>
  );
}
