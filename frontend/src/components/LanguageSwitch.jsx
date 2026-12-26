import { useI18n } from '../i18n/I18n.jsx';

// Each language is named in its own words, so anybody can find theirs.
const LANGUAGES = [['en', 'English'], ['sk', 'Slovenčina']];

export function LanguageSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <div className="switch" role="group" aria-label="Language">
      {LANGUAGES.map(([code, name]) => (
        <button key={code} type="button" aria-label={name} aria-pressed={lang === code} onClick={() => setLang(code)}>
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
