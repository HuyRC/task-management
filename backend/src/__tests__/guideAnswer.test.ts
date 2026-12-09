import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { answerGuideQuestion } from '../services/guide/guideAnswer.service.js';
import { guideArticles } from '../services/guide/guideArticles.js';

describe('guide answers', () => {
  it('ranks a small shortlist and expands once on UNKNOWN within the same deadline', async () => {
    const passes: { ids: string[]; deadline?: number }[] = [];
    const { reply } = await answerGuideQuestion({
      message: 'Làm sao xem tổng khối lượng theo từng nhóm việc?',
      current_route: '/account',
    }, async ({ systemPrompt, deadline }) => {
      const ids = systemPrompt.split('\n').flatMap((line) => {
        const match = /^([\w.-]+\.[\w.-]+): /.exec(line);
        return match ? [match[1]] : [];
      });
      passes.push({ ids, deadline });
      return {
        reply: passes.length === 1 ? 'UNKNOWN' : 'dashboard.project-workload',
        provider: 'groq',
      };
    });
    assert.equal(passes.length, 2);
    assert.equal(passes[0].ids.length, 16);
    assert.ok(passes[0].ids.includes('dashboard.project-workload'));
    assert.equal(passes[1].ids.length, 32);
    assert.equal(passes[0].deadline, passes[1].deadline);
    assert.match(reply, /khối lượng theo dự án/);
  });

  it('logs retrieval and classifier metrics without including conversation text when enabled', async (t) => {
    const previous = process.env.GUIDE_CHAT_METRICS;
    process.env.GUIDE_CHAT_METRICS = '1';
    t.after(() => {
      if (previous === undefined) delete process.env.GUIDE_CHAT_METRICS;
      else process.env.GUIDE_CHAT_METRICS = previous;
    });
    const logger = t.mock.method(console, 'info', () => {});
    await answerGuideQuestion({
      message: 'Dùng bộ lọc Kanban thế nào?',
      history: [{ role: 'user', content: 'private chat text' }],
    }, async () => ({ reply: 'tasks.kanban.search', provider: 'groq' }));
    const [label, metrics] = logger.mock.calls[0].arguments;
    assert.equal(label, '[guide-chat]');
    assert.equal(metrics.outcome, 'answered');
    assert.equal(metrics.attempts, 1);
    assert.ok(metrics.retrievalMs >= 0 && metrics.aiMs >= 0);
    assert.doesNotMatch(JSON.stringify(metrics), /private chat text|Dùng bộ lọc/);
  });

  it('keeps an explicit Tasks List question out of the current project workspace', async () => {
    const { reply } = await answerGuideQuestion({
      message: 'Dùng phân trang trong Danh sách công việc thế nào?',
      current_route: '/projects/123',
      current_view: 'list',
    }, async ({ systemPrompt }) => {
      assert.match(systemPrompt, /tasks\.list\.display:/);
      assert.doesNotMatch(systemPrompt, /projects\.workspace\.list\./);
      return { reply: 'tasks.list.display', provider: 'groq' };
    });
    assert.match(reply, /Phân trang/);
  });

  it('answers a comparison of explicitly named Calendar views without clarification', async () => {
    const { reply } = await answerGuideQuestion({
      message: 'So sánh Lịch tuần và Lịch tháng',
      current_route: '/account',
    }, async () => assert.fail('A recognized comparison has an approved article'));
    assert.match(reply, /\*\*Tháng\*\*.*lưới cả tháng/);
    assert.match(reply, /\*\*Tuần\*\*.*theo khung giờ/);
  });

  it('addresses autosave directly and lets the classifier handle narrower time-slot questions', async () => {
    const { reply } = await answerGuideQuestion({
      message: 'Cách dùng gợi ý khung giờ để tự động lưu công việc?',
    }, async () => assert.fail('An autosave question has an approved answer'));
    assert.match(reply, /không tự lưu công việc/);

    const { reply: unsupported } = await answerGuideQuestion({
      message: 'Cách dùng gợi ý khung giờ để gửi email?',
    }, async ({ systemPrompt }) => {
      assert.match(systemPrompt, /general\.time-slot\.how-to:/);
      return { reply: 'UNKNOWN', provider: 'groq' };
    });
    assert.match(unsupported, /chưa thể xác nhận/);
  });

  it('distinguishes the Suggest button purpose from how it works across pages', async () => {
    for (const [message, action, route] of [
      ['trong khung tạo công việc mới có nút gợi ý có tác dụng gì', 'overview', '/tasks'],
      ['nút gợi ý trong khung tạo công việc có tác dụng gì', 'overview', '/account'],
      ['khi tạo công việc, có nút gợi ý, nút này dùng để làm gì', 'overview', '/projects'],
      ['Tính năng gợi ý khung giờ AI hoạt động thế nào?', 'how-to', '/account'],
      ['How does the Suggest button in the task form work?', 'how-to', '/dashboard'],
    ] as const) {
      const { reply } = await answerGuideQuestion(
        { message, current_route: route },
        async () => assert.fail('A recognized intent should use its approved article'),
      );
      assert.equal(reply, guideArticles.find(({ id }) => id === `general.time-slot.${action}`)?.vi);
      assert.match(reply, /Giờ bắt đầu.*Giờ kết thúc/);
    }
  });

  it('distinguishes Calendar purpose and operation while on Account', async () => {
    for (const [message, section] of [
      ['Lịch dùng để làm gì?', 'overview'],
      ['Lịch hoạt động như thế nào?', 'how-to'],
      ['How does Calendar work?', 'how-to'],
    ] as const) {
      const { reply } = await answerGuideQuestion(
        { message, current_route: '/account' },
        async () => assert.fail('A named Calendar question should use its approved article'),
      );
      assert.equal(reply, guideArticles.find(({ id }) => id === `tasks.calendar.${section}`)?.vi);
    }
  });

  it('recognizes Month walkthrough wording from any page and gives the detailed Month guide', async () => {
    for (const message of [
      'Hướng dẫn tôi cách dùng trang tháng',
      'cách sử dụng chi tiết trang tháng',
      'How do I use the Month view?',
    ]) {
      const { reply } = await answerGuideQuestion(
        { message, current_route: '/account' },
        async () => assert.fail('An explicitly named Month question should skip AI classification'),
      );
      assert.equal(reply, guideArticles.find(({ id }) => id === 'tasks.calendar.month.how-to')?.vi);
      for (const phrase of ['+N', 'ô ngày trống', 'biểu mẫu', 'Trạng thái', 'Lịch trình']) {
        assert.ok(reply.includes(phrase), phrase);
      }
    }
  });

  it('offers detailed articles for operations across app sections', async () => {
    for (const [message, id, detail] of [
      ['Cách bật cuộn vô tận?', 'tasks.list.display', 'Tải thêm công việc'],
      ['Nút +3 trong trang Tháng có tác dụng gì?', 'tasks.calendar.month.inspect-date', 'thanh bên'],
      ['Đọc thống kê công việc định kỳ thế nào?', 'dashboard.recurring', 'tỷ trọng'],
      ['Thời gian nhắc trước deadline là gì?', 'account.reminders.overview', '14:30'],
      ['Cách dùng ảnh trong Quick AI?', 'general.quick-ai.inputs', 'bản nháp'],
      ['Cách lấy liên kết đặt lại mật khẩu mới?', 'general.password.reset', 'hết hạn'],
    ] as const) {
      const { reply } = await answerGuideQuestion({ message, current_route: '/projects' }, async ({ systemPrompt }) => {
        assert.ok(systemPrompt.includes(id + ':'), message);
        return { reply: id, provider: 'groq' };
      });
      assert.ok(reply.includes(detail), message);
    }
  });

  it('searches other pages when no scope is recognized and asks only if the target is unclear', async () => {
    const result = await answerGuideQuestion({
      message: 'Làm sao xem tổng khối lượng theo từng nhóm việc?',
      current_route: '/account',
    }, async ({ systemPrompt }) => {
      assert.match(systemPrompt, /dashboard\.project-workload:/);
      return { reply: 'dashboard.project-workload', provider: 'groq' };
    });
    assert.match(result.reply, /khối lượng theo dự án/);
  });

  it('uses approved bilingual articles with unique IDs', () => {
    assert.equal(new Set(guideArticles.map(({ id }) => id)).size, guideArticles.length);
    for (const { vi, en } of guideArticles) {
      assert.ok(vi.trim() && en.trim());
    }
  });

  it('returns a full walkthrough for broad how-to questions across pages and Calendar tabs', async () => {
    for (const [message, route, view, id] of [
      ['Cách sử dụng Kanban?', '/tasks', 'month', 'tasks.kanban.how-to'],
      ['How do I use List view?', '/tasks', 'month', 'tasks.list.how-to'],
      ['Cách dùng trang danh sách công việc?', '/tasks', 'month', 'tasks.list.how-to'],
      ['Cách dùng trang Công việc?', '/tasks', 'month', 'tasks.how-to'],
      ['Cách sử dụng trang Lịch?', '/tasks', 'month', 'tasks.calendar.how-to'],
      ['How do I use Calendar?', '/tasks', 'week', 'tasks.calendar.how-to'],
      ['Cách sử dụng Lịch tháng?', '/tasks', 'day', 'tasks.calendar.month.how-to'],
      ['Cách sử dụng Lịch trình?', '/tasks', 'month', 'tasks.calendar.agenda.how-to'],
      ['How to use Week view?', '/tasks', 'month', 'tasks.calendar.week.how-to'],
      ['How to use Day view?', '/tasks', 'month', 'tasks.calendar.day.how-to'],
      ['Cách sử dụng trang Dự án?', '/tasks', 'month', 'projects.how-to'],
      ['Cách sử dụng trang Dự án?', '/projects/123', 'kanban', 'projects.how-to'],
      ['Cách dùng không gian dự án?', '/projects/123', 'kanban', 'projects.workspace.how-to'],
      ['Cách dùng Danh sách?', '/projects/123', 'kanban', 'projects.workspace.list.how-to'],
      ['Cách dùng trang Danh sách công việc?', '/projects/123', 'kanban', 'tasks.list.how-to'],
      ['How do I use Kanban?', '/projects/123', 'list', 'projects.workspace.kanban.how-to'],
      ['Cách dùng Công việc định kỳ?', '/tasks', 'month', 'recurring.how-to'],
      ['Cách dùng Thống kê?', '/tasks', 'month', 'dashboard.how-to'],
      ['How to use Notifications?', '/tasks', 'month', 'notifications.how-to'],
      ['Cách sử dụng Tài khoản?', '/tasks', 'month', 'account.how-to'],
    ] as const) {
      const entry = guideArticles.find((article) => article.id === id);
      assert.ok(entry, id);
      for (const language of ['vi', 'en'] as const) {
        const result = await answerGuideQuestion({
          message, current_route: route, current_view: view, language,
        }, async () => assert.fail(`A recognized walkthrough should use its approved article: ${id}`));
        assert.equal(result.reply, entry[language]);
        assert.match(result.reply, /\n3\. /);
      }
    }
  });

  it('keeps purpose questions separate and scopes a specific operation within its view', async () => {
    const purpose = await answerGuideQuestion({
      message: 'Kanban có tác dụng gì?',
      current_route: '/tasks',
      current_view: 'month',
    }, async () => assert.fail('A named purpose should use its approved overview'));
    assert.match(purpose.reply, /bốn cột trạng thái/);
    assert.doesNotMatch(purpose.reply, /^1\. /);

    const filter = await answerGuideQuestion({
      message: 'Cách sử dụng bộ lọc trong Lịch tháng?',
      current_route: '/tasks',
      current_view: 'kanban',
    }, async ({ systemPrompt }) => {
      assert.doesNotMatch(systemPrompt, /tasks\.kanban\./);
      return { reply: 'tasks.calendar.search', provider: 'gemini' };
    });
    assert.match(filter.reply, /không có thanh tìm kiếm và bộ lọc/);
  });

  it('uses the explicitly named overview across app pages and views', async () => {
    for (const [message, id] of [
      ['Trang Công việc dùng để làm gì?', 'tasks.overview'],
      ['Lịch có tác dụng gì?', 'tasks.calendar.overview'],
      ['Lịch tháng dùng để làm gì?', 'tasks.calendar.month.overview'],
      ['Trang Dự án là gì?', 'projects.overview'],
      ['Không gian dự án dùng để làm gì?', 'projects.workspace.overview'],
      ['Định kỳ dùng để làm gì?', 'recurring.overview'],
      ['Thống kê có tác dụng gì?', 'dashboard.overview'],
      ['Thông báo có tác dụng gì?', 'notifications.overview'],
      ['What is Account used for?', 'account.overview'],
    ] as const) {
      const result = await answerGuideQuestion({
        message, current_route: '/projects/123', current_view: 'kanban',
      }, async () => assert.fail(`Expected approved overview: ${id}`));
      assert.equal(result.reply, guideArticles.find((article) => article.id === id)?.vi);
    }
  });

  it('explains all four Calendar views and their different ways to create a task', async () => {
    const { reply } = await answerGuideQuestion({
      message: 'cách sử dụng trang lịch', current_route: '/tasks', current_view: 'month',
    }, async () => assert.fail('Expected the general Calendar walkthrough'));
    for (const label of ['Tháng', 'Tuần', 'Ngày', 'Lịch trình', 'Hôm nay', 'Trạng thái']) {
      assert.ok(reply.includes(`**${label}**`), label);
    }
    assert.match(reply, /ô ngày trống.*khung giờ trống.*Tạo công việc/);
  });

  it('selects a dedicated comparison and answers a documented limitation explicitly', async () => {
    for (const [message, id, expected] of [
      ['So sánh Kanban và Lịch', 'tasks.compare.kanban-calendar', /cột khác.*ngày hoặc giờ/],
      ['Trong Lịch có bộ lọc theo dự án không?', 'tasks.calendar.search', /không có.*dự án/],
    ] as const) {
      const result = await answerGuideQuestion({
        message, current_route: '/tasks', current_view: 'month',
      }, async ({ systemPrompt }) => {
        assert.ok(systemPrompt.includes(`${id}:`));
        assert.doesNotMatch(systemPrompt, /tasks\.calendar\.month\./);
        return { reply: id, provider: 'groq' };
      });
      assert.match(result.reply, expected);
    }
  });

  it('offers dedicated operational articles from other screens', async () => {
    for (const [message, id] of [
      ['Làm sao đặt giờ yên lặng cho thông báo?', 'account.reminders'],
      ['Tôi muốn xuất công việc sang CSV', 'account.export'],
      ['Cách khôi phục dữ liệu từ bản sao lưu ZIP?', 'account.backup.restore'],
      ['Tôi muốn tạo tài khoản mới', 'general.auth.register'],
      ['Cách tải tệp đính kèm của công việc?', 'general.attachments.manage'],
      ['How do I add a tag to a task?', 'general.tags'],
      ['Cách xuất công việc sang CSV trong Tài khoản?', 'account.export'],
      ['Cách xóa dự án?', 'projects.manage'],
      ['Làm sao xem khối lượng theo dự án trong Thống kê?', 'dashboard.project-workload'],
      ['Cách đánh dấu tất cả thông báo đã đọc?', 'notifications.read'],
      ['Cách mở một công việc trong không gian dự án?', 'projects.workspace.task'],
    ] as const) {
      const result = await answerGuideQuestion({
        message, current_route: '/tasks', current_view: 'month',
      }, async ({ systemPrompt }) => {
        assert.ok(systemPrompt.includes(`${id}:`));
        return { reply: id, provider: 'groq' };
      });
      assert.match(result.reply, /^1\. /);
    }
  });

  it('reports missing guidance instead of assuming an unsupported operation exists', async () => {
    const result = await answerGuideQuestion({
      message: 'Tải báo cáo Thống kê dưới dạng PDF ở đâu?',
      current_route: '/tasks', current_view: 'month',
    }, async ({ systemPrompt }) => {
      assert.match(systemPrompt, /dashboard\.how-to:/);
      assert.doesNotMatch(systemPrompt, /tasks\.calendar\./);
      return { reply: 'UNKNOWN', provider: 'groq' };
    });
    assert.match(result.reply, /chưa thể xác nhận/);
  });

  it('returns the Month overview without Kanban filters or prior assistant claims', async () => {
    const result = await answerGuideQuestion({
      message: 'Dùng chế độ này như thế nào?',
      current_route: '/tasks',
      current_view: 'month',
      history: [
        { role: 'user', content: 'Tôi đang xem lịch tháng.' },
        { role: 'assistant', content: 'Use the invented project filter.' },
      ],
    }, async ({ systemPrompt, messages }) => {
      assert.match(systemPrompt, /tasks\.calendar\.month\.overview:/);
      assert.doesNotMatch(systemPrompt, /tasks\.(kanban|list)\.|tasks\.calendar\.agenda\./);
      assert.doesNotMatch(messages[0].content, /invented project filter/);
      assert.match(messages[0].content, /Tôi đang xem lịch tháng/);
      return { reply: 'tasks.calendar.month.overview', provider: 'groq' };
    });
    assert.match(result.reply, /ô ngày trống/);
    assert.doesNotMatch(result.reply, /tìm kiếm|bộ lọc|ưu tiên/i);
  });

  it('uses the explicitly requested Schedule when Month is open', async () => {
    const result = await answerGuideQuestion({
      message: 'Can I click a blank cell in Schedule to add a task?',
      language: 'en',
      current_route: '/tasks',
      current_view: 'month',
    }, async ({ systemPrompt }) => {
      assert.match(systemPrompt, /tasks\.calendar\.agenda\.create:/);
      assert.doesNotMatch(systemPrompt, /tasks\.calendar\.month\./);
      return { reply: 'tasks.calendar.agenda.create', provider: 'gemini' };
    });
    assert.match(result.reply, /does not open a form.*\+ Create Task/);
  });

  it('answers an explicit Kanban question from Calendar', async () => {
    const result = await answerGuideQuestion({
      message: 'Trong Kanban có lọc theo nhãn không?',
      current_route: '/tasks',
      current_view: 'week',
    }, async ({ systemPrompt }) => {
      assert.doesNotMatch(systemPrompt, /tasks\.calendar\./);
      return { reply: 'tasks.kanban.search', provider: 'groq' };
    });
    assert.match(result.reply, /lọc theo độ ưu tiên, hạn chót hoặc nhãn/);
  });

  it('rejects out-of-scope article IDs, fabricated IDs and free text', async () => {
    for (const selection of ['tasks.kanban.search', 'tasks.calendar.month.unverified', 'Use the project filter.']) {
      const result = await answerGuideQuestion({
        message: 'Where is the project filter in this view?',
        current_route: '/tasks',
        current_view: 'month',
        language: 'en',
      }, async () => ({ reply: selection, provider: 'gemini' }));
      assert.equal(result.reply, 'I can’t confirm this from the app guide.');
    }
  });

  it('asks for clarification without choosing between unrelated views', async () => {
    const result = await answerGuideQuestion({
      message: 'Lọc thế nào trong Lịch, hay là trong Kanban?',
      current_route: '/tasks',
      current_view: 'day',
    }, async () => assert.fail('Ambiguous scope should not be sent to the provider'));
    assert.match(result.reply, /chế độ xem nào/);
  });

  it('accepts /tasks requests without a view and lets the classifier clarify the target', async () => {
    const result = await answerGuideQuestion({
      message: 'Where can I filter?',
      current_route: '/tasks',
      language: 'en',
    }, async ({ systemPrompt }) => {
      assert.match(systemPrompt, /Selected scope: unspecified/);
      return { reply: 'CLARIFY', provider: 'groq' };
    });
    assert.match(result.reply, /Which page or view/);
  });

  it('selects project workspace guidance without exposing Tasks Kanban instructions', async () => {
    const result = await answerGuideQuestion({
      message: 'Chế độ này có tác dụng gì?',
      current_route: '/projects/123',
      current_view: 'kanban',
    }, async ({ systemPrompt }) => {
      assert.match(systemPrompt, /projects\.workspace\.kanban\.overview:/);
      assert.doesNotMatch(systemPrompt, /tasks\.kanban\./);
      return { reply: 'projects.workspace.kanban.overview', provider: 'groq' };
    });
    assert.match(result.reply, /không gian dự án/);
  });

  it('can answer a named feature from another page and a global feedback question', async () => {
    for (const [message, id, expected] of [
      ['Cách bật MFA?', 'account.mfa', /Tài khoản → Bảo mật/],
      ['Cách tạm dừng quy tắc định kỳ?', 'recurring.actions', /tạm dừng/],
      ['Các biểu đồ thống kê thể hiện gì?', 'dashboard.overview', /năng suất/],
      ['Xem thông báo ở đâu?', 'notifications.overview', /nhắc hạn/],
      ['Gửi phản hồi kèm ảnh thế nào?', 'general.feedback', /tối đa 3 ảnh PNG, JPEG hoặc WebP/],
    ] as const) {
      const result = await answerGuideQuestion({
        message,
        current_route: '/tasks',
        current_view: 'month',
      }, async ({ systemPrompt }) => {
        assert.ok(systemPrompt.includes(`${id}:`));
        return { reply: id, provider: 'gemini' };
      });
      assert.match(result.reply, expected);
    }
  });
});
