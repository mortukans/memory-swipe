import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import { LANGUAGES } from '../src/i18n/languages';
import { useSettings } from '../src/state/settings';
import { Screen } from '../src/ui/components/Screen';
import { T } from '../src/ui/components/Text';
import { TopBar } from '../src/ui/components/TopBar';
import { haptic } from '../src/ui/haptics';
import { useTheme } from '../src/ui/theme';

type Row = { code: string; native: string; english: string; rtl?: boolean };

/** Full-screen language picker: System plus every shipped language, searchable. */
export default function LanguageScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const current = useSettings((s) => s.settings.language);
  const update = useSettings((s) => s.update);
  const hapticsOn = useSettings((s) => s.settings.haptics);
  const [query, setQuery] = useState('');

  const rows: Row[] = useMemo(() => {
    const all: Row[] = [{ code: 'system', native: t('settings.system'), english: t('settings.systemHint') }, ...LANGUAGES];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((r) => r.native.toLowerCase().includes(q) || r.english.toLowerCase().includes(q) || r.code.toLowerCase().includes(q));
  }, [query, t]);

  const choose = (code: string) => {
    haptic('select', hapticsOn);
    void update({ language: code });
    router.back();
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: theme.spacing.page }}>
        <TopBar eyebrow={t('settings.language')} backLabel={t('action.back')} />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: theme.colors.tile,
            borderRadius: theme.radius.callout,
            paddingHorizontal: 14,
            minHeight: 44,
            marginBottom: 8,
          }}
        >
          <Ionicons name="search" size={16} color={theme.colors.secondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('settings.searchLanguages')}
            placeholderTextColor={theme.colors.secondary}
            style={{ flex: 1, color: theme.colors.text, fontSize: 16, paddingVertical: 10 }}
            autoCorrect={false}
            accessibilityLabel={t('settings.searchLanguages')}
          />
        </View>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.code}
        contentContainerStyle={{ paddingHorizontal: theme.spacing.page, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const selected = current === item.code;
          return (
            <Pressable
              onPress={() => choose(item.code)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={item.code === 'system' ? item.native : `${item.native}, ${item.english}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                minHeight: 56,
                paddingVertical: 10,
                opacity: pressed ? 0.6 : 1,
                borderBottomWidth: 1,
                borderBottomColor: theme.colors.line,
              })}
            >
              <View style={{ flex: 1 }}>
                <T variant="body" style={{ fontSize: 17, writingDirection: item.rtl ? 'rtl' : undefined }}>
                  {item.native}
                </T>
                {item.code !== 'system' && item.english !== item.native ? (
                  <T variant="meta" tone="secondary" style={{ marginTop: 2 }}>
                    {item.english}
                  </T>
                ) : null}
              </View>
              {selected ? <Ionicons name="checkmark" size={22} color={theme.colors.text} /> : null}
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}
