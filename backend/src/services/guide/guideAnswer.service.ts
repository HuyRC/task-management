import type { GuideChatInput } from '../../schemas/ai.schema.js';
import { callAiChat } from '../ai/aiProvider.service.js';
import { guideArticles } from './guideArticles.js';
import { rankGuideCandidates } from './guideRanking.js';
import { calendarTopics, featureTopics, findNamedTopic, matchesTopic, normalizeGuideText, pageTopics, referencesTasksPage, taskTopics } from './guideTopics.js';

const CALENDAR = 'tasks.calendar';

const unknownReply = {
  vi: 'Tôi chưa thể xác nhận điều này từ hướng dẫn của ứng dụng.',
  en: 'I can’t confirm this from the app guide.',
};
const clarifyReply = {
  vi: 'Bạn muốn hướng dẫn cho trang hoặc chế độ xem nào?',
  en: 'Which page or view would you like help with?',
};


const screenReference = /\b((?:trang|tab|che do|man hinh)(?: hien tai| nay)|(?:this|current) (?:page|tab|view|screen)|o day|here)\b/;
const comparisonIntent = /\b(so sanh|khac nhau|compare|difference|versus|vs)\b/;


function activeScope({ current_route: route, current_view: view }: GuideChatInput) {
  if (route === '/tasks') {
    if (!view) return 'tasks';
    if (view === 'list' || view === 'kanban') return `tasks.${view}`;
    return `${CALENDAR}.${view}`;
  }
  if (route?.startsWith('/projects/')) {
    return view === 'list' || view === 'kanban' ? `projects.workspace.${view}` : 'projects.workspace';
  }
  if (route && ['/projects', '/recurring', '/dashboard', '/notifications', '/account'].includes(route)) {
    return route.slice(1);
  }
  return '';
}

function matchingScope(question: string, active: string, intent: GuideIntent): string | null {
  const tabs = calendarTopics.filter((topic) => matchesTopic(topic, question));
  const [, list, kanban, calendarPage] = taskTopics.map((topic) => matchesTopic(
    topic, topic.id === CALENDAR ? question.replace(/\blich (lap|dinh ky)\b/g, '') : question,
  ));
  const calendar = tabs.length > 0 || calendarPage;
  const taskPage = referencesTasksPage(question);

  if (kanban && calendar && !list && tabs.length === 0 &&
      (intent.kind === 'comparison' || /\b(va xem lich|and calendar)\b/.test(question))) {
    return 'tasks.compare';
  }
  if (tabs.length > 1 && !list && !kanban && intent.kind === 'comparison') {
    return 'tasks.calendar.compare-views';
  }
  if (tabs.length > 1 || Number(list) + Number(kanban) + Number(calendar) > 1) return null;
  if (tabs[0]) return tabs[0].id;
  if (calendar) return CALENDAR;
  if (list || kanban) {
    if (!taskPage && (active.startsWith('projects.workspace') || /\b(du an|project)\b/.test(question))) {
      return list ? 'projects.workspace.list' : 'projects.workspace.kanban';
    }
    return list ? 'tasks.list' : 'tasks.kanban';
  }

  if (/\b(gio yen lang|quiet hours|thoi gian nhac|reminder lead time|email nhac|email reminders?|(?:bat|tat|cai dat) (?:email )?(?:thong bao|nhac han)|(?:enable|disable|configure) (?:email )?(?:notifications|reminders))\b/.test(question)) {
    return 'account';
  }
  const matchingPages = pageTopics.filter((topic) => matchesTopic(topic, question)).map(({ id }) => id);
  if (matchingPages.includes('projects.workspace')) return 'projects.workspace';
  if (matchingPages.length === 2 && matchingPages.includes('dashboard') && matchingPages.includes('recurring')) {
    return 'dashboard';
  }
  if (matchingPages.length > 1) return null;
  if (matchingPages[0]) return matchingPages[0];
  if (taskPage) return 'tasks';
  if (/\b((tao|them|sua|xoa|cap nhat) (cong viec|task)|(create|add|edit|delete|update) (a |the )?task)\b/.test(question)) {
    return screenReference.test(question) && active ? active : 'tasks';
  }
  return screenReference.test(question) ? active : '';
}

function namedGuideScope(rawSubject: string, active: string) {
  const subject = rawSubject.replace(/^(?:(?:tinh nang |the |trang |chi tiet )+)/, '').trim();
  const tasksView = referencesTasksPage(subject) || /^(?:cong viec|tasks)\s+/.test(subject)
    || /\s+(?:cong viec|tasks)$/.test(subject);
  const tabName = subject.replace(/^(?:cong viec|tasks)\s+|\s+(?:cong viec|tasks)$/g, '');
  const match = findNamedTopic(subject) ?? findNamedTopic(tabName);
  if (!tasksView && (match === 'tasks.list' || match === 'tasks.kanban') && active.startsWith('projects.workspace')) {
    return `projects.workspace.${match.slice('tasks.'.length)}`;
  }
  return match;
}

type GuideIntent =
  | { kind: 'overview' | 'how-to'; subject: string }
  | { kind: 'comparison' | 'autosave' | 'operation' };

function identifyIntent(question: string): GuideIntent {
  if (comparisonIntent.test(question)) return { kind: 'comparison' };
  if (/\b(tu dong luu|tu luu|auto[- ]?save|save automatically)\b/.test(question)) return { kind: 'autosave' };
  const walkthrough = /^(?:cach (?:su dung|dung|hoat dong cua)|huong dan (?:toi )?(?:cach )?(?:su dung|dung)|how (?:do i |to )use)\s+(.+)$/.exec(question)
    ?? /^(.+?)\s+(?:hoat dong|van hanh) (?:the nao|nhu the nao|ra sao)$/.exec(question)
    ?? /^how (?:does|do)\s+(.+?)\s+work$/.exec(question);
  if (walkthrough) return { kind: 'how-to', subject: walkthrough[1] };
  const purpose = /^(.+?)\s+(?:la gi|dung de lam gi|co tac dung gi|co nhung chuc nang gi)$/.exec(question)
    ?? /^what (?:is|are)\s+(.+?)(?:\s+used for)?$/.exec(question);
  return purpose ? { kind: 'overview', subject: purpose[1] } : { kind: 'operation' };
}

interface GuideMetrics {
  retrievalMs: number;
  aiMs: number;
  attempts: number;
  candidates: number;
  sentCandidates: number;
  intent?: GuideIntent['kind'];
  provider?: 'groq' | 'gemini';
  outcome: 'answered' | 'clarify' | 'unknown' | 'error';
}

const FIRST_PASS_SIZE = 16;
const EXPANDED_PASS_SIZE = 32;

export async function answerGuideQuestion(input: GuideChatInput, classify = callAiChat) {
  const started = performance.now();
  const metrics: GuideMetrics = {
    retrievalMs: 0, aiMs: 0, attempts: 0, candidates: 0, sentCandidates: 0, outcome: 'error',
  };
  try {
    return await resolveGuideQuestion(input, classify, metrics);
  } finally {
    if (process.env.GUIDE_CHAT_METRICS === '1') {
      console.info('[guide-chat]', {
        ...metrics,
        retrievalMs: Math.round(metrics.retrievalMs),
        aiMs: Math.round(metrics.aiMs),
        totalMs: Math.round(performance.now() - started),
      });
    }
  }
}

async function resolveGuideQuestion(input: GuideChatInput, classify: typeof callAiChat, metrics: GuideMetrics) {
  const started = performance.now();
  const deadline = Date.now() + 25_000;
  const language = input.language ?? 'vi';
  const question = normalizeGuideText(input.message).replace(/[?.!]+$/, '').trim();
  const active = activeScope(input);
  const intent = identifyIntent(question);
  metrics.intent = intent.kind;
  const globalActions = featureTopics.filter((topic) => matchesTopic(topic, question)).map(({ id }) => id);
  const timeSlotQuestion = globalActions.length === 1 && globalActions[0] === 'general.time-slot';
  const scope = timeSlotQuestion ? 'general' : matchingScope(question, active, intent);
  const finish = (reply: string, outcome: GuideMetrics['outcome']) => {
    metrics.retrievalMs = performance.now() - started - metrics.aiMs;
    metrics.outcome = outcome;
    return metrics.provider ? { reply, provider: metrics.provider } : { reply };
  };

  let articleId: string | undefined;
  if (timeSlotQuestion && intent.kind === 'autosave') articleId = 'general.time-slot.save';
  else if (scope === 'tasks.calendar.compare-views') articleId = scope;
  else if ('subject' in intent) {
    const namedScope = namedGuideScope(intent.subject, active)
      ?? (timeSlotQuestion && intent.kind === 'overview' ? 'general.time-slot' : undefined);
    if (namedScope) articleId = namedScope + '.' + intent.kind;
  }

  const direct = guideArticles.find(({ id }) => id === articleId);
  if (direct) return finish(direct[language], 'answered');
  if (scope === null) return finish(clarifyReply[language], 'clarify');

  const candidates = guideArticles.filter((entry) => (!scope && globalActions.length === 0) || (entry.scope === 'general'
    ? globalActions.some((id) => entry.id === id || entry.id.startsWith(id + '.'))
    : entry.scope === scope || scope.startsWith(entry.scope + '.')));
  if (!candidates.length) return finish(unknownReply[language], 'unknown');

  const earlierQuestions = input.history?.filter(({ role }) => role === 'user')
    .slice(-4).map(({ content }) => content) ?? [];
  const followUp = /^(con |vay |what about |and )/.test(question);
  const ranked = rankGuideCandidates(candidates, question, followUp ? earlierQuestions.at(-1) : undefined, intent.kind, scope);
  metrics.candidates = ranked.length;
  const firstPass = ranked.slice(0, FIRST_PASS_SIZE);
  const expandedPass = ranked.slice(0, EXPANDED_PASS_SIZE);

  for (const batch of [firstPass, expandedPass]) {
    if (metrics.attempts > 0 && (batch.length === firstPass.length || deadline - Date.now() < 1500)) break;
    const aiStarted = performance.now();
    metrics.attempts++;
    metrics.sentCandidates += batch.length;
    let result: Awaited<ReturnType<typeof callAiChat>>;
    try {
      result = await classify({
        systemPrompt: [
          'You classify Vietnamese and English questions about the application. Return exactly one candidate ID, UNKNOWN, or CLARIFY. Do not write an answer or Markdown.',
          'Match the requested operation and feature. Use an overview for purpose, a how-to for a walkthrough, and a dedicated article for a specific operation, comparison, or limitation.',
          'Return UNKNOWN if no candidate answers the question. Return CLARIFY only if the feature or desired operation is ambiguous. Use earlier questions only for follow-ups.',
          'Selected scope: ' + (scope || 'unspecified'),
          'Detected intent: ' + intent.kind,
          ...batch.map(({ id, intent: description }) => id + ': ' + description),
        ].join('\n'),
        messages: [{ role: 'user', content: JSON.stringify({ question: input.message, earlierQuestions }) }],
        maxTokens: 64,
        deadline,
      });
    } finally {
      metrics.aiMs += performance.now() - aiStarted;
      metrics.retrievalMs = performance.now() - started - metrics.aiMs;
    }
    metrics.provider = result.provider;
    const selectedId = result.reply.trim();
    if (selectedId === 'UNKNOWN') continue;
    if (selectedId === 'CLARIFY' && !timeSlotQuestion) return finish(clarifyReply[language], 'clarify');
    const selected = batch.find(({ id }) => id === selectedId);
    if (selected) return finish(selected[language], 'answered');
    break;
  }
  return finish(unknownReply[language], 'unknown');
}
