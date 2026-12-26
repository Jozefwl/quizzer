import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import '@fontsource-variable/inter-tight/wght.css';
import './styles/tokens.css';
import './styles/base.css';
import { App } from './App.jsx';
import { I18nProvider } from './i18n/I18n.jsx';

createRoot(document.getElementById('root')).render(
  <I18nProvider><BrowserRouter><App /></BrowserRouter></I18nProvider>,
);
