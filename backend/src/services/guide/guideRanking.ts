import type { guideArticles } from './guideArticles.js';
import { normalizeGuideText } from './guideTopics.js';

type Article = (typeof guideArticles)[number];
const commonWords = new Set('a an the in on of or and for to how do i what is are use this can where page view toi minh cach dung su lam nao gi cho cua va voi trong tren mot nhung can khi de hay ve trang che'.split(' '));

function terms(text: string) {
  return new Set((normalizeGuideText(text).match(/[a-z0-9]+/g) ?? [])
    .filter((word) => word.length >= 2 && !commonWords.has(word)));
}

const searchableArticles = new WeakMap<Article, { title: Set<string>; body: Set<string> }>();

export function rankGuideCandidates(
  candidates: Article[], question: string, previousQuestion: string | undefined, intent: string, scope: string,
): Article[] {
  const current = terms(question);
  const previous = previousQuestion ? terms(previousQuestion) : new Set<string>();
  return candidates.map((entry) => {
    let index = searchableArticles.get(entry);
    if (!index) {
      index = { title: terms(entry.id + ' ' + entry.intent), body: terms(entry.vi + ' ' + entry.en) };
      searchableArticles.set(entry, index);
    }
    let score = 0;
    for (const word of current) {
      if (index.title.has(word)) score += 4;
      else if (index.body.has(word)) score += 2;
    }
    if (intent === 'overview' && entry.id.endsWith('.overview')) score += 3;
    if (intent === 'how-to' && entry.id.endsWith('.how-to')) score += 3;
    if (scope && entry.scope === scope) score += 2;
    for (const word of previous) {
      if (!current.has(word) && index.title.has(word)) score += 0.25;
    }
    return { entry, score };
  }).sort((left, right) => right.score - left.score).map(({ entry }) => entry);
}
