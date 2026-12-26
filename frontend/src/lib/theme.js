import { useSyncExternalStore } from 'react';

// public/theme.js sets the first value before the page is painted, so nothing flashes.
const KEY = 'quizzer-theme';
const listeners = new Set();
const current = () => document.documentElement.dataset.theme || localStorage.getItem(KEY) || 'light';

function setTheme(next) {
  document.documentElement.dataset.theme = next;
  localStorage.setItem(KEY, next);
  listeners.forEach((listener) => listener());
}
function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useTheme = () => ({ theme: useSyncExternalStore(subscribe, current), setTheme });
