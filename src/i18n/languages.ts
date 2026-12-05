export interface LanguageInfo {
  /** i18next resource key and the app's stored language setting value. */
  code: string;
  /** Endonym shown in the picker. */
  native: string;
  /** English name (for accessibility and search). */
  english: string;
  /** Right-to-left script. We keep the layout LTR but the text renders RTL. */
  rtl: boolean;
  /** App Store Connect localization code, or null when Apple has no store locale for it. */
  appStore: string | null;
  /** iOS/CFBundle localization code (for Info.plist .lproj and the Languages list). */
  ios: string;
}

/** Every language the app ships (37). English is the source and fallback. */
export const LANGUAGES: readonly LanguageInfo[] = [
  { code: "en", native: "English", english: "English", rtl: false, appStore: "en-US", ios: "en" },
  { code: "es", native: "Espa\u00f1ol", english: "Spanish", rtl: false, appStore: "es-ES", ios: "es" },
  { code: "zh", native: "\u7b80\u4f53\u4e2d\u6587", english: "Chinese (Simplified)", rtl: false, appStore: "zh-Hans", ios: "zh-Hans" },
  { code: "zh-Hant", native: "\u7e41\u9ad4\u4e2d\u6587", english: "Chinese (Traditional)", rtl: false, appStore: "zh-Hant", ios: "zh-Hant" },
  { code: "hi", native: "\u0939\u093f\u0928\u094d\u0926\u0940", english: "Hindi", rtl: false, appStore: "hi", ios: "hi" },
  { code: "ar", native: "\u0627\u0644\u0639\u0631\u0628\u064a\u0629", english: "Arabic", rtl: true, appStore: "ar", ios: "ar" },
  { code: "pt", native: "Portugu\u00eas", english: "Portuguese", rtl: false, appStore: "pt-BR", ios: "pt-BR" },
  { code: "ru", native: "\u0420\u0443\u0441\u0441\u043a\u0438\u0439", english: "Russian", rtl: false, appStore: "ru", ios: "ru" },
  { code: "ja", native: "\u65e5\u672c\u8a9e", english: "Japanese", rtl: false, appStore: "ja", ios: "ja" },
  { code: "de", native: "Deutsch", english: "German", rtl: false, appStore: "de-DE", ios: "de" },
  { code: "fr", native: "Fran\u00e7ais", english: "French", rtl: false, appStore: "fr-FR", ios: "fr" },
  { code: "ko", native: "\ud55c\uad6d\uc5b4", english: "Korean", rtl: false, appStore: "ko", ios: "ko" },
  { code: "it", native: "Italiano", english: "Italian", rtl: false, appStore: "it", ios: "it" },
  { code: "tr", native: "T\u00fcrk\u00e7e", english: "Turkish", rtl: false, appStore: "tr", ios: "tr" },
  { code: "nl", native: "Nederlands", english: "Dutch", rtl: false, appStore: "nl-NL", ios: "nl" },
  { code: "pl", native: "Polski", english: "Polish", rtl: false, appStore: "pl", ios: "pl" },
  { code: "id", native: "Bahasa Indonesia", english: "Indonesian", rtl: false, appStore: "id", ios: "id" },
  { code: "vi", native: "Ti\u1ebfng Vi\u1ec7t", english: "Vietnamese", rtl: false, appStore: "vi", ios: "vi" },
  { code: "th", native: "\u0e44\u0e17\u0e22", english: "Thai", rtl: false, appStore: "th", ios: "th" },
  { code: "uk", native: "\u0423\u043a\u0440\u0430\u0457\u043d\u0441\u044c\u043a\u0430", english: "Ukrainian", rtl: false, appStore: "uk", ios: "uk" },
  { code: "el", native: "\u0395\u03bb\u03bb\u03b7\u03bd\u03b9\u03ba\u03ac", english: "Greek", rtl: false, appStore: "el", ios: "el" },
  { code: "cs", native: "\u010ce\u0161tina", english: "Czech", rtl: false, appStore: "cs", ios: "cs" },
  { code: "sv", native: "Svenska", english: "Swedish", rtl: false, appStore: "sv", ios: "sv" },
  { code: "ro", native: "Rom\u00e2n\u0103", english: "Romanian", rtl: false, appStore: "ro", ios: "ro" },
  { code: "hu", native: "Magyar", english: "Hungarian", rtl: false, appStore: "hu", ios: "hu" },
  { code: "da", native: "Dansk", english: "Danish", rtl: false, appStore: "da", ios: "da" },
  { code: "fi", native: "Suomi", english: "Finnish", rtl: false, appStore: "fi", ios: "fi" },
  { code: "nb", native: "Norsk", english: "Norwegian", rtl: false, appStore: "no", ios: "nb" },
  { code: "he", native: "\u05e2\u05d1\u05e8\u05d9\u05ea", english: "Hebrew", rtl: true, appStore: "he", ios: "he" },
  { code: "ms", native: "Bahasa Melayu", english: "Malay", rtl: false, appStore: "ms", ios: "ms" },
  { code: "hr", native: "Hrvatski", english: "Croatian", rtl: false, appStore: "hr", ios: "hr" },
  { code: "sk", native: "Sloven\u010dina", english: "Slovak", rtl: false, appStore: "sk", ios: "sk" },
  { code: "ca", native: "Catal\u00e0", english: "Catalan", rtl: false, appStore: "ca", ios: "ca" },
  { code: "bg", native: "\u0411\u044a\u043b\u0433\u0430\u0440\u0441\u043a\u0438", english: "Bulgarian", rtl: false, appStore: null, ios: "bg" },
  { code: "fa", native: "\u0641\u0627\u0631\u0633\u06cc", english: "Persian", rtl: true, appStore: null, ios: "fa" },
  { code: "fil", native: "Filipino", english: "Filipino", rtl: false, appStore: null, ios: "fil" },
  { code: "lv", native: "Latvie\u0161u", english: "Latvian", rtl: false, appStore: null, ios: "lv" }
];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code);
export const RTL_CODES = new Set(LANGUAGES.filter((l) => l.rtl).map((l) => l.code));
