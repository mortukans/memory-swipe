// Hermes on iOS ships Intl.DateTimeFormat/NumberFormat but not Intl.PluralRules.
// i18next needs it to choose the right plural form per language (Slavic few/many,
// Arabic's six forms, Latvian's zero, ...). These polyfills are no-ops where the
// native API already exists. Locale-data is loaded for every shipped language.
import '@formatjs/intl-getcanonicallocales/polyfill.js';
import '@formatjs/intl-locale/polyfill.js';
import '@formatjs/intl-pluralrules/polyfill.js';
import '@formatjs/intl-pluralrules/locale-data/ar.js';
import '@formatjs/intl-pluralrules/locale-data/bg.js';
import '@formatjs/intl-pluralrules/locale-data/ca.js';
import '@formatjs/intl-pluralrules/locale-data/cs.js';
import '@formatjs/intl-pluralrules/locale-data/da.js';
import '@formatjs/intl-pluralrules/locale-data/de.js';
import '@formatjs/intl-pluralrules/locale-data/el.js';
import '@formatjs/intl-pluralrules/locale-data/en.js';
import '@formatjs/intl-pluralrules/locale-data/es.js';
import '@formatjs/intl-pluralrules/locale-data/fa.js';
import '@formatjs/intl-pluralrules/locale-data/fi.js';
import '@formatjs/intl-pluralrules/locale-data/fil.js';
import '@formatjs/intl-pluralrules/locale-data/fr.js';
import '@formatjs/intl-pluralrules/locale-data/he.js';
import '@formatjs/intl-pluralrules/locale-data/hi.js';
import '@formatjs/intl-pluralrules/locale-data/hr.js';
import '@formatjs/intl-pluralrules/locale-data/hu.js';
import '@formatjs/intl-pluralrules/locale-data/id.js';
import '@formatjs/intl-pluralrules/locale-data/it.js';
import '@formatjs/intl-pluralrules/locale-data/ja.js';
import '@formatjs/intl-pluralrules/locale-data/ko.js';
import '@formatjs/intl-pluralrules/locale-data/lv.js';
import '@formatjs/intl-pluralrules/locale-data/ms.js';
import '@formatjs/intl-pluralrules/locale-data/nb.js';
import '@formatjs/intl-pluralrules/locale-data/nl.js';
import '@formatjs/intl-pluralrules/locale-data/pl.js';
import '@formatjs/intl-pluralrules/locale-data/pt.js';
import '@formatjs/intl-pluralrules/locale-data/ro.js';
import '@formatjs/intl-pluralrules/locale-data/ru.js';
import '@formatjs/intl-pluralrules/locale-data/sk.js';
import '@formatjs/intl-pluralrules/locale-data/sv.js';
import '@formatjs/intl-pluralrules/locale-data/th.js';
import '@formatjs/intl-pluralrules/locale-data/tr.js';
import '@formatjs/intl-pluralrules/locale-data/uk.js';
import '@formatjs/intl-pluralrules/locale-data/vi.js';
import '@formatjs/intl-pluralrules/locale-data/zh.js';

import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { LanguageSetting } from '../storage';
import { LANGUAGE_CODES } from './languages';
import en from './locales/en.json';
import es from './locales/es.json';
import zh from './locales/zh.json';
import zhHant from './locales/zh-Hant.json';
import hi from './locales/hi.json';
import ar from './locales/ar.json';
import pt from './locales/pt.json';
import ru from './locales/ru.json';
import ja from './locales/ja.json';
import de from './locales/de.json';
import fr from './locales/fr.json';
import ko from './locales/ko.json';
import it from './locales/it.json';
import tr from './locales/tr.json';
import nl from './locales/nl.json';
import pl from './locales/pl.json';
import id from './locales/id.json';
import vi from './locales/vi.json';
import th from './locales/th.json';
import uk from './locales/uk.json';
import el from './locales/el.json';
import cs from './locales/cs.json';
import sv from './locales/sv.json';
import ro from './locales/ro.json';
import hu from './locales/hu.json';
import da from './locales/da.json';
import fi from './locales/fi.json';
import nb from './locales/nb.json';
import he from './locales/he.json';
import ms from './locales/ms.json';
import hr from './locales/hr.json';
import sk from './locales/sk.json';
import ca from './locales/ca.json';
import bg from './locales/bg.json';
import fa from './locales/fa.json';
import fil from './locales/fil.json';
import lv from './locales/lv.json';

const resources = {
  "en": { translation: en },
  "es": { translation: es },
  "zh": { translation: zh },
  "zh-Hant": { translation: zhHant },
  "hi": { translation: hi },
  "ar": { translation: ar },
  "pt": { translation: pt },
  "ru": { translation: ru },
  "ja": { translation: ja },
  "de": { translation: de },
  "fr": { translation: fr },
  "ko": { translation: ko },
  "it": { translation: it },
  "tr": { translation: tr },
  "nl": { translation: nl },
  "pl": { translation: pl },
  "id": { translation: id },
  "vi": { translation: vi },
  "th": { translation: th },
  "uk": { translation: uk },
  "el": { translation: el },
  "cs": { translation: cs },
  "sv": { translation: sv },
  "ro": { translation: ro },
  "hu": { translation: hu },
  "da": { translation: da },
  "fi": { translation: fi },
  "nb": { translation: nb },
  "he": { translation: he },
  "ms": { translation: ms },
  "hr": { translation: hr },
  "sk": { translation: sk },
  "ca": { translation: ca },
  "bg": { translation: bg },
  "fa": { translation: fa },
  "fil": { translation: fil },
  "lv": { translation: lv },
} as const;

export const SUPPORTED = LANGUAGE_CODES;

const SUPPORTED_SET = new Set<string>(LANGUAGE_CODES);

/** Map a device/BCP-47 tag to the closest shipped language code. */
function matchDeviceLanguage(tag: string | undefined, script: string | undefined, region: string | undefined): string {
  if (!tag) return 'en';
  const lower = tag.toLowerCase();
  // Chinese: Traditional for Hant script / TW-HK-MO regions, else Simplified.
  if (lower.startsWith('zh')) {
    const s = (script ?? '').toLowerCase();
    const r = (region ?? '').toUpperCase();
    if (s === 'hant' || lower.includes('hant') || ['TW', 'HK', 'MO'].includes(r)) return 'zh-Hant';
    return 'zh';
  }
  const base = lower.split('-')[0];
  if (base === 'nb' || base === 'nn' || base === 'no') return SUPPORTED_SET.has('nb') ? 'nb' : 'en';
  if (SUPPORTED_SET.has(base)) return base;
  return 'en';
}

/** Resolve the user's setting ('system' or a code) to a shipped language code. */
export function resolveLanguage(setting: LanguageSetting): string {
  if (setting && setting !== 'system' && SUPPORTED_SET.has(setting)) return setting;
  const loc = getLocales()?.[0];
  return matchDeviceLanguage(loc?.languageTag ?? loc?.languageCode ?? undefined, loc?.languageScriptCode ?? undefined, loc?.regionCode ?? undefined);
}

let started = false;

export function initI18n(setting: LanguageSetting): typeof i18n {
  if (!started) {
    started = true;
    void i18n.use(initReactI18next).init({
      resources,
      lng: resolveLanguage(setting),
      fallbackLng: 'en',
      interpolation: { escapeValue: false },
      returnNull: false,
    });
  } else {
    applyLanguage(setting);
  }
  return i18n;
}

export function applyLanguage(setting: LanguageSetting): void {
  const lng = resolveLanguage(setting);
  if (i18n.language !== lng) void i18n.changeLanguage(lng);
}

export default i18n;
