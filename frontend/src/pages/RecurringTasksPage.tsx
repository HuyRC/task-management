import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import MobilePageNavigation from '../components/common/MobilePageNavigation';
import { useMobileViewport } from '../hooks/useMobileViewport';
import { useAuthStore } from '../store/authStore';
import {
  useRecurringTasks,
  useSimulateRecurringCron,
} from '../hooks/useRecurringTasks';
import { useProjects } from '../hooks/useProjects';
import { useUnreadNotificationCount } from '../hooks/useNotifications';
import { getLocalTodayStr } from '../utils/recurrenceLabel';
import {
  BrandLogo,
  RepeatIcon,
  FolderIcon,
  NotificationBellIcon,
} from '../components/common/Icons';
import ThemeToggle from '../components/common/ThemeToggle';
import { UserAvatar } from '../components/common/UserAvatar';
import Modal from '../components/common/Modal';
import TaskForm from '../components/tasks/TaskForm';
import DatePicker from '../components/common/pickers/DatePicker';
import {
  RecurringEditForm,
  RecurringRuleCard,
} from '../components/tasks/RecurringRulesManager';
import {
  formatShortRecurringDate,
  useRecurringRuleActions,
} from '../hooks/useRecurringRuleActions';
import { toast } from '../store/toastStore';
import { useListPagination } from '../hooks/useListPagination';
import { SlidingPillTrack } from '../components/common/SlidingPillTrack';
import {
  SearchInputBar,
  PaginationToolbar,
  PaginationFooter,
} from '../components/common/filters/ListSearchAndPagination';
import styles from './RecurringTasksPage.module.css';

type FilterTab = 'all' | 'active' | 'paused';

export default function RecurringTasksPage() {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n.language?.startsWith('en'));
  const isMobile = useMobileViewport();
  const pageTitle = isEn ? 'Recurring Schedules' : 'Lịch công việc định kỳ';
  const navigate = useNavigate();
  const { user, signOut } = useAuthStore();

  const { data: rules = [], isLoading } = useRecurringTasks();
  const { data: projects = [] } = useProjects();
  const unreadCount = useUnreadNotificationCount();
  const [triggeredTodayIds, setTriggeredTodayIds] = useState<string[]>([]);

  const simulateCron = useSimulateRecurringCron();
  const actions = useRecurringRuleActions(isEn, (id) =>
    setTriggeredTodayIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
  );

  const [simDate, setSimDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });

  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);

  const todayStr = useMemo(() => getLocalTodayStr(), []);

  const createdTodayRuleIds = useMemo(() => {
    const set = new Set<string>(triggeredTodayIds);
    for (const rule of rules) {
      if (rule.last_generated?.slice(0, 10) === todayStr) {
        set.add(rule.id);
      }
    }
    return set;
  }, [rules, triggeredTodayIds, todayStr]);

  const activeCount = useMemo(() => rules.filter((r) => r.is_active).length, [rules]);
  const pausedCount = useMemo(() => rules.filter((r) => !r.is_active).length, [rules]);
  const scheduleCounts = isEn
    ? `${activeCount} active · ${pausedCount} paused`
    : `${activeCount} đang chạy · ${pausedCount} tạm dừng`;
  const pageDescription = `${scheduleCounts} · ${isEn ? 'Auto-generates tasks on schedule' : 'Tự động sinh task đúng chu kỳ'}`;

  const filteredRules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rules.filter((r) => {
      if (activeTab === 'active' && !r.is_active) return false;
      if (activeTab === 'paused' && r.is_active) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.project?.name && r.project.name.toLowerCase().includes(q))
      );
    });
  }, [rules, activeTab, searchQuery]);

  const rulesPagination = useListPagination(filteredRules, {
    storageKey: 'recurring_pagination',
    defaultPageSize: 6,
    pageSizeOptions: [6, 10, 12, 20],
  });

  const createScheduleButton = (
    <button type="button" className={`btn btn-primary ${styles.createScheduleBtn}`} onClick={() => setCreateModalOpen(true)}>
      + {isEn ? 'New schedule' : 'Tạo lịch mới'}
    </button>
  );

  return (
    <div className={styles.layout} data-mobile-navigation-page data-mobile-support-layout="floating">
      {/* Sidebar */}
      <MobilePageNavigation
        sidebarClassName={styles.sidebar}
        mobileHeader={
          <div className={styles.mobileHeader}>
            <div className={styles.mobileHeading}>
              <h1 className={styles.mobileTitle}>{pageTitle}</h1>
              <p className={styles.mobileSubtitle}>{scheduleCounts}</p>
            </div>
            <ThemeToggle variant="icon" size="md" />
          </div>
        }
      >
        <div className={styles.sidebarBrand} onClick={() => navigate('/tasks')} style={{ cursor: 'pointer' }}>
          <BrandLogo size={32} />
          <span className={styles.brandName}>Task Manager</span>
        </div>

        <nav className={styles.sidebarNav}>
          <button type="button" className={styles.sidebarNavItem} onClick={() => navigate('/tasks')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
              <path d="M9 12l2 2 4-4" />
              <path d="M9 17h6" />
            </svg>
            <span>{t('common.all_tasks')}</span>
          </button>

          <button type="button" className={styles.sidebarNavItem} onClick={() => navigate('/notifications')}>
            <NotificationBellIcon size={18} count={unreadCount} />
            <span>{t('common.notifications')}</span>
          </button>

          <button type="button" className={`${styles.sidebarNavItem} ${styles.sidebarNavItemActive}`}>
            <RepeatIcon size={18} />
            <span>{t('common.recurring')}</span>
          </button>

          <button type="button" className={styles.sidebarNavItem} onClick={() => navigate('/projects')}>
            <FolderIcon size={18} />
            <span>{t('common.projects')}</span>
          </button>

          <div style={{ height: 1, background: 'var(--color-sidebar-border)', margin: '6px 8px' }} />

          <button type="button" className={styles.sidebarNavItem} onClick={() => navigate('/dashboard')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            <span>{t('common.dashboard')}</span>
          </button>

          <button type="button" className={styles.sidebarNavItem} onClick={() => navigate('/account')}>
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
            <button type="button" className={styles.logoutBtn} onClick={signOut} title={t('common.logout')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </MobilePageNavigation>

      {/* Main Content */}
      <main className={styles.main}>
        {!isMobile && (
          <header className={styles.header}>
            <div className={styles.headerTitleGroup}>
              <div className={styles.headerIconBadge}>
                <RepeatIcon size={20} />
              </div>
              <div>
                <div className={styles.titleRow}>
                  <h1 className={styles.title}>{pageTitle}</h1>
                  {activeCount > 0 && (
                    <span className={styles.headerActivePill}>
                      <span className={styles.headerActiveDot} />
                      {isEn ? `${activeCount} active` : `${activeCount} đang chạy`}
                    </span>
                  )}
                </div>
                <p className={styles.subtitle}>{pageDescription}</p>
              </div>
            </div>
            <div className={styles.headerActions}>
              <ThemeToggle variant="icon" size="sm" />
              {createScheduleButton}
            </div>
          </header>
        )}

        <div className={styles.controlsBar}>
          <div className={styles.controlsInner}>
            <div className={styles.searchAndDemoRow}>
              <SearchInputBar
                id="recurring-search"
                className={styles.searchBarFlex}
                value={searchQuery}
                onChange={(val) => {
                  setSearchQuery(val);
                  rulesPagination.resetPagination();
                }}
                placeholder={isEn ? 'Search recurring schedules by title or project...' : 'Tìm kiếm lịch định kỳ theo tên hoặc dự án...'}
              />

              <div className={styles.scheduleActions}>
                {import.meta.env.DEV && (
                  <div className={styles.simBar}>
                    {isMobile ? (
                      <input
                        type="date"
                        className={styles.simDateInput}
                        aria-label={isEn ? 'Cron test date' : 'Ngày chạy thử Cron'}
                        value={simDate}
                        onChange={(event) => setSimDate(event.target.value)}
                      />
                    ) : (
                      <>
                        <span className={styles.simLabel}>{isEn ? 'Test date:' : 'Giả lập ngày:'}</span>
                        <div style={{ width: 146 }}>
                          <DatePicker value={simDate} onChange={setSimDate} placeholder="YYYY-MM-DD" />
                        </div>
                      </>
                    )}
                    <button
                      type="button"
                      className={styles.simBtn}
                      aria-label={isEn ? 'Run Cron simulation' : 'Chạy thử Cron'}
                      disabled={simulateCron.isPending || !simDate}
                      onClick={async () => {
                        try {
                          const res = await simulateCron.mutateAsync(simDate);
                          toast.success(
                            isEn
                              ? `Simulated ${res.simulated_date}: generated ${res.spawned_count} task(s)`
                              : `Đã chạy thử ngày ${formatShortRecurringDate(res.simulated_date, isEn)}: tự động tạo ${res.spawned_count} công việc`
                          );
                          const [y, m, d] = simDate.split('-').map(Number);
                          const next = new Date(y, m - 1, d + 1, 12, 0, 0, 0);
                          const pad = (n: number) => String(n).padStart(2, '0');
                          setSimDate(`${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`);
                        } catch (err: unknown) {
                          toast.error(err instanceof Error ? err.message : 'Simulation failed');
                        }
                      }}
                    >
                      {simulateCron.isPending ? '...' : isMobile ? 'Cron' : (isEn ? 'Run Cron' : 'Chạy thử Cron')}
                    </button>
                  </div>
                )}
                {isMobile && createScheduleButton}
              </div>
            </div>

            <div className={styles.tabsRow}>
              <SlidingPillTrack activeKey={activeTab} className={styles.tabsGroup} pillClassName={styles.tabSlidingPill}>
                {(
                  [
                    { key: 'all' as const, label: isEn ? 'All' : 'Tất cả', count: rules.length },
                    { key: 'active' as const, label: isEn ? 'Active' : 'Đang chạy', count: activeCount },
                    { key: 'paused' as const, label: isEn ? 'Paused' : 'Tạm dừng', count: pausedCount },
                  ]
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    data-active={activeTab === tab.key}
                    className={`${styles.tabBtn} ${activeTab === tab.key ? styles.tabBtnActive : ''}`}
                    onClick={() => {
                      setActiveTab(tab.key);
                      rulesPagination.resetPagination();
                    }}
                  >
                    <span>{tab.label}</span>
                    <span className={styles.tabBadge}>{tab.count}</span>
                  </button>
                ))}
              </SlidingPillTrack>
            </div>

            <PaginationToolbar
              modeOnly={isMobile}
              mode={rulesPagination.mode}
              startIndex={rulesPagination.startIndex}
              endIndex={rulesPagination.endIndex}
              visibleCount={rulesPagination.visibleCount}
              totalItems={rulesPagination.totalItems}
              itemLabel={isEn ? 'schedules' : 'lịch định kỳ'}
              pageSize={rulesPagination.pageSize}
              pageSizeOptions={rulesPagination.pageSizeOptions}
              onPageSizeChange={rulesPagination.handlePageSizeChange}
              onModeChange={rulesPagination.handleModeChange}
              selectId="recurring-page-size"
            />
          </div>
        </div>

        <div className={styles.contentArea}>
          <div className={styles.contentInner}>
            <div className={styles.content}>
              {isLoading ? (
                <div className={styles.grid}>
                  <div className={styles.skeletonCard} />
                  <div className={styles.skeletonCard} />
                </div>
              ) : filteredRules.length === 0 ? (
                <div className={styles.emptyState}>
                  <div className={styles.emptyIconBox}>
                    <RepeatIcon size={28} />
                  </div>
                  <h3>
                    {activeTab === 'all'
                      ? (isEn ? 'No recurring schedules yet' : 'Chưa có lịch định kỳ nào')
                      : (isEn ? 'No schedules in this tab' : 'Không có lịch nào ở mục này')}
                  </h3>
                  <p>
                    {isEn
                      ? 'Create a recurring schedule to automatically generate tasks daily, weekly, monthly, or yearly.'
                      : 'Tạo lịch định kỳ để hệ thống tự động sinh công việc mới hàng ngày, hàng tuần, hàng tháng hoặc hàng năm.'}
                  </p>
                  {activeTab === 'all' && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setCreateModalOpen(true)}
                    >
                      + {isEn ? 'Create your first schedule' : 'Tạo lịch định kỳ đầu tiên'}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className={styles.grid}>
                    {rulesPagination.displayedItems.map((rule) => (
                      <RecurringRuleCard
                        key={rule.id}
                        rule={rule}
                        isEn={isEn}
                        variant="page"
                        styles={styles}
                        alreadyCreatedToday={createdTodayRuleIds.has(rule.id)}
                        actions={actions}
                      />
                    ))}
                  </div>

                  <PaginationFooter
                    mode={rulesPagination.mode}
                    currentPage={rulesPagination.currentPage}
                    totalPages={rulesPagination.totalPages}
                    pageNumbers={rulesPagination.pageNumbers}
                    visibleCount={rulesPagination.visibleCount}
                    totalItems={rulesPagination.totalItems}
                    onGoToPage={rulesPagination.goToPage}
                    onLoadMore={rulesPagination.handleLoadMore}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      </main>

      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title={isEn ? 'New Recurring Task' : 'Tạo công việc định kỳ mới'}
        maxWidth="760px"
      >
        <TaskForm
          defaultStatus="todo"
          onSuccess={() => setCreateModalOpen(false)}
          onCancel={() => setCreateModalOpen(false)}
        />
      </Modal>

      <Modal
        isOpen={Boolean(actions.editingRule)}
        onClose={() => actions.setEditingRule(null)}
        title={isEn ? 'Edit Recurring Schedule' : 'Chỉnh sửa lịch định kỳ'}
        maxWidth="560px"
      >
        {actions.editingRule && (
          <RecurringEditForm
            isEn={isEn}
            projects={projects}
            styles={styles}
            actions={actions}
            cancelLabel={isEn ? 'Cancel' : 'Hủy'}
          />
        )}
      </Modal>
    </div>
  );
}
