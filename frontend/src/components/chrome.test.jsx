import { expect, test } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/render.jsx';
import { Footer } from './Footer.jsx';
import { ThemeSwitch } from './ThemeSwitch.jsx';
import { Terms } from '../pages/Terms.jsx';

test('the footer credits the designer and links to terms and GitHub', () => {
  renderApp(<Footer />);
  const footer = within(screen.getByRole('contentinfo'));
  expect(footer.getByText('Design by Waldhauser')).toBeInTheDocument();
  expect(footer.getByRole('link', { name: 'Terms of service' })).toHaveAttribute('href', '/terms');
  expect(footer.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/Jozefwl/quizzer');
});

test('the theme switch changes the page and is remembered', async () => {
  const view = renderApp(<ThemeSwitch />);
  await userEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(localStorage.getItem('quizzer-theme')).toBe('dark');
  view.unmount();
  renderApp(<ThemeSwitch />);
  await userEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
  expect(document.documentElement.dataset.theme).toBe('light');
});

test('the terms say in both languages what the server is and who wrote the code', async () => {
  renderApp(<Terms />);
  const issues = () => screen.getByRole('link', { name: /github\.com\/Jozefwl\/quizzer\/issues/ });
  expect(issues()).toHaveAttribute('href', 'https://github.com/Jozefwl/quizzer/issues');
  expect(document.body).toHaveTextContent(/self-hosted/);
  expect(document.body).toHaveTextContent(/no guarantee/i);
  expect(document.body).toHaveTextContent(/Claude/);
  await userEvent.click(screen.getByRole('button', { name: 'Slovenčina' }));
  expect(issues()).toBeInTheDocument();
  expect(document.body).toHaveTextContent(/selfhosted/);
  expect(document.body).toHaveTextContent(/neručí/);
  expect(document.body).toHaveTextContent(/Claude/);
});
