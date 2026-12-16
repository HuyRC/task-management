import { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import MobilePageNavigation from '../components/common/MobilePageNavigation';
import { toast } from 'sonner';
import { useAuthStore } from '../store/authStore';
import {
  useNotificationsList,
  useUnreadNotificationCount,
  useMarkNotificationAsRead,
  useMarkAllNotificationsAsRead,
  useDeleteNotification,
  useClearReadNotifications,
} from '../hooks/useNotifications';
import type { Notification } from '../types';
import { BrandLogo, NotificationBellIcon } from '../components/common/Icons';
import { UserAvatar } from '../components/common/UserAvatar';
import { useListPagination } from '../hooks/useListPagination';
import { useMobileViewport } from '../hooks/useMobileViewport';
import { SlidingPillTrack } from '../components/common/SlidingPillTrack';
import {
  SearchInputBar,
  PaginationToolbar,
  PaginationFooter,
} from '../components/common/filters/ListSearchAndPagination';
import {
  groupNotificationsByDate,
  renderNotifIcon,
  cleanNotificationTitle,
  formatNotificationTime,
} from '../components/notifications/notificationUtils';
import styles from './NotificationsPage.module.css';

type Tab = 'all' | 'unread' | 'read';
const CONFIRMATION_TIMEOUT_MS = 3000;

export default function NotificationsPage() {
  const { t, i18n } = useTranslation();
  const isMobile = useMobileViewport();
  const navigate = useNavigate();
  const { user, signOut } = useAuthStore();

  const [activeTab, setActiveTab] = useState<Tab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearRead, setConfirmClearRead] = useState(false);
  const [bulkActionsOpen, setBulkActionsOpen] = useState(false);
  const bulkActionsRef = useRef<HTMLDivElement>(null);
  const bulkActionsTriggerRef = useRef<HTMLButtonElement>(null);
  const [openCardActionsId, setOpenCardActionsId] = useState<string | null>(null);
  const openCardActionsRef = useRef<HTMLDivElement>(null);
  const searchPlaceholder = isMobile
    ? i18n.language.startsWith('vi')
      ? 'Tìm theo tiêu đề, nội dung...'
      : 'Search by title or content...'
    : i18n.language.startsWith('vi')
      ? 'Tìm kiếm thông báo theo tiêu đề, nội dung hoặc công việc...'
      : 'Search notifications by title, body, or task...';

  useEffect(() => {
    if (!isMobile || !openCardActionsId) return;

    const handleOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && openCardActionsRef.current?.contains(event.target)) return;
      setOpenCardActionsId(null);
      setConfirmDeleteId(null);
    };

    document.addEventListener('pointerdown', handleOutsidePointer);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer);
  }, [isMobile, openCardActionsId]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timeout = window.setTimeout(() => setConfirmDeleteId(null), CONFIRMATION_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [confirmDeleteId]);

  useEffect(() => {
    if (!confirmClearRead) return;
    const timeout = window.setTimeout(() => setConfirmClearRead(false), CONFIRMATION_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [confirmClearRead]);

  useEffect(() => {
    if (!isMobile || !bulkActionsOpen) return;

    const handleOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && bulkActionsRef.current?.contains(event.target)) return;
      setBulkActionsOpen(false);
      setConfirmClearRead(false);
    };

    document.addEventListener('pointerdown', handleOutsidePointer);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer);
  }, [isMobile, bulkActionsOpen]);

  const { data: notifications = [], isLoading, isFetching, refetch } = useNotificationsList();
  const unreadCount = useUnreadNotificationCount();

  const markAsReadMutation = useMarkNotificationAsRead();
  const markAllMutation = useMarkAllNotificationsAsRead();
  const deleteMutation = useDeleteNotification();
  const clearReadMutation = useClearReadNotifications();

  // Filter list by active tab + search query
  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((notif) => {
      if (activeTab === 'unread' && notif.is_read) return false;
      if (activeTab === 'read' && !notif.is_read) return false;
      if (!q) return true;
      return (
        notif.title.toLowerCase().includes(q) ||
        (notif.body && notif.body.toLowerCase().includes(q)) ||
        (notif.task?.title && notif.task.title.toLowerCase().includes(q))
      );
    });
  }, [notifications, activeTab, searchQuery]);

  const notifPagination = useListPagination(filteredList, {
    storageKey: 'notifications_pagination',
    defaultPageSize: 10,
    pageSizeOptions: [10, 20, 30, 50],
  });

  const readCount = notifications.filter((n) => n.is_read).length;

  const closeBulkActions = () => {
    if (!isMobile) return;
    setBulkActionsOpen(false);
    setConfirmClearRead(false);
    bulkActionsTriggerRef.current?.focus();
  };

  const handleMarkAllRead = async () => {
    closeBulkActions();
    try {
      await markAllMutation.mutateAsync();
      toast.success(t('notifications_page.toast_marked_all_read'));
    } catch {
      toast.error('Không thể cập nhật thông báo');
    }
  };

  const handleClearRead = async () => {
    if (readCount === 0) return;
    if (!confirmClearRead) {
      setConfirmClearRead(true);
      return;
    }
    setConfirmClearRead(false);
    closeBulkActions();

    try {
      await clearReadMutation.mutateAsync();
      toast.success(t('notifications_page.toast_cleared_read'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi xoá thông báo';
      toast.error(msg);
    }
  };

  const handleToggleRead = async (notif: Notification, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenCardActionsId(null);
    setConfirmDeleteId(null);
    try {
      await markAsReadMutation.mutateAsync({ id: notif.id, is_read: !notif.is_read });
    } catch {
      toast.error('Không thể cập nhật trạng thái');
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    setOpenCardActionsId(null);
    try {
      await deleteMutation.mutateAsync(id);
      toast.success(t('notifications_page.toast_deleted'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể xoá thông báo';
      toast.error(msg);
    }
  };

  const handleTaskClick = (notif: Notification) => {
    if (!notif.is_read) {
      markAsReadMutation.mutate({ id: notif.id, is_read: true });
    }
    if (notif.task?.title) {
      navigate(`/tasks?q=${encodeURIComponent(notif.task.title)}`);
    } else {
      navigate('/tasks');
    }
  };

  const refreshButton = (
    <button
      type="button"
      className={isMobile ? styles.bulkActionItem : styles.refreshButton}
      onClick={() => {
        closeBulkActions();
        void refetch();
      }}
      disabled={isFetching}
      title={t('notifications_page.refresh')}
      aria-label={t('notifications_page.refresh')}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ animation: isFetching ? 'spin 1s linear infinite' : 'none' }}
        aria-hidden="true"
      >
        <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
      </svg>
      {isMobile && <span>{t('notifications_page.refresh')}</span>}
    </button>
  );

  const markAllButton = (
    <button
      type="button"
      className={isMobile ? styles.bulkActionItem : styles.btnSecondary}
      onClick={handleMarkAllRead}
      disabled={unreadCount === 0 || markAllMutation.isPending}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 6L7 17l-5-5" />
        <path d="m22 10-7.5 7.5L13 16" />
      </svg>
      <span>{t(isMobile ? 'notifications_page.mark_all_read_short' : 'notifications_page.mark_all_read')}</span>
    </button>
  );

  const clearReadLabel = confirmClearRead
    ? t(isMobile ? 'notifications_page.confirm_clear_read_short' : 'task_list.confirm_action')
    : t(isMobile ? 'notifications_page.clear_read_short' : 'notifications_page.clear_read');

  const clearReadButton = (
    <button
      type="button"
      className={isMobile
        ? `${styles.bulkActionItem} ${confirmClearRead ? styles.bulkActionConfirm : ''}`
        : `${styles.btnDangerOutline} ${confirmClearRead ? styles.btnDangerConfirm : ''}`}
      onClick={handleClearRead}
      disabled={readCount === 0 || clearReadMutation.isPending}
      title={confirmClearRead ? t('task_list.confirm_delete_hint') : undefined}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      </svg>
      <span>{clearReadLabel}</span>
    </button>
  );

  const pageHeading = (
    <div className={styles.headerInfo}>
      <h1>
        <span>{t('notifications_page.title')}</span>
        {unreadCount > 0 && (
          <span className={styles.headerUnreadPill}>
            {unreadCount} {i18n.language.startsWith('vi') ? 'mới' : 'new'}
          </span>
        )}
      </h1>
      <p>{t('notifications_page.subtitle')}</p>
    </div>
  );

  return (
    <div className={styles.page} data-mobile-navigation-page>
      {/* Sidebar */}
      <MobilePageNavigation
        sidebarClassName={styles.sidebar}
        title={t('notifications_page.title')}
        subtitle={unreadCount > 0 ? `${unreadCount} ${i18n.language.startsWith('vi') ? 'mới' : 'new'}` : undefined}
      >
        <div className={styles.sidebarBrand}>
          <BrandLogo size={28} />
          <span className={styles.sidebarName}>Task Manager</span>
        </div>

        <nav className={styles.sidebarNav}>
          {/* Tasks nav */}
          <button
            type="button"
            className={styles.navItem}
            onClick={() => navigate('/tasks')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
              <path d="M9 12l2 2 4-4" /><path d="M9 17h6" />
            </svg>
            <span>{t('common.all_tasks')}</span>
          </button>

          {/* Notifications nav — active */}
          <button
            type="button"
            className={`${styles.navItem} ${styles.navItemActive}`}
          >
            <NotificationBellIcon size={18} count={unreadCount} />
            <span>{t('common.notifications')}</span>
          </button>

          {/* Recurring nav */}
          <button
            type="button"
            className={styles.navItem}
            onClick={() => navigate('/recurring')}
            title={t('common.recurring')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m17 2 4 4-4 4" />
              <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
              <path d="m7 22-4-4 4-4" />
              <path d="M21 13v1a4 4 0 0 1-4 4H3" />
            </svg>
            <span>{t('common.recurring')}</span>
          </button>

          {/* Projects nav */}
          <button
            type="button"
            className={styles.navItem}
            onClick={() => navigate('/projects')}
            title={t('common.projects')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
            <span>{t('common.projects')}</span>
          </button>

          <div style={{ height: 1, background: 'var(--color-sidebar-border)', margin: '6px 8px' }} />

          {/* Dashboard nav */}
          <button
            type="button"
            className={styles.navItem}
            onClick={() => navigate('/dashboard')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            <span>{t('dashboard.title')}</span>
          </button>

          {/* Account nav */}
          <button
            type="button"
            className={styles.navItem}
            onClick={() => navigate('/account')}
          >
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
            <button
              type="button"
              className={styles.logoutBtn}
              onClick={signOut}
              title={t('common.logout')}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </MobilePageNavigation>

      {/* Main Content */}
      <main className={styles.mainContainer}>
        {!isMobile && (
          <div className={styles.headerBar}>
            {pageHeading}
            <div className={styles.headerActions}>
              {refreshButton}
              {markAllButton}
              {clearReadButton}
            </div>
          </div>
        )}

        <div className={styles.controlsBar}>
          <div className={styles.controlsInner}>
            <SearchInputBar
              id="notifications-search"
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val);
                notifPagination.resetPagination();
              }}
              placeholder={searchPlaceholder}
            />

            {/* Filter Tabs */}
            <div className={styles.tabsRow}>
              <SlidingPillTrack activeKey={activeTab} className={styles.tabsContainer} pillClassName={styles.tabSlidingPill}>
                <button
                  type="button"
                  data-active={activeTab === 'all'}
                  className={`${styles.tabBtn} ${activeTab === 'all' ? styles.tabBtnActive : ''}`}
                  onClick={() => {
                    setActiveTab('all');
                    notifPagination.resetPagination();
                  }}
                >
                  <span>{t('notifications_page.tab_all')}</span>
                  <span className={styles.tabBadge}>{notifications.length}</span>
                </button>
                <button
                  type="button"
                  data-active={activeTab === 'unread'}
                  className={`${styles.tabBtn} ${activeTab === 'unread' ? styles.tabBtnActive : ''}`}
                  onClick={() => {
                    setActiveTab('unread');
                    notifPagination.resetPagination();
                  }}
                >
                  <span>{t('notifications_page.tab_unread')}</span>
                  <span className={styles.tabBadge}>{unreadCount}</span>
                </button>
                <button
                  type="button"
                  data-active={activeTab === 'read'}
                  className={`${styles.tabBtn} ${activeTab === 'read' ? styles.tabBtnActive : ''}`}
                  onClick={() => {
                    setActiveTab('read');
                    notifPagination.resetPagination();
                  }}
                >
                  <span>{t('notifications_page.tab_read')}</span>
                  <span className={styles.tabBadge}>{readCount}</span>
                </button>
              </SlidingPillTrack>
              {isMobile && (
                <div
                  className={styles.bulkActions}
                  ref={bulkActionsRef}
                  onKeyDown={(event) => {
                    if (!bulkActionsOpen || event.key !== 'Escape') return;
                    event.stopPropagation();
                    closeBulkActions();
                  }}
                >
                  <button
                    type="button"
                    ref={bulkActionsTriggerRef}
                    className={styles.bulkActionsTrigger}
                    aria-label={t('notifications_page.card_actions')}
                    aria-expanded={bulkActionsOpen}
                    aria-controls="notification-bulk-actions"
                    onClick={() => {
                      if (bulkActionsOpen) closeBulkActions();
                      else {
                        setConfirmClearRead(false);
                        setBulkActionsOpen(true);
                      }
                    }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <circle cx="5" cy="12" r="1.6" />
                      <circle cx="12" cy="12" r="1.6" />
                      <circle cx="19" cy="12" r="1.6" />
                    </svg>
                  </button>
                  <div id="notification-bulk-actions" className={styles.bulkActionsDropdown} hidden={!bulkActionsOpen}>
                    {markAllButton}
                    {refreshButton}
                    {clearReadButton}
                  </div>
                </div>
              )}
            </div>

            <PaginationToolbar
              modeOnly={isMobile}
              mode={notifPagination.mode}
              startIndex={notifPagination.startIndex}
              endIndex={notifPagination.endIndex}
              visibleCount={notifPagination.visibleCount}
              totalItems={notifPagination.totalItems}
              itemLabel={i18n.language.startsWith('vi') ? 'thông báo' : 'notifications'}
              pageSize={notifPagination.pageSize}
              pageSizeOptions={notifPagination.pageSizeOptions}
              onPageSizeChange={notifPagination.handlePageSizeChange}
              onModeChange={notifPagination.handleModeChange}
              selectId="notifications-page-size"
            />
          </div>
        </div>

        <div className={styles.contentArea}>
          <div className={styles.contentInner}>
            {/* Content / List */}
            {isLoading ? (
              <div className={styles.list}>
                <div className={styles.skeletonCard} />
                <div className={styles.skeletonCard} />
                <div className={styles.skeletonCard} />
              </div>
            ) : filteredList.length === 0 ? (
              <div className={styles.emptyState}>
                <div className={styles.emptyIconCircle}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                </div>
                <h3 className={styles.emptyTitle}>
                  {activeTab === 'unread'
                    ? t('notifications_page.empty_unread_title')
                    : activeTab === 'read'
                      ? t('notifications_page.empty_read_title')
                      : t('notifications_page.empty_all_title')}
                </h3>
                <p className={styles.emptyDesc}>
                  {activeTab === 'unread'
                    ? t('notifications_page.empty_unread_desc')
                    : activeTab === 'read'
                      ? t('notifications_page.empty_read_desc')
                      : t('notifications_page.empty_all_desc')}
                </p>
              </div>
            ) : (
              <div className={styles.groupsContainer}>
                {groupNotificationsByDate(notifPagination.displayedItems, i18n.language).map((group) => (
                  <section key={group.key} className={styles.groupSection}>
                    <div className={styles.groupHeader}>
                      <span className={styles.groupLabel}>{group.label}</span>
                      <span className={styles.groupCount}>{group.items.length}</span>
                      <div className={styles.groupDivider} />
                    </div>

                    <div className={styles.list}>
                      {group.items.map((notif) => {
                        const isOverdue = notif.type === 'overdue';
                        const isDueSoon = notif.type === 'due_soon';
                        const actionsOpen = isMobile && openCardActionsId === notif.id;
                        const toggleReadLabel = t(notif.is_read ? 'notifications_page.mark_as_unread' : 'notifications_page.mark_as_read');

                        return (
                          <div
                            key={notif.id}
                            className={`
                          ${styles.card}
                          ${actionsOpen ? styles.cardActionsOpen : ''}
                          ${!notif.is_read ? styles.cardUnread : ''}
                          ${isOverdue ? styles.cardOverdue : isDueSoon ? styles.cardDueSoon : styles.cardGeneral}
                        `}
                            onClick={() => {
                              if (!notif.is_read) {
                                markAsReadMutation.mutate({ id: notif.id, is_read: true });
                              }
                            }}
                            style={{ cursor: notif.task_id ? 'pointer' : 'default' }}
                          >
                            {/* Left Icon */}
                            <div
                              className={`
                            ${styles.iconWrapper}
                            ${isOverdue ? styles.iconOverdue : isDueSoon ? styles.iconDueSoon : styles.iconGeneral}
                          `}
                            >
                              {renderNotifIcon(notif)}
                            </div>

                            {/* Body Content */}
                            <div className={styles.cardBody}>
                              <div className={styles.cardHeaderRow}>
                                <h4 className={styles.cardTitle}>{cleanNotificationTitle(notif.title)}</h4>

                                {!notif.is_read && <span className={styles.unreadDot} title="Chưa đọc" />}

                                <span
                                  className={`
                                ${styles.badge}
                                ${isOverdue ? styles.badgeOverdue : isDueSoon ? styles.badgeDueSoon : styles.badgeGeneral}
                              `}
                                >
                                  {isOverdue
                                    ? t('notifications_page.badge_overdue')
                                    : isDueSoon
                                      ? t('notifications_page.badge_due_soon')
                                      : t('notifications_page.badge_general')}
                                </span>

                                <span className={styles.timestamp}>
                                  {formatNotificationTime(notif.created_at, i18n.language)}
                                </span>
                              </div>

                              {notif.body && <p className={styles.cardText}>{notif.body}</p>}

                              {/* Task Reference Link */}
                              {notif.task_id && (
                                <div className={styles.cardFooter}>
                                  <button
                                    type="button"
                                    className={styles.taskChip}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleTaskClick(notif);
                                    }}
                                    title={t('notifications_page.view_task')}
                                  >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                                      <polyline points="15 3 21 3 21 9" />
                                      <line x1="10" y1="14" x2="21" y2="3" />
                                    </svg>
                                    <span>
                                      {notif.task?.title
                                        ? notif.task.title
                                        : t('notifications_page.view_task')}
                                    </span>
                                  </button>
                                </div>
                              )}
                            </div>

                            <div
                              className={styles.cardActions}
                              ref={actionsOpen ? openCardActionsRef : undefined}
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => {
                                if (!actionsOpen || event.key !== 'Escape') return;
                                event.stopPropagation();
                                event.currentTarget.querySelector('button')?.focus();
                                setOpenCardActionsId(null);
                                setConfirmDeleteId(null);
                              }}
                            >
                              {isMobile && (
                                <button
                                  type="button"
                                  className={styles.cardActionsTrigger}
                                  aria-label={t('notifications_page.card_actions')}
                                  aria-expanded={actionsOpen}
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    setOpenCardActionsId(actionsOpen ? null : notif.id);
                                  }}
                                >
                                  <span aria-hidden="true">⋯</span>
                                </button>
                              )}
                              {(!isMobile || actionsOpen) && (
                                <div className={styles.cardActionButtons}>
                                  <button
                                    type="button"
                                    className={styles.iconBtn}
                                    onClick={(e) => handleToggleRead(notif, e)}
                                    title={toggleReadLabel}
                                  >
                                    {notif.is_read ? (
                                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="12" cy="12" r="9" />
                                        <path d="M12 8v4l2.5 2.5" />
                                      </svg>
                                    ) : (
                                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="20 6 9 17 4 12" />
                                      </svg>
                                    )}
                                    {isMobile && <span>{toggleReadLabel}</span>}
                                  </button>

                                  <button
                                    type="button"
                                    className={`${styles.iconBtn} ${styles.iconBtnDanger} ${confirmDeleteId === notif.id ? styles.iconBtnConfirm : ''}`}
                                    onClick={(e) => handleDelete(notif.id, e)}
                                    aria-label={t(confirmDeleteId === notif.id ? 'task_list.confirm_action' : 'notifications_page.delete')}
                                    title={t(confirmDeleteId === notif.id ? 'task_list.confirm_delete_hint' : 'notifications_page.delete')}
                                    disabled={deleteMutation.isPending}
                                  >
                                    {confirmDeleteId === notif.id ? t('task_list.confirm_action') : (
                                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="3 6 5 6 21 6" />
                                        <path d="M19 6v14a2 2 0 0 1-2 2H7V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                      </svg>
                                    )}
                                    {isMobile && confirmDeleteId !== notif.id && <span>{t('notifications_page.delete')}</span>}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}

                <PaginationFooter
                  mode={notifPagination.mode}
                  currentPage={notifPagination.currentPage}
                  totalPages={notifPagination.totalPages}
                  pageNumbers={notifPagination.pageNumbers}
                  visibleCount={notifPagination.visibleCount}
                  totalItems={notifPagination.totalItems}
                  onGoToPage={notifPagination.goToPage}
                  onLoadMore={notifPagination.handleLoadMore}
                />
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
