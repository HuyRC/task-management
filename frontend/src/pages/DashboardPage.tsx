import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import MobilePageNavigation from '../components/common/MobilePageNavigation';
import { useAnalytics } from '../hooks/useAnalytics';
import { useMobileViewport } from '../hooks/useMobileViewport';
import { useUnreadNotificationCount } from '../hooks/useNotifications';
import { useAuthStore } from '../store/authStore';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { BrandLogo, NotificationBellIcon } from '../components/common/Icons';
import { UserAvatar } from '../components/common/UserAvatar';
import { shortWeekLabel } from '../components/dashboard/dashboardConstants';
import { DashboardChartAccordion } from '../components/dashboard/DashboardChartAccordion';
import { DueDateBarChart } from '../components/dashboard/DueDateBarChart';
import { ThroughputBarChart } from '../components/dashboard/ThroughputBarChart';
import { StatusDistributionCard } from '../components/dashboard/StatusDistributionCard';
import { PriorityDistributionCard } from '../components/dashboard/PriorityDistributionCard';
import { RecurringStatsCard } from '../components/dashboard/RecurringStatsCard';
import { TimeOfDayCard } from '../components/dashboard/TimeOfDayCard';
import { TagStatsCard } from '../components/dashboard/TagStatsCard';
import { ProjectWorkloadSection } from '../components/dashboard/ProjectWorkloadSection';
import styles from './DashboardPage.module.css';

export default function DashboardPage() {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language.startsWith('en');
  const navigate = useNavigate();
  const { user, signOut } = useAuthStore();
  const { data, isLoading, isError, refetch, isFetching } = useAnalytics();
  const unreadCount = useUnreadNotificationCount();
  const isMobile = useMobileViewport();
  const [openChart, setOpenChart] = useState<string | null>('dueDate');

  const cw = data?.current_week;
  const cwTotal = cw?.total ?? 0;
  const cwCompleted = cw?.completed ?? 0;
  const cwOverdue = cw?.overdue ?? 0;
  const completionRate = cwTotal > 0 ? Math.round((cwCompleted / cwTotal) * 1000) / 10 : null;

  const barData = useMemo(
    () =>
      (data?.completed_per_week ?? []).map((d) => ({
        week: shortWeekLabel(d.week),
        fullWeek: d.week,
        [t('dashboard.completed')]: d.completed,
        [t('dashboard.overdue')]: d.overdue,
      })),
    [data?.completed_per_week, t],
  );

  const throughputData = useMemo(
    () =>
      (data?.throughput_per_week ?? []).map((d) => ({
        week: shortWeekLabel(d.week),
        [t('dashboard.completed')]: d.completed,
      })),
    [data?.throughput_per_week, t],
  );

  const { total, openTasksCount, donutData } = useMemo(() => {
    const dist = data?.status_distribution ?? [];
    const sum = dist.reduce((s, d) => s + d.count, 0);
    const open = dist
      .filter((d) => d.status === 'todo' || d.status === 'in_progress')
      .reduce((s, d) => s + d.count, 0);
    const items = dist
      .filter((d) => d.count > 0)
      .map((d) => ({
        name: d.status,
        value: d.count,
        pct: sum > 0 ? `${Math.round((d.count / sum) * 100)}%` : '0%',
      }));
    return { total: sum, openTasksCount: open, donutData: items };
  }, [data?.status_distribution]);

  const kpis = [
    {
      label: t('dashboard.week_total'),
      value: cwTotal,
      sub: t('dashboard.week_total_sub'),
      accent: '#6366f1',
      bg: 'rgba(99,102,241,0.12)',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M9 12l2 2 4-4M9 17h6" />
        </svg>
      ),
    },
    {
      label: t('dashboard.week_completed'),
      value: cwCompleted,
      sub: cwTotal > 0 ? `${Math.round((cwCompleted / cwTotal) * 100)}% ${t('dashboard.of_week')}` : `0% ${t('dashboard.of_week')}`,
      accent: '#059669',
      bg: 'rgba(5,150,105,0.12)',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ),
    },
    {
      label: t('dashboard.week_overdue'),
      value: cwOverdue,
      sub: cwTotal > 0 ? `${Math.round((cwOverdue / cwTotal) * 100)}% ${t('dashboard.of_week')}` : `0% ${t('dashboard.of_week')}`,
      accent: '#dc2626',
      bg: 'rgba(220,38,38,0.12)',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      ),
    },
    {
      label: t('dashboard.completion_rate'),
      value: completionRate !== null ? `${completionRate}%` : '—',
      sub: t('dashboard.rate_of_due'),
      accent: '#d97706',
      bg: 'rgba(217,119,6,0.12)',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2a10 10 0 1 1-6.88 2.76" />
          <path d="M12 8v4l3 3" />
        </svg>
      ),
    },
  ];

  const charts = {
    dueDate: {
      title: t('dashboard.chart_bar_title'),
      summary: t('dashboard.chart_bar_sub'),
      content: <DueDateBarChart isLoading={isLoading} barData={barData} />,
    },
    throughput: {
      title: t('dashboard.chart_throughput_title'),
      summary: t('dashboard.chart_throughput_sub'),
      content: <ThroughputBarChart isLoading={isLoading} throughputData={throughputData} />,
    },
    status: {
      title: t('dashboard.chart_donut_title'),
      summary: data && !isError
        ? `${total} · ${t('dashboard.donut_total_tasks')}`
        : t('dashboard.chart_donut_sub'),
      content: (
        <StatusDistributionCard
          isLoading={isLoading}
          total={total}
          openTasksCount={openTasksCount}
          completionRate={data?.completion_rate}
          avgDays={data?.avg_completion_days}
          donutData={donutData}
        />
      ),
    },
    priority: {
      title: t('dashboard.priority_title'),
      summary: t('dashboard.priority_sub'),
      content: <PriorityDistributionCard isLoading={isLoading} priorityRows={data?.priority_distribution ?? []} />,
    },
    recurring: {
      title: t('dashboard.recurring_title'),
      summary: t('dashboard.recurring_sub'),
      content: <RecurringStatsCard isEn={isEn} recurring={data?.recurring} />,
    },
    time: {
      title: t('dashboard.time_title'),
      summary: t('dashboard.time_sub'),
      content: <TimeOfDayCard isLoading={isLoading} timeRows={data?.time_of_day ?? []} />,
    },
    tags: {
      title: t('dashboard.tags_title'),
      summary: t('dashboard.tags_sub'),
      content: <TagStatsCard isLoading={isLoading} tagRows={data?.tags ?? []} />,
    },
    projects: {
      title: t('project.dashboard_section_title'),
      summary: t('project.dashboard_section_sub'),
      content: <ProjectWorkloadSection isError={isError} projects={data?.projects ?? []} />,
    },
  };

  return (
    <div className={styles.dashPage} data-mobile-navigation-page>
      {/* Sidebar */}
      <MobilePageNavigation sidebarClassName={styles.sidebar} title={t('dashboard.title')} subtitle={t('dashboard.subtitle')}>
        <div className={styles.sidebarBrand}>
          <div className={styles.sidebarLogoIcon}>
            <BrandLogo size={28} />
          </div>
          <span className={styles.sidebarName}>Task Manager</span>
        </div>

        <nav className={styles.sidebarNav}>
          <button type="button" className={styles.navItem} onClick={() => navigate('/tasks')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
              <path d="M9 12l2 2 4-4" /><path d="M9 17h6" />
            </svg>
            <span>{t('common.all_tasks')}</span>
          </button>

          <button type="button" className={styles.navItem} onClick={() => navigate('/notifications')} title={t('common.notifications')}>
            <NotificationBellIcon size={18} count={unreadCount} />
            <span>{t('common.notifications')}</span>
          </button>

          <button type="button" className={styles.navItem} onClick={() => navigate('/recurring')} title={t('common.recurring')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m17 2 4 4-4 4" />
              <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
              <path d="m7 22-4-4 4-4" />
              <path d="M21 13v1a4 4 0 0 1-4 4H3" />
            </svg>
            <span>{t('common.recurring')}</span>
          </button>

          <button type="button" className={styles.navItem} onClick={() => navigate('/projects')} title={t('common.projects')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
            <span>{t('common.projects')}</span>
          </button>

          <div style={{ height: 1, background: 'var(--color-sidebar-border)', margin: '6px 8px' }} />

          <button type="button" className={`${styles.navItem} ${styles.navItemActive}`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            <span>{t('dashboard.title')}</span>
          </button>

          <button type="button" className={styles.navItem} onClick={() => navigate('/account')} title={t('common.account')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
            <span>{t('common.account')}</span>
          </button>
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.sidebarUserRow}>
            <div
              onClick={() => navigate('/account')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigate('/account'); }}
              title={t('common.account')}
              style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, cursor: 'pointer' }}
            >
              <div
                className={styles.sidebarAvatar}
                style={{
                  ...(user?.user_metadata?.avatar_url
                    ? { borderColor: 'transparent', background: 'transparent' }
                    : user?.user_metadata?.avatar_color
                      ? {
                        background: `${user.user_metadata.avatar_color}30`,
                        borderColor: user.user_metadata.avatar_color,
                        color: user.user_metadata.avatar_color,
                      }
                      : {}),
                  overflow: 'hidden',
                }}
              >
                <UserAvatar
                  avatarUrl={user?.user_metadata?.avatar_url as string | undefined}
                  letter={(user?.user_metadata?.display_name?.[0] ?? user?.email?.[0] ?? 'U').toUpperCase()}
                  alt={user?.user_metadata?.display_name ?? 'Avatar'}
                />
              </div>
              <div className={styles.sidebarUserInfo}>
                <p className={styles.sidebarUserName}>
                  {user?.user_metadata?.display_name ?? user?.email?.split('@')[0]}
                </p>
                <p className={styles.sidebarUserEmail}>{user?.email}</p>
              </div>
            </div>
            <button type="button" className={styles.logoutBtn} onClick={signOut} id="sign-out-btn-dash" title={t('common.logout')}>
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </MobilePageNavigation>

      {/* Main */}
      <main className={styles.dashMain}>
        <header className={styles.dashHeader}>
          <div className={styles.desktopHeading}>
            <h1 className={styles.dashTitle}>{t('dashboard.title')}</h1>
            <p className={styles.dashSubtitle}>{t('dashboard.subtitle')}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ThemeToggle variant="icon" size="sm" className={styles.desktopTheme} />
            <button
              id="dashboard-refresh-btn"
              type="button"
              className={`${styles.dashRefreshBtn} ${isFetching ? styles.spinning : ''}`}
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
              {isFetching ? t('dashboard.refreshing') : t('dashboard.refresh')}
            </button>
          </div>
        </header>

        <div className={styles.dashContent}>
          {isLoading ? (
            <div className={styles.kpiGrid}>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className={`${styles.kpiCard} ${styles.skeletonBlock}`} style={{ height: 96 }} />
              ))}
            </div>
          ) : isError ? (
            <div className={styles.emptyState}>
              <span style={{ fontSize: 32 }}>⚠️</span>
              <p>{t('dashboard.error_load')}</p>
            </div>
          ) : (
            <div className={styles.kpiGrid}>
              {kpis.map((kpi) => (
                <div
                  key={kpi.label}
                  className={styles.kpiCard}
                  style={{ '--kpi-accent': kpi.accent, '--kpi-bg': kpi.bg } as React.CSSProperties}
                >
                  <div className={styles.kpiIconWrap}>{kpi.icon}</div>
                  <div>
                    <p className={styles.kpiLabel}>{kpi.label}</p>
                    <p className={styles.kpiValue}>{kpi.value}</p>
                    <p className={styles.kpiSub}>{kpi.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isMobile ? (
            <DashboardChartAccordion
              heading={t('dashboard.charts_overview')}
              charts={charts}
              openChart={openChart}
              onToggle={(id) => setOpenChart((current) => current === id ? null : id)}
            />
          ) : (
            <>
              <div className={styles.chartsGrid}>
                {charts.dueDate.content}
                {charts.throughput.content}
              </div>
              <div className={styles.chartsGrid}>
                {charts.status.content}
                <div className={styles.chartStackCol}>
                  {charts.priority.content}
                  {charts.recurring.content}
                </div>
              </div>
              <div className={styles.chartsGrid}>
                {charts.time.content}
                {charts.tags.content}
              </div>
              {charts.projects.content}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
