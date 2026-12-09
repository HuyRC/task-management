import { useTranslation } from 'react-i18next';

export default function LanguageSwitcher() {
  const { i18n } = useTranslation();

  const currentLang = i18n.language.startsWith('en') ? 'en' : 'vi';

  const toggleLanguage = (lang: 'vi' | 'en') => {
    i18n.changeLanguage(lang);
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        background: 'var(--color-sidebar-stats-bg)',
        border: '1px solid var(--color-sidebar-stats-border)',
        borderRadius: '8px',
        padding: '3px',
        gap: '4px',
        width: '100%',
        transition: 'all 0.25s ease',
      }}
    >
      <button
        type="button"
        onClick={() => toggleLanguage('vi')}
        style={{
          flex: 1,
          background: currentLang === 'vi' ? 'var(--color-accent)' : 'transparent',
          color: currentLang === 'vi' ? '#ffffff' : 'var(--color-sidebar-text-muted)',
          border: 'none',
          borderRadius: '6px',
          padding: '6px 8px',
          fontSize: '12px',
          fontWeight: currentLang === 'vi' ? '600' : '500',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          transition: 'all 0.2s ease',
          boxShadow: currentLang === 'vi' ? '0 2px 8px rgba(99, 102, 241, 0.4)' : 'none',
        }}
        title="Tiếng Việt"
      >
        <span>🇻🇳</span>
        <span>Tiếng Việt</span>
      </button>
      <button
        type="button"
        onClick={() => toggleLanguage('en')}
        style={{
          flex: 1,
          background: currentLang === 'en' ? 'var(--color-accent)' : 'transparent',
          color: currentLang === 'en' ? '#ffffff' : 'var(--color-sidebar-text-muted)',
          border: 'none',
          borderRadius: '6px',
          padding: '6px 8px',
          fontSize: '12px',
          fontWeight: currentLang === 'en' ? '600' : '500',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          transition: 'all 0.2s ease',
          boxShadow: currentLang === 'en' ? '0 2px 8px rgba(99, 102, 241, 0.4)' : 'none',
        }}
        title="English"
      >
        <span>🇬🇧</span>
        <span>English</span>
      </button>
    </div>
  );
}
