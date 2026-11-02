import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

// All server translations live under one i18next language; the actual language is the backend language id in the
// `translation` slice
const LANGUAGE = 'en';
const NAMESPACE = 'translation';

const i18n = createInstance();

i18n.use(initReactI18next).init({
  lng: LANGUAGE,
  fallbackLng: LANGUAGE,
  resources: {},
  // Server keys contain dots ('menu.user.profile') and are not nested paths
  keySeparator: false,
  nsSeparator: false,
  interpolation: {
    // Backend strings use `${name}` placeholders
    prefix: '${',
    suffix: '}',
    // React already escapes rendered text
    escapeValue: false,
  },
  react: {
    bindI18nStore: 'added removed',
  },
});

// Replaces all messages, so keys missing from a newly selected language don't keep the old language's text
export function setTranslations(messages: Record<string, string>) {
  if (i18n.hasResourceBundle(LANGUAGE, NAMESPACE)) {
    i18n.removeResourceBundle(LANGUAGE, NAMESPACE);
  }

  i18n.addResourceBundle(LANGUAGE, NAMESPACE, messages);
}

export default i18n;
