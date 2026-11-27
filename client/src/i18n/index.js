import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en';
import ar from './ar';
import fr from './fr';
import * as extra from './extra';
import api from '../config/apiClient';
import mobileApi, { MOBILE_TOKEN_KEY } from '../config/mobileApi';

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'ar', label: 'العربية' },
];
const KEY = 'mediqueue_lang';
const known = (l) => LANGUAGES.some((x) => x.code === l);
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

// Merge the extra strings into each group (nav, common, …) of the base files.
const merge = (base, add) => Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(add)])].map((k) => [k, { ...base[k], ...add[k] }]));
const resources = {
  en: { translation: merge(en, extra.en) },
  fr: { translation: merge(fr, extra.fr) },
  ar: { translation: merge(ar, extra.ar) },
};

const saved = read(KEY);
const initial = known(saved) ? saved : known(navigator.language?.slice(0, 2)) ? navigator.language.slice(0, 2) : 'en';

i18n.use(initReactI18next).init({
  resources,
  lng: initial,
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes values
});

// <html lang/dir> follow the language everywhere (Arabic = right-to-left); the choice is remembered on this device.
function applyDocument(lng) {
  document.documentElement.lang = lng;
  document.documentElement.dir = lng === 'ar' ? 'rtl' : 'ltr';
  try { localStorage.setItem(KEY, lng); } catch { /* storage unavailable */ }
}
applyDocument(initial);
i18n.on('languageChanged', applyDocument);

/** The user picked a language: switch now and remember it on the server for their account / patient app. */
export function setLanguage(lng) {
  if (!known(lng)) return;
  i18n.changeLanguage(lng);
  if (read('mediqueue_token')) api.patch('/auth/lang', { lang: lng }).catch(() => {});
  if (read(MOBILE_TOKEN_KEY)) mobileApi.put('/mobile/lang', { lang: lng }).catch(() => {});
}

/** After login / session restore: the account's saved language wins; a default 'en' account adopts this device's choice. */
export function applyUserLang(serverLang) {
  const local = read(KEY);
  if (serverLang === 'en' && known(local) && local !== 'en') api.patch('/auth/lang', { lang: local }).catch(() => {});
  else if (known(serverLang) && serverLang !== i18n.language) i18n.changeLanguage(serverLang);
}

export default i18n;
