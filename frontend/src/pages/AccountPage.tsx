import MaterialIcon from '../components/common/MaterialIcon';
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
          <MaterialIcon icon="PersonOutlined" size={18} />
        ),
      },
      {
        key: 'preferences',
        label: t('account.nav_preferences'),
        icon: (
          <MaterialIcon icon="SettingsOutlined" size={18} />
        ),
      },
      {
        key: 'security',
        label: t('account.nav_security'),
        icon: (
          <MaterialIcon icon="VerifiedUserOutlined" size={18} />
        ),
      },
      {
        key: 'notifications',
        label: t('account.nav_notifications'),
        icon: (
          <MaterialIcon icon="NotificationsNone" size={18} />
        ),
      },
      {
        key: 'data',
        label: t('account.nav_data'),
        icon: (
          <MaterialIcon icon="Storage" size={18} />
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
            <MaterialIcon icon="AssignmentOutlined" size={16} />
            <span>{t('common.all_tasks')}</span>
          </button>
          <button type="button" className={styles.navItem} onClick={() => navigate('/notifications')} title={t('common.notifications')}>
            <NotificationBellIcon size={16} count={unreadCount} />
            <span>{t('common.notifications')}</span>
          </button>
          <button type="button" className={styles.navItem} onClick={() => navigate('/recurring')} title={t('common.recurring')}>
            <MaterialIcon icon="Repeat" size={16} />
            <span>{t('common.recurring')}</span>
          </button>
          <button type="button" className={styles.navItem} onClick={() => navigate('/projects')} title={t('common.projects')}>
            <MaterialIcon icon="FolderOutlined" size={16} />
            <span>{t('common.projects')}</span>
          </button>

          <div style={{ height: 1, background: 'var(--color-sidebar-border)', margin: '6px 8px' }} />

          <button type="button" className={styles.navItem} onClick={() => navigate('/dashboard')}>
            <MaterialIcon icon="DashboardOutlined" size={16} />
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
              <MaterialIcon icon="Logout" size={20} />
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
                    userId={user?.id ?? ''}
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
