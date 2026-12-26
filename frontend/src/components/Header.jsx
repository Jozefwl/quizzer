import { Link } from 'react-router';
import { Footer } from './Footer.jsx';
import { LanguageSwitch } from './LanguageSwitch.jsx';
import { ThemeSwitch } from './ThemeSwitch.jsx';

/** The mark is a leaf that is also a speech bubble. */
export const Logo = () => (
  <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M28 4C13 3 4 9 4 19c0 2 .5 4 1.5 5.5L4 29l5-1.5C19 30 29 22 28 4Z" />
    <path className="logo-vein" d="M9 24C13 17 18 12 23 9" />
  </svg>
);

export function Header({ children }) {
  return (
    <header className="header">
      <Link to="/" className="brand"><Logo />Quizzer</Link>
      <div className="header-tools">
        {children}
        <LanguageSwitch />
        <ThemeSwitch />
      </div>
    </header>
  );
}

/** Ordinary page: header on top, footer at the bottom. */
export const Page = ({ children, tools, className = '' }) => (
  <div className={`page ${className}`}>
    <Header>{tools}</Header>
    <main>{children}</main>
    <Footer />
  </div>
);
