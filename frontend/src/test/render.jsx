import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { I18nProvider } from '../i18n/I18n.jsx';

/** Render with the language provider and a router that starts at `route`. */
export const renderApp = (ui, { route = '/' } = {}) =>
  render(<I18nProvider><MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter></I18nProvider>);
