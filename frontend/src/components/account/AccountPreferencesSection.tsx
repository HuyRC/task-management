import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useThemeStore } from '../../store/themeStore';
import {
  getDefaultTasksView,
  setDefaultTasksView,
  type DefaultTasksView,
} from '../../utils/preferences';
import styles from '../../pages/AccountPage.module.css';

export const AccountPreferencesSection = memo(function AccountPreferencesSection() {
  const { t, i18n } = useTranslation();
  const currentLang = i18n.language?.startsWith('en') ? 'en' : 'vi';
  const { theme, setTheme } = useThemeStore();
  const [defaultView, setDefaultView] = useState<DefaultTasksView>(() => getDefaultTasksView());

  const handleSelectDefaultView = (view: DefaultTasksView) => {
    setDefaultView(view);
    setDefaultTasksView(view);
  };

  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <div className={`${styles.sectionIconBadge} ${styles.badgePreferences}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </div>
        <div>
          <h2 className={styles.sectionTitle}>{t('account.preferences_title')}</h2>
          <p className={styles.sectionSub}>{t('account.preferences_subtitle')}</p>
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.prefGroupTitle}>{t('theme.title')}</label>
        <p className={styles.fieldHint} style={{ marginBottom: '2px' }}>
          {t('theme.subtitle')}
        </p>
        <div className={styles.langSelectorRowThree}>
          <button
            type="button"
            className={`${styles.langBtn} ${theme === 'light' ? styles.langBtnActive : ''}`}
            onClick={() => setTheme('light')}
          >
            <span className={styles.langFlag}>☀️</span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('theme.light')}</span>
              <span className={styles.langSub}>{t('theme.light_sub')}</span>
            </div>
            {theme === 'light' && <span className={styles.langCheck}>✓</span>}
          </button>

          <button
            type="button"
            className={`${styles.langBtn} ${theme === 'dark' ? styles.langBtnActive : ''}`}
            onClick={() => setTheme('dark')}
          >
            <span className={styles.langFlag}>🌙</span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('theme.dark')}</span>
              <span className={styles.langSub}>{t('theme.dark_sub')}</span>
            </div>
            {theme === 'dark' && <span className={styles.langCheck}>✓</span>}
          </button>

          <button
            type="button"
            className={`${styles.langBtn} ${theme === 'system' ? styles.langBtnActive : ''}`}
            onClick={() => setTheme('system')}
          >
            <span className={styles.langFlag}>💻</span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('theme.system')}</span>
              <span className={styles.langSub}>{t('theme.system_sub')}</span>
            </div>
            {theme === 'system' && <span className={styles.langCheck}>✓</span>}
          </button>
        </div>
        <p className={styles.fieldHint} style={{ marginTop: '2px', fontSize: '12px' }}>
          {t('theme.theme_hint')}
        </p>
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.prefGroupTitle}>{t('account.interface_language')}</label>
        <p className={styles.fieldHint} style={{ marginBottom: '2px' }}>
          {t('account.interface_language_hint')}
        </p>
        <div className={styles.langSelectorRow}>
          <button
            type="button"
            className={`${styles.langBtn} ${currentLang === 'vi' ? styles.langBtnActive : ''}`}
            onClick={() => i18n.changeLanguage('vi')}
          >
            <span className={styles.langFlag}>🇻🇳</span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('account.lang_vi')}</span>
              <span className={styles.langSub}>{t('account.lang_vi_sub')}</span>
            </div>
            {currentLang === 'vi' && <span className={styles.langCheck}>✓</span>}
          </button>

          <button
            type="button"
            className={`${styles.langBtn} ${currentLang === 'en' ? styles.langBtnActive : ''}`}
            onClick={() => i18n.changeLanguage('en')}
          >
            <span className={styles.langFlag}>🇬🇧</span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('account.lang_en')}</span>
              <span className={styles.langSub}>{t('account.lang_en_sub')}</span>
            </div>
            {currentLang === 'en' && <span className={styles.langCheck}>✓</span>}
          </button>
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.prefGroupTitle}>{t('account.default_view_title')}</label>
        <p className={styles.fieldHint} style={{ marginBottom: '2px' }}>
          {t('account.default_view_hint')}
        </p>
        <div className={styles.langSelectorRowThree}>
          <button
            type="button"
            className={`${styles.langBtn} ${defaultView === 'list' ? styles.langBtnActive : ''}`}
            onClick={() => handleSelectDefaultView('list')}
          >
            <span className={styles.viewIconBox}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <circle cx="4" cy="6" r="1" fill="currentColor" />
                <circle cx="4" cy="12" r="1" fill="currentColor" />
                <circle cx="4" cy="18" r="1" fill="currentColor" />
              </svg>
            </span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('account.default_view_list')}</span>
              <span className={styles.langSub}>{t('account.default_view_list_sub')}</span>
            </div>
            {defaultView === 'list' && <span className={styles.langCheck}>✓</span>}
          </button>

          <button
            type="button"
            className={`${styles.langBtn} ${defaultView === 'kanban' ? styles.langBtnActive : ''}`}
            onClick={() => handleSelectDefaultView('kanban')}
          >
            <span className={styles.viewIconBox}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="5" height="15" rx="1.5" />
                <rect x="10" y="4" width="5" height="10" rx="1.5" />
                <rect x="17" y="4" width="4" height="13" rx="1.5" />
              </svg>
            </span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('account.default_view_kanban')}</span>
              <span className={styles.langSub}>{t('account.default_view_kanban_sub')}</span>
            </div>
            {defaultView === 'kanban' && <span className={styles.langCheck}>✓</span>}
          </button>

          <button
            type="button"
            className={`${styles.langBtn} ${defaultView === 'calendar' ? styles.langBtnActive : ''}`}
            onClick={() => handleSelectDefaultView('calendar')}
          >
            <span className={styles.viewIconBox}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
                <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
              </svg>
            </span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('account.default_view_calendar')}</span>
              <span className={styles.langSub}>{t('account.default_view_calendar_sub')}</span>
            </div>
            {defaultView === 'calendar' && <span className={styles.langCheck}>✓</span>}
          </button>
        </div>
      </div>
    </div>
  );
});
