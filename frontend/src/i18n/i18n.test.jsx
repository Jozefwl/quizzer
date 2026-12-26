import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/render.jsx';
import { useI18n } from './I18n.jsx';
import { LanguageSwitch } from '../components/LanguageSwitch.jsx';
import en from './en.js';
import sk from './sk.js';

test('both languages have the same keys and no empty text', () => {
  expect(Object.keys(sk).sort()).toEqual(Object.keys(en).sort());
  for (const text of [...Object.values(en), ...Object.values(sk)]) expect(text.trim()).not.toBe('');
});

test('both languages use the same placeholders', () => {
  const holes = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const key of Object.keys(en)) expect(holes(sk[key]), key).toEqual(holes(en[key]));
});

function Sample() {
  const { t } = useI18n();
  return <p>{t('host_question_of', { index: 3, total: 10 })}</p>;
}

test('starts in English, switches to Slovak and remembers it', async () => {
  const ui = <><Sample /><LanguageSwitch /></>;
  const view = renderApp(ui);
  expect(screen.getByText('Question 3 of 10')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Slovenčina' }));
  expect(screen.getByText('Otázka 3 z 10')).toBeInTheDocument();
  expect(document.documentElement.lang).toBe('sk');
  view.unmount();
  renderApp(ui);
  expect(screen.getByText('Otázka 3 z 10')).toBeInTheDocument();
});
