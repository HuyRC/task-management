import MaterialIcon from '../common/MaterialIcon';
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
          <MaterialIcon icon="SettingsOutlined" size={22} />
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
            <span className={styles.langFlag}><MaterialIcon icon="LightModeOutlined" size={20} /></span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('theme.light')}</span>
              <span className={styles.langSub}>{t('theme.light_sub')}</span>
            </div>
            {theme === 'light' && <span className={styles.langCheck}><MaterialIcon icon="Check" size={14} /></span>}
          </button>

          <button
            type="button"
            className={`${styles.langBtn} ${theme === 'dark' ? styles.langBtnActive : ''}`}
            onClick={() => setTheme('dark')}
          >
            <span className={styles.langFlag}><MaterialIcon icon="DarkModeOutlined" size={20} /></span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('theme.dark')}</span>
              <span className={styles.langSub}>{t('theme.dark_sub')}</span>
            </div>
            {theme === 'dark' && <span className={styles.langCheck}><MaterialIcon icon="Check" size={14} /></span>}
          </button>

          <button
            type="button"
            className={`${styles.langBtn} ${theme === 'system' ? styles.langBtnActive : ''}`}
            onClick={() => setTheme('system')}
          >
            <span className={styles.langFlag}><MaterialIcon icon="Computer" size={20} /></span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('theme.system')}</span>
              <span className={styles.langSub}>{t('theme.system_sub')}</span>
            </div>
            {theme === 'system' && <span className={styles.langCheck}><MaterialIcon icon="Check" size={14} /></span>}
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
            {currentLang === 'vi' && <span className={styles.langCheck}><MaterialIcon icon="Check" size={14} /></span>}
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
            {currentLang === 'en' && <span className={styles.langCheck}><MaterialIcon icon="Check" size={14} /></span>}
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
              <MaterialIcon icon="FormatListBulleted" size={19} />
            </span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('account.default_view_list')}</span>
              <span className={styles.langSub}>{t('account.default_view_list_sub')}</span>
            </div>
            {defaultView === 'list' && <span className={styles.langCheck}><MaterialIcon icon="Check" size={14} /></span>}
          </button>

          <button
            type="button"
            className={`${styles.langBtn} ${defaultView === 'kanban' ? styles.langBtnActive : ''}`}
            onClick={() => handleSelectDefaultView('kanban')}
          >
            <span className={styles.viewIconBox}>
              <MaterialIcon icon="ViewKanbanOutlined" size={19} />
            </span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('account.default_view_kanban')}</span>
              <span className={styles.langSub}>{t('account.default_view_kanban_sub')}</span>
            </div>
            {defaultView === 'kanban' && <span className={styles.langCheck}><MaterialIcon icon="Check" size={14} /></span>}
          </button>

          <button
            type="button"
            className={`${styles.langBtn} ${defaultView === 'calendar' ? styles.langBtnActive : ''}`}
            onClick={() => handleSelectDefaultView('calendar')}
          >
            <span className={styles.viewIconBox}>
              <MaterialIcon icon="CalendarMonthOutlined" size={19} />
            </span>
            <div className={styles.langInfo}>
              <span className={styles.langTitle}>{t('account.default_view_calendar')}</span>
              <span className={styles.langSub}>{t('account.default_view_calendar_sub')}</span>
            </div>
            {defaultView === 'calendar' && <span className={styles.langCheck}><MaterialIcon icon="Check" size={14} /></span>}
          </button>
        </div>
      </div>
    </div>
  );
});
