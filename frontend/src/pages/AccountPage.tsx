import { Suspense, lazy, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import MobilePageNavigation from '../components/common/MobilePageNavigation';
import { useAuthStore } from '../store/authStore';
import { useUnreadNotificationCount } from '../hooks/useNotifications';
import { BrandLogo, NotificationBellIcon } from '../components/common/Icons';
import { UserAvatar } from '../components/common/UserAvatar';
import { SlidingPillTrack } from '../components/common/SlidingPillTrack';
import { AccountProfileSection } from '../components/account/AccountProfileSection';
import { AVATAR_COLORS } from '../components/account/avatarColors';
import styles from './AccountPage.module.css';

const AccountPreferencesSection = lazy(() =>
  import('../components/account/AccountPreferencesSection').then((m) => ({
    default: m.AccountPreferencesSection,
  }))
);
const AccountSecuritySection = lazy(() =>
  import('../components/account/AccountSecuritySection').then((m) => ({
    default: m.AccountSecuritySection,
  }))
);
const AccountNotificationsSection = lazy(() =>
  import('../components/account/AccountNotificationsSection').then((m) => ({
    default: m.AccountNotificationsSection,
  }))
);
const AccountDataSection = lazy(() =>
  import('../components/account/AccountDataSection').then((m) => ({
    default: m.AccountDataSection,
  }))
);

type Section = 'profile' | 'preferences' | 'security' | 'notifications' | 'data';

const VALID_SECTIONS = new Set<Section>(['profile', 'preferences', 'security', 'notifications', 'data']);

export default function AccountPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, signOut, forceLocalSignOut, updateProfile, updatePassword, resetPasswordForEmail } = useAuthStore();
  const unreadCount = useUnreadNotificationCount();

  const tabParam = searchParams.get('tab') as Section | null;
  const activeSection: Section = tabParam && VALID_SECTIONS.has(tabParam) ? tabParam : 'profile';

  const handleSelectSection = useCallback(
    (section: Section) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (section === 'profile') next.delete('tab');
          else next.set('tab', section);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const savedDisplayName = user?.user_metadata?.display_name ?? user?.email?.split('@')[0] ?? '';
  const savedAvatarColor = user?.user_metadata?.avatar_color ?? AVATAR_COLORS[0];
  const savedAvatarLetter = (savedDisplayName?.[0] ?? user?.email?.[0] ?? 'U').toUpperCase();
  const savedAvatarUrl = (user?.user_metadata?.avatar_url as string | null | undefined) ?? null;

  const navItems: { key: Section; icon: React.ReactNode; label: string }[] = useMemo(
    () => [
      {
        key: 'profile',
        label: t('account.nav_profile'),
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        ),
      },
      {
        key: 'preferences',
        label: t('account.nav_preferences'),
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        ),
      },
      {
        key: 'security',
        label: t('account.nav_security'),
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
        ),
      },
      {
        key: 'notifications',
        label: t('account.nav_notifications'),
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        ),
      },
      {
        key: 'data',
        label: t('account.nav_data'),
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <ellipse cx="12" cy="5" rx="9" ry="3" />
            <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
            <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
          </svg>
        ),
      },
    ],
    [t]
  );

  return (
    <div className={styles.accountPage} data-mobile-navigation-page>
      <MobilePageNavigation sidebarClassName={styles.sidebar} title={t('account.page_title')} subtitle={t('account.page_subtitle')}>
        <div className={styles.sidebarBrand}>
          <BrandLogo size={28} />
          <span className={styles.sidebarName}>Task Manager</span>
        </div>

        <nav className={styles.sidebarNav}>
          <button type="button" className={styles.navItem} onClick={() => navigate('/tasks')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" />
              <path d="M9 12l2 2 4-4M9 17h6" />
            </svg>
            <span>{t('common.all_tasks')}</span>
          </button>
          <button type="button" className={styles.navItem} onClick={() => navigate('/notifications')} title={t('common.notifications')}>
            <NotificationBellIcon size={16} count={unreadCount} />
            <span>{t('common.notifications')}</span>
          </button>
          <button type="button" className={styles.navItem} onClick={() => navigate('/recurring')} title={t('common.recurring')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m17 2 4 4-4 4" /><path d="M3 11v-1a4 4 0 0 1 4-4h14" />
              <path d="m7 22-4-4 4-4" /><path d="M21 13v1a4 4 0 0 1-4 4H3" />
            </svg>
            <span>{t('common.recurring')}</span>
          </button>
          <button type="button" className={styles.navItem} onClick={() => navigate('/projects')} title={t('common.projects')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
            <span>{t('common.projects')}</span>
          </button>

          <div style={{ height: 1, background: 'var(--color-sidebar-border)', margin: '6px 8px' }} />

          <button type="button" className={styles.navItem} onClick={() => navigate('/dashboard')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            <span>{t('common.dashboard')}</span>
          </button>
        </nav>

        <div className={styles.sidebarAccountNav}>
          <p className={styles.sidebarSectionLabel}>{t('account.sidebar_account')}</p>
          <SlidingPillTrack
            activeKey={activeSection}
            className={styles.accountNavTrack}
            pillClassName={styles.accountNavPill}
            role="tablist"
            aria-label={t('account.sidebar_account')}
          >
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={activeSection === item.key}
                data-active={activeSection === item.key}
                className={`${styles.navItem} ${styles.accountNavItem} ${activeSection === item.key ? styles.navItemActive : ''}`}
                onClick={() => handleSelectSection(item.key)}
              >
                <span className={styles.navItemIcon}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </SlidingPillTrack>
        </div>

        <div className={styles.sidebarFooter}>
          <div className={styles.sidebarUserRow}>
            <div
              className={styles.sidebarAvatar}
              style={
                savedAvatarUrl
                  ? { borderColor: 'transparent', background: 'transparent' }
                  : { background: `${savedAvatarColor}30`, borderColor: savedAvatarColor, color: savedAvatarColor }
              }
            >
              <UserAvatar avatarUrl={savedAvatarUrl} letter={savedAvatarLetter} alt={savedDisplayName} />
            </div>
            <div className={styles.sidebarUserInfo}>
              <p className={styles.sidebarUserName}>{savedDisplayName}</p>
              <p className={styles.sidebarUserEmail}>{user?.email}</p>
            </div>
            <button type="button" className={styles.logoutBtn} onClick={signOut} title={t('common.logout')}>
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </MobilePageNavigation>

      <main className={styles.main}>
        <header className={styles.pageHeader}>
          <div>
            <h1 className={styles.pageTitle}>{t('account.page_title')}</h1>
            <p className={styles.pageSubtitle}>{t('account.page_subtitle')}</p>
          </div>
        </header>

        <div className={styles.content}>
          <div className={styles.contentWrapper}>
            <div className={styles.contentMain} role="tabpanel">
              <Suspense fallback={<div className={styles.sectionSkeleton} aria-busy="true" />}>
                {activeSection === 'profile' && (
                  <AccountProfileSection
                    savedDisplayName={savedDisplayName}
                    savedAvatarColor={savedAvatarColor}
                    savedAvatarLetter={savedAvatarLetter}
                    savedAvatarUrl={savedAvatarUrl}
                    email={user?.email ?? ''}
                    createdAt={user?.created_at ?? null}
                    lastSignInAt={user?.last_sign_in_at ?? null}
                    emailConfirmedAt={user?.email_confirmed_at ?? null}
                    provider={(user?.app_metadata?.provider as string | undefined) ?? 'email'}
                    onSaveProfile={updateProfile}
                  />
                )}
                {activeSection === 'preferences' && <AccountPreferencesSection />}
                {activeSection === 'security' && (
                  <AccountSecuritySection
                    userEmail={user?.email ?? ''}
                    onUpdatePassword={updatePassword}
                    onSendResetEmail={resetPasswordForEmail}
                    onSignOut={forceLocalSignOut}
                  />
                )}
                {activeSection === 'notifications' && <AccountNotificationsSection />}
                {activeSection === 'data' && <AccountDataSection />}
              </Suspense>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
