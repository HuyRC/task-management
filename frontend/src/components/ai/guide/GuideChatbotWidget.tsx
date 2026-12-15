import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../../store/authStore';
import { useGuideViewStore } from '../../../hooks/useGuideView';
import { sendGuideChatMessage, type GuideChatMessage } from '../../../api/ai';
import FeedbackForm, { FeedbackIcon } from './FeedbackForm';
import styles from './GuideChatbotWidget.module.css';

interface ChatItem extends GuideChatMessage {
  id: string;
  isError?: boolean;
}

const MAX_STORED_MESSAGES = 24;
let msgSeq = 0;

function nextMsgId(prefix: 'u' | 'a' | 'e'): string {
  msgSeq += 1;
  return `${prefix}-${msgSeq}`;
}

function getStorageKey(userId: string): string {
  return `guide_chatbot_history:${userId}`;
}

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className={styles.inlineCode}>
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function SafeMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let listOrdered = false;

  const flushList = (keyPrefix: number) => {
    if (listItems.length === 0) return;
    const Tag = listOrdered ? 'ol' : 'ul';
    blocks.push(
      <Tag key={`list-${keyPrefix}`} className={styles.msgList}>
        {listItems.map((item, i) => (
          <li key={i}>{renderInlineFormatting(item)}</li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    const orderedMatch = line.match(/^\d+[.)]\s+(.+)$/);
    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);

    if (orderedMatch) {
      if (listItems.length > 0 && !listOrdered) flushList(idx);
      listOrdered = true;
      listItems.push(orderedMatch[1]);
      return;
    }

    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) flushList(idx);
      listOrdered = false;
      listItems.push(bulletMatch[1]);
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className={styles.msgParagraph}>
        {renderInlineFormatting(line)}
      </p>
    );
  });

  flushList(lines.length);
  return <>{blocks}</>;
}

function getRoutePromptKeys(pathname: string): string[] {
  if (pathname.startsWith('/projects')) {
    return ['projects_1', 'projects_2', 'tasks_1'];
  }
  if (pathname.startsWith('/recurring')) {
    return ['recurring_1', 'recurring_2', 'tasks_1'];
  }
  if (pathname.startsWith('/dashboard')) {
    return ['dashboard_1', 'tasks_1', 'account_2'];
  }
  if (pathname.startsWith('/account')) {
    return ['account_1', 'account_2', 'tasks_1'];
  }
  return ['tasks_1', 'tasks_2', 'tasks_3'];
}

export default function GuideChatbotWidget() {
  const { user, needsMfaVerification, isRecoveryMode } = useAuthStore();
  if (!user?.id || needsMfaVerification || isRecoveryMode) return null;
  return <AccountGuideWidget key={user.id} userId={user.id} />;
}

function AccountGuideWidget({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();

  const [viewMode, setViewMode] = useState<'chat' | 'feedback' | null>(null);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatItem[]>(() => {
    try {
      const parsed: unknown = JSON.parse(sessionStorage.getItem(getStorageKey(userId)) ?? '[]');
      return Array.isArray(parsed) ? parsed.slice(-MAX_STORED_MESSAGES) : [];
    } catch {
      return [];
    }
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!userId) return;
    try {
      sessionStorage.setItem(
        getStorageKey(userId),
        JSON.stringify(messages.slice(-MAX_STORED_MESSAGES))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, userId]);

  useEffect(() => {
    if (viewMode === 'chat') {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, viewMode, isSending]);

  useEffect(() => {
    if (viewMode === 'chat') {
      const timer = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
  }, [viewMode]);

  useEffect(() => {
    return () => {
      const controller = abortRef.current;
      abortRef.current = null;
      controller?.abort();
    };
  }, []);

  const promptSuggestions = useMemo(
    () => [...getRoutePromptKeys(location.pathname), 'feedback_images'].map(
      (key) => t(`chatbot.prompts.${key}`)
    ),
    [location.pathname, t]
  );

  const lang: 'vi' | 'en' = i18n.language.startsWith('en') ? 'en' : 'vi';

  const handleSend = async (rawText?: string) => {
    const trimmed = (rawText ?? input).trim();
    if (!trimmed || abortRef.current) return;

    const userItem: ChatItem = {
      id: nextMsgId('u'),
      role: 'user',
      content: trimmed,
    };

    const historyForApi: GuideChatMessage[] = messages
      .filter((m) => m.role === 'user')
      .slice(-10)
      .map(({ role, content }) => ({ role, content }));

    const controller = new AbortController();
    abortRef.current = controller;
    setMessages((prev) => [...prev, userItem]);
    if (!rawText) setInput('');
    setIsSending(true);

    try {
      const activeView = useGuideViewStore.getState().active;
      const res = await sendGuideChatMessage(
        {
          message: trimmed,
          history: historyForApi,
          current_route: location.pathname,
          current_view: activeView?.locationKey === location.key ? activeView.view : undefined,
          language: lang,
        },
        controller.signal
      );

      if (abortRef.current !== controller) return;
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId('a'),
          role: 'assistant',
          content: res.reply,
        },
      ]);
    } catch (err: unknown) {
      if (abortRef.current !== controller) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const errMsg = err instanceof Error && err.message ? err.message : t('chatbot.error_generic');
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId('e'),
          role: 'assistant',
          content: errMsg,
          isError: true,
        },
      ]);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsSending(false);
      }
    }
  };

  const handleClear = () => {
    const controller = abortRef.current;
    abortRef.current = null;
    controller?.abort();
    setIsSending(false);
    setMessages([]);
    if (userId) {
      sessionStorage.removeItem(getStorageKey(userId));
    }
  };

  return (
    <div className={styles.wrapper} aria-label={t('chatbot.title')}>
      {viewMode === 'chat' && (
        <section className={styles.panel}>
          <header className={styles.header}>
            <div className={styles.headerLeft}>
              <div className={styles.botBadge} aria-hidden="true">
                                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 8V4H8" />
                    <rect width="16" height="12" x="4" y="8" rx="2" />
                    <path d="M2 14h2" />
                    <path d="M20 14h2" />
                    <path d="M15 13v2" />
                    <path d="M9 13v2" />
                  </svg>
              </div>
              <div className={styles.headerTitles}>
                <div className={styles.title}>
                  {t('chatbot.title')}
                </div>
                <div className={styles.subtitle}>
                  {t('chatbot.subtitle')}
                </div>
              </div>
            </div>

            <div className={styles.headerActions}>
              {messages.length > 0 && (
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={handleClear}
                  title={t('chatbot.clear')}
                  aria-label={t('chatbot.clear')}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setViewMode(null)}
                title={t('chatbot.close')}
                aria-label={t('chatbot.close')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>
          </header>

          <div ref={scrollRef} className={styles.messages}>
            <div className={`${styles.bubble} ${styles.assistantBubble}`}>
              <SafeMarkdown content={t('chatbot.welcome')} />
            </div>

            {messages.length === 0 && (
              <div className={styles.promptsBox}>
                <div className={styles.promptsLabel}>{t('chatbot.prompts_label')}</div>
                {promptSuggestions.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className={styles.promptChip}
                    disabled={isSending}
                    onClick={() => void handleSend(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`${styles.bubble} ${
                  msg.role === 'user'
                    ? styles.userBubble
                    : msg.isError
                      ? styles.errorBubble
                      : styles.assistantBubble
                }`}
              >
                {msg.role === 'user' ? msg.content : <SafeMarkdown content={msg.content} />}
              </div>
            ))}

            {isSending && (
              <div className={`${styles.bubble} ${styles.assistantBubble}`} aria-label={t('chatbot.typing')}>
                <div className={styles.typingDots}>
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}
          </div>

          <form
            className={styles.inputBar}
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
          >
            <input
              ref={inputRef}
              type="text"
              className={styles.input}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('chatbot.input_placeholder')}
              maxLength={2000}
              disabled={isSending}
            />
            <button
              type="submit"
              className={styles.sendBtn}
              disabled={!input.trim() || isSending}
            >
              {t('chatbot.send')}
            </button>
          </form>
        </section>
      )}

      <FeedbackForm open={viewMode === 'feedback'}
        onClose={() => setViewMode(mode => mode === 'feedback' ? null : mode)} />

      {!viewMode && (
        <div className={styles.launchers}>
          <button
            type="button"
            className={styles.feedbackFab}
            onClick={() => setViewMode('feedback')}
            aria-label={t('chatbot.feedback_btn')}
            title={t('chatbot.feedback_btn')}
          >
            <FeedbackIcon size={22} />
          </button>
          <button
            type="button"
            className={styles.fab}
            onClick={() => setViewMode('chat')}
            aria-label={t('chatbot.fab_label')}
            title={t('chatbot.fab_label')}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="4" y="8" width="16" height="12" rx="3" />
              <path d="M12 8V4H9M2 14h2m16 0h2M9 13v2m6-2v2" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
