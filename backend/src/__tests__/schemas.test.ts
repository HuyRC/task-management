import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTaskSchema, updateTaskSchema } from '../schemas/task.schema.js';
import { chatGuideSchema, decomposeProjectSchema, quickTaskSchema } from '../schemas/ai.schema.js';
import { feedbackSchema } from '../schemas/feedback.schema.js';

describe('Zod validation schemas', () => {
  describe('task.schema', () => {
    it('accepts valid task and normalizes ISO date + time', () => {
      const parsed = createTaskSchema.parse({
        title: '  Write tests  ',
        start_date: '2026-12-07T10:00:00Z',
        due_date: '2026-12-07',
        start_time: '9:05',
        end_time: '10:30',
      });
      assert.equal(parsed.title, 'Write tests');
      assert.equal(parsed.start_date, '2026-12-07');
      assert.equal(parsed.start_time, '09:05');
      assert.equal(parsed.status, 'todo');
    });

    it('rejects due_date earlier than start_date', () => {
      const res = createTaskSchema.safeParse({
        title: 'Invalid dates',
        start_date: '2026-12-10',
        due_date: '2026-12-08',
      });
      assert.equal(res.success, false);
    });

    it('rejects end_time earlier than start_time on the same day', () => {
      const res = updateTaskSchema.safeParse({
        start_date: '2026-12-07',
        due_date: '2026-12-07',
        start_time: '14:00',
        end_time: '12:00',
      });
      assert.equal(res.success, false);
    });
  });

  describe('ai.schema', () => {
    it('requires non-empty project_name for decomposeProjectSchema', () => {
      assert.equal(decomposeProjectSchema.safeParse({ project_name: '   ' }).success, false);
      assert.equal(decomposeProjectSchema.safeParse({ project_name: 'Launch App' }).success, true);
    });

    it('validates language enum in quickTaskSchema', () => {
      assert.equal(quickTaskSchema.safeParse({ text: 'hello', language: 'vi' }).success, true);
      assert.equal(quickTaskSchema.safeParse({ text: 'hello', language: 'fr' }).success, false);
    });

    it('validates chatGuideSchema and rejects empty messages', () => {
      assert.equal(chatGuideSchema.safeParse({ message: '   ' }).success, false);
      assert.equal(
        chatGuideSchema.safeParse({
          message: 'How do I use Quick AI?',
          history: [{ role: 'user', content: 'Hi' }],
          current_route: '/tasks',
          current_view: 'agenda',
          language: 'en',
        }).success,
        true
      );
      assert.equal(chatGuideSchema.safeParse({ message: 'Help', current_view: 'invented' }).success, false);
    });
  });

  describe('feedback.schema', () => {
    it('accepts valid feedback payload and rejects short subject/message', () => {
      assert.equal(
        feedbackSchema.safeParse({
          category: 'bug',
          subject: 'Kanban drag issue',
          message: 'When I drag a card on mobile, it stays in the old column.',
          current_route: '/tasks',
          language: 'en',
        }).success,
        true
      );
      assert.equal(
        feedbackSchema.safeParse({
          category: 'bug',
          subject: 'Hi',
          message: 'Too short',
        }).success,
        false
      );
    });
  });
});
