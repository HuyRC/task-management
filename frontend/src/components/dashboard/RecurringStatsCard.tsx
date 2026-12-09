import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { RecurringStats } from '../../api/analytics';
import { formatRecurrenceSummary } from '../../utils/recurrenceLabel';
import { ONE_OFF_COLOR, THROUGHPUT_COLOR, shareLabel } from './dashboardConstants';
import styles from '../../pages/DashboardPage.module.css';

interface RecurringStatsCardProps {
  isEn: boolean;
  recurring: RecurringStats | undefined;
}

export function RecurringStatsCard({ isEn, recurring }: RecurringStatsCardProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const recTotal = recurring?.recurring_total ?? 0;
  const recDone = recurring?.recurring_completed ?? 0;
  const oneTotal = recurring?.one_off_total ?? 0;
  const oneDone = recurring?.one_off_completed ?? 0;
  const recPct = recTotal > 0 ? Math.round((recDone / recTotal) * 100) : 0;
  const onePct = oneTotal > 0 ? Math.round((oneDone / oneTotal) * 100) : 0;
  const ratioTotal = recTotal + oneTotal;
  const recShare = ratioTotal > 0 ? Math.round((recTotal / ratioTotal) * 100) : 0;
  const oneShare = ratioTotal > 0 ? 100 - recShare : 0;
  const activeRuleList = (recurring?.active_rule_list ?? []).slice(0, 3);

  const formatNextDayMonth = (iso: string) => {
    const [, m, d] = iso.slice(0, 10).split('-');
    return isEn ? `${m}/${d}` : `${d}/${m}`;
  };

  return (
    <div className={styles.chartCard}>
      <div className={styles.chartHeader}>
        <div>
          <p className={styles.chartTitle}>{t('dashboard.recurring_title')}</p>
          <p className={styles.chartSubtitle}>{t('dashboard.recurring_sub')}</p>
        </div>
      </div>
      <div className={styles.recurringGrid}>
        <div className={styles.recurringStat}>
          <div className={styles.recurringStatTop}>
            <span className={styles.recurringValue}>{recurring?.active_rules ?? 0}</span>
            <span className={styles.recurringIcon}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m17 2 4 4-4 4" />
                <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
                <path d="m7 22-4-4 4-4" />
                <path d="M21 13v1a4 4 0 0 1-4 4H3" />
              </svg>
            </span>
          </div>
          <span className={styles.recurringLabel}>{t('dashboard.active_rules')}</span>
          <div className={styles.recurringInlineRules}>
            {activeRuleList.length === 0 ? (
              <span className={styles.recurringHint}>{t('dashboard.recurring_no_active')}</span>
            ) : (
              activeRuleList.map((rule) => (
                <div
                  key={rule.id}
                  className={styles.recurringInlineRuleRow}
                  title={`${rule.title} — ${formatRecurrenceSummary(rule, isEn)}`}
                >
                  <span className={styles.recurringInlineRuleTitle}>{rule.title}</span>
                  {rule.next_occurrence && (
                    <span className={styles.recurringInlineRuleDate}>
                      {formatNextDayMonth(rule.next_occurrence)}
                    </span>
                  )}
                </div>
              ))
            )}
            <button
              type="button"
              className={styles.recurringViewAllBtn}
              onClick={() => navigate('/recurring')}
            >
              {t('dashboard.recurring_view_all')} →
            </button>
          </div>
        </div>

        <div className={styles.recurringStat}>
          <div className={styles.recurringStatTop}>
            <span className={styles.recurringValue}>{shareLabel(recDone, recTotal)}</span>
            <span className={styles.recurringIcon}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
                <path d="m9 16 2 2 4-4" />
              </svg>
            </span>
          </div>
          <span className={styles.recurringLabel}>{t('dashboard.recurring_tasks')}</span>
          <div className={styles.recurringProgressTrack}>
            <div
              className={styles.recurringProgressFill}
              style={{ width: `${recPct}%`, background: THROUGHPUT_COLOR }}
            />
          </div>
          <span className={styles.recurringHint}>
            {recTotal === 0
              ? t('dashboard.recurring_none_created')
              : t('dashboard.done_of', { done: recDone, total: recTotal })}
          </span>
        </div>

        <div className={styles.recurringStat}>
          <div className={styles.recurringStatTop}>
            <span className={styles.recurringValue}>{shareLabel(oneDone, oneTotal)}</span>
            <span className={styles.recurringIcon}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </span>
          </div>
          <span className={styles.recurringLabel}>{t('dashboard.one_off_tasks')}</span>
          <div className={styles.recurringProgressTrack}>
            <div
              className={styles.recurringProgressFill}
              style={{ width: `${onePct}%`, background: ONE_OFF_COLOR }}
            />
          </div>
          <span className={styles.recurringHint}>
            {oneTotal === 0
              ? t('dashboard.recurring_none_created')
              : t('dashboard.done_of', { done: oneDone, total: oneTotal })}
          </span>
          {oneTotal > 0 && oneDone === 0 && (
            <span className={styles.recurringNote}>
              {t('dashboard.recurring_waiting', { count: oneTotal })}
            </span>
          )}
        </div>
      </div>

      {ratioTotal > 0 && (
        <div className={styles.recurringRatioWrap}>
          <div className={styles.recurringRatioLabels}>
            <span className={styles.recurringRatioItem}>
              <span className={styles.legendDot} style={{ background: THROUGHPUT_COLOR }} />
              {t('dashboard.recurring_ratio_recurring', { count: recTotal, pct: recShare })}
            </span>
            <span className={styles.recurringRatioItem}>
              <span className={styles.legendDot} style={{ background: ONE_OFF_COLOR }} />
              {t('dashboard.recurring_ratio_one_off', { count: oneTotal, pct: oneShare })}
            </span>
          </div>
          <div className={styles.recurringRatioBar}>
            {recTotal > 0 && <span style={{ flex: recTotal, background: THROUGHPUT_COLOR }} />}
            {oneTotal > 0 && <span style={{ flex: oneTotal, background: ONE_OFF_COLOR }} />}
          </div>
        </div>
      )}
    </div>
  );
}
