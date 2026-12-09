import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDecomposedTasksOutput,
  parseQuickTaskJson,
  sanitizeQuickAiResult,
} from '../services/ai/quickAiParser.service.js';

describe('quickAiParser.service', () => {
  describe('parseDecomposedTasksOutput', () => {
    it('parses valid JSON and normalizes priority and estimated_days', () => {
      const raw = JSON.stringify({
        tasks: [
          { title: '  Design DB  ', description: 'Schema', priority: 'high', estimated_days: 2 },
          { title: 'Build API', description: '', priority: 'invalid', estimated_days: 99 },
          { title: '   ', description: 'skip empty', priority: 'low', estimated_days: 1 },
        ],
      });

      const tasks = parseDecomposedTasksOutput(raw);
      assert.equal(tasks.length, 2);
      assert.deepEqual(tasks[0], {
        title: 'Design DB',
        description: 'Schema',
        priority: 'high',
        estimated_days: 2,
      });
      assert.equal(tasks[1].priority, 'medium');
      assert.equal(tasks[1].estimated_days, 30);
    });

    it('recovers JSON embedded in surrounding text', () => {
      const raw = 'Here is the plan:\n{"tasks":[{"title":"Step 1","description":"Do it","priority":"low","estimated_days":0}]}\nDone.';
      const tasks = parseDecomposedTasksOutput(raw);
      assert.equal(tasks.length, 1);
      assert.equal(tasks[0].estimated_days, 1);
    });

    it('throws when no valid JSON structure is present', () => {
      assert.throws(() => parseDecomposedTasksOutput('not json at all'), /Invalid JSON/);
    });
  });

  describe('parseQuickTaskJson', () => {
    it('strips markdown fences and recovers trailing commas', () => {
      const raw = '```json\n{"tasks":[{"title":"Review PR",}]}\n```';
      const parsed = parseQuickTaskJson(raw);
      assert.equal(parsed.tasks.length, 1);
      assert.equal(parsed.tasks[0].title, 'Review PR');
    });

    it('recovers single task object without wrapper', () => {
      const parsed = parseQuickTaskJson('{"title":"Buy milk","priority":"low"}');
      assert.equal(parsed.tasks.length, 1);
      assert.equal(parsed.projects.length, 0);
    });
  });

  describe('sanitizeQuickAiResult', () => {
    it('applies Vietnamese date/time hints and filters invalid project/tag IDs', () => {
      const result = sanitizeQuickAiResult({
        rawText: JSON.stringify({
          tasks: [
            {
              title: 'họp team',
              priority: 'high',
              project_id: 'proj-1',
              tag_ids: ['tag-1', 'unknown-tag'],
              recurrence: { recurrence_type: 'weekly', days_of_week: [1, 3, 9] },
            },
          ],
        }),
        textContent: 'họp team sáng mai',
        todayStr: '2026-12-07',
        tomorrowStr: '2026-12-08',
        dayAfterTomorrowStr: '2026-12-09',
        projects: [{ id: 'proj-1', name: 'Work' }],
        tags: [{ id: 'tag-1', name: 'Team' }],
      });

      assert.equal(result.tasks.length, 1);
      const task = result.tasks[0];
      assert.equal(task.title, 'Họp team');
      assert.equal(task.start_date, '2026-12-08');
      assert.equal(task.due_date, '2026-12-08');
      assert.equal(task.start_time, '09:00');
      assert.equal(task.project_id, 'proj-1');
      assert.deepEqual(task.tag_ids, ['tag-1']);
      assert.deepEqual(task.recurrence?.days_of_week, [1, 3]);
    });
  });
});
