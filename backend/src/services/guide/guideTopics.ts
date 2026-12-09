export function normalizeGuideText(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
    .replace(/\s+/g, ' ').trim();
}

interface Topic {
  id: string;
  names: readonly string[];
  related?: RegExp;
  exactOnly?: readonly string[];
}

const calendarPeriods = [
  { id: 'month', vi: 'thang', en: 'month' },
  { id: 'week', vi: 'tuan', en: 'week' },
  { id: 'day', vi: 'ngay', en: 'day' },
] as const;

export const calendarTopics: Topic[] = [
  {
    id: 'tasks.calendar.agenda',
    names: ['lich trinh', 'agenda', 'schedule tab', 'schedule view', 'calendar schedule'],
    related: /\bin schedule\b/,
    exactOnly: ['schedule'],
  },
  ...calendarPeriods.map(({ id, vi, en }) => ({
    id: 'tasks.calendar.' + id,
    names: ['lich ' + vi, 'che do ' + vi, 'tab ' + vi, 'trang ' + vi,
      en + ' view', en + ' tab', 'calendar ' + en],
    exactOnly: [vi, en],
  })),
];

const tasksPage: Topic = {
  id: 'tasks', names: ['trang cong viec', 'tasks page'], exactOnly: ['cong viec', 'tasks'],
};
const explicitTasksListNames = ['danh sach cong viec', 'task list'];

export const taskTopics: Topic[] = [
  tasksPage,
  {
    id: 'tasks.list',
    names: ['trang danh sach', 'che do danh sach', 'tab danh sach', 'list view', 'list tab', ...explicitTasksListNames],
    exactOnly: ['danh sach', 'list'],
    related: /\b((?:dang|trong|tren) danh sach|phan trang|cuon vo tan|pagination|infinite scroll)\b/,
  },
  { id: 'tasks.kanban', names: ['kanban', 'bang kanban', 'che do kanban', 'tab kanban', 'kanban board', 'kanban view'] },
  { id: 'tasks.calendar', names: ['lich', 'calendar', 'calendar view', 'che do lich', 'tab lich'] },
];

export const pageTopics: Topic[] = [
  {
    id: 'projects',
    names: ['trang du an', 'projects page'],
    exactOnly: ['du an', 'projects'],
    related: /\b(ai decompose|phan ra du an|phan tich du an|luu tru du an|khoi phuc du an|tao du an|sua du an|xoa du an|(archive|restore|create|edit|delete) (a |the )?project)\b/,
  },
  { id: 'projects.workspace', names: ['khong gian du an', 'project workspace'] },
  { id: 'recurring', names: ['dinh ky', 'cong viec dinh ky', 'lich lap', 'recurring', 'recurring tasks'], related: /\brecurrence\b/ },
  { id: 'dashboard', names: ['thong ke', 'dashboard', 'analytics'] },
  { id: 'notifications', names: ['thong bao', 'notifications', 'notifications page'], related: /\b(nhac han|reminders?)\b/ },
  {
    id: 'account',
    names: ['tai khoan', 'account', 'account page', 'account settings'],
    related: /\b(mfa|2fa|totp|sao luu|backup|back up|khoi phuc du lieu|restore data|phien dang nhap|login sessions|doi ngon ngu|change language|doi giao dien|change theme|avatar|ten hien thi|display name|quan ly tep|manage files|dung luong|storage quota|csv|json)\b/,
  },
];

export const featureTopics: Topic[] = [
  { id: 'general.password', names: ['mat khau', 'password'] },
  { id: 'general.auth', names: ['dang nhap', 'dang ky', 'dang xuat', 'tao tai khoan', 'register', 'sign in', 'sign up', 'sign out', 'log in', 'log out', 'login'], related: /\bcreate (an? )?account\b/ },
  { id: 'general.quick-ai', names: ['quick ai', 'tao nhanh bang ai'], related: /\bctrl\s*\+\s*[qk]\b/ },
  {
    id: 'general.time-slot',
    names: ['goi y khung gio', 'goi y gio', 'goi y khung gio ai', 'nut goi y khung gio',
      'ai time slot suggestions', 'time slot suggestion', 'time-slot suggestion', 'suggest button in the task form'],
    exactOnly: ['time slot suggestions', 'time-slot suggestions', 'ai time-slot suggestions', 'suggestion button in the task form'],
    related: /\bsuggest.*(time slot|free time)\b|\b(?:nut goi y|suggest(?:ion)? button)\b.*\b(?:tao cong viec|sua cong viec|task form|create task)\b|\b(?:tao cong viec|sua cong viec|task form|create task)\b.*\b(?:nut goi y|suggest(?:ion)? button)\b/,
  },
  { id: 'general.attachments', names: ['dinh kem', 'tep lien quan', 'attach', 'attachment', 'attachments'] },
  { id: 'general.feedback', names: ['phan hoi', 'feedback', 'bao loi', 'gop y', 'report a bug', 'report bug'] },
  { id: 'general.tags', names: ['gan nhan', 'bo nhan', 'tao nhan', 'xoa nhan', 'gan tag', 'tao tag', 'xoa tag'], related: /\b(?:assign|remove|create|delete|add) (?:a |the )?(?:task )?tags?\b/ },
  { id: 'general.chatbot', names: ['chatbot', 'tro ly huong dan', 'help guide ai', 'cuoc tro chuyen moi', 'new chat'] },
];

export function matchesTopic(topic: Topic, text: string) {
  const words = ' ' + text.replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  return topic.names.some((name) => words.includes(' ' + name.replace(/-/g, ' ') + ' '))
    || topic.related?.test(text) === true || topic.exactOnly?.includes(text) === true;
}

export function findNamedTopic(text: string) {
  const topics = [...calendarTopics, ...taskTopics, ...pageTopics, ...featureTopics];
  return topics.find((topic) => topic.names.includes(text) || topic.exactOnly?.includes(text))?.id;
}

export function referencesTasksPage(text: string) {
  return matchesTopic(tasksPage, text) || matchesTopic({ id: 'tasks.list', names: explicitTasksListNames }, text);
}
