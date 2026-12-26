import { createContext, use, useEffect, useState } from 'react';
import en from './en.js';
import sk from './sk.js';

const TEXTS = { en, sk };
const STORAGE_KEY = 'quizzer-language';
const I18nContext = createContext(null);

const savedLanguage = () => (localStorage.getItem(STORAGE_KEY) === 'sk' ? 'sk' : 'en');

export function I18nProvider({ children }) {
  const [lang, setState] = useState(savedLanguage);

  // Screen readers and the browser's translator need to know the language.
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const setLang = (next) => {
    localStorage.setItem(STORAGE_KEY, next);
    setState(next);
  };
  /** t('votes', { count: 3 }) -> "Votes: 3" */
  const t = (key, params = {}) => (TEXTS[lang][key] ?? key).replace(/\{(\w+)\}/g, (hole, name) => params[name] ?? hole);

  return <I18nContext value={{ lang, setLang, t }}>{children}</I18nContext>;
}

export const useI18n = () => use(I18nContext);
