import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStudentAnalytics,
  computeTaskDistribution,
  filterUserCourses,
  formatCountdown,
  formatDeadlineDate,
  getActiveDeadlines,
  sanitizeUrl,
} from '../extension/src/analytics.js';

describe('filterUserCourses', () => {
  it('filters and deduplicates user courses preserving string IDs', () => {
    const allCourses = [
      { id: 10, name: 'JS/FE 2021Q1' },
      { id: 20, name: 'NodeJS' },
      { id: 10, name: 'JS/FE 2021Q1 Duplicate' },
    ];
    const sessionMap = { '10': { roles: ['student'] } };

    const result = filterUserCourses(allCourses, sessionMap);
    assert.deepEqual(result, [{ id: '10', name: 'JS/FE 2021Q1' }]);
  });

  it('returns empty array for invalid inputs', () => {
    assert.deepEqual(filterUserCourses(null, {}), []);
    assert.deepEqual(filterUserCourses([], null), []);
  });
});

describe('computeTaskDistribution', () => {
  it('aggregates scores sorted ascending with average and median', () => {
    const tasks = [{ id: 101, name: 'Wildlife' }];
    const scores = [
      { taskResults: [{ courseTaskId: 101, score: 100 }] },
      { taskResults: [{ courseTaskId: 101, score: 50 }] },
      { taskResults: [{ courseTaskId: 101, score: 100 }] },
      { taskResults: [{ courseTaskId: 101, score: 70 }] },
    ];

    const dist = computeTaskDistribution(scores, '101', tasks);
    assert.equal(dist.taskName, 'Wildlife');
    assert.equal(dist.totalPassed, 4);
    assert.equal(dist.average, 80);
    assert.equal(dist.median, 85);
    assert.deepEqual(dist.entries, [
      { score: 50, count: 1 },
      { score: 70, count: 1 },
      { score: 100, count: 2 },
    ]);
  });
});

describe('computeStudentAnalytics', () => {
  it('handles maxScore === 0 without NaN or Infinity', () => {
    const tasks = [
      { id: 1, name: 'Zero Max', maxScore: 0 },
      { id: 2, name: 'Normal Task', maxScore: 100 },
    ];
    const scores = [
      {
        githubId: 'Snak3GMS',
        rank: 1,
        totalScore: 85,
        taskResults: [
          { courseTaskId: 1, score: 10 },
          { courseTaskId: 2, score: 85 },
        ],
      },
    ];

    const result = computeStudentAnalytics(scores, tasks, { asPercentage: true });
    assert.equal(result.students[0].tasks[0].percentage, 0);
    assert.equal(result.students[0].tasks[1].percentage, 85);
    assert.deepEqual(result.values, [0, 85]);
  });
});

describe('getActiveDeadlines & formatDeadlineDate', () => {
  it('filters active deadlines, sorts by end date, and formats without timezone regex crashes', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    const tasks = [
      {
        id: 1,
        name: 'Expired',
        studentStartDate: '2026-05-01T00:00:00Z',
        studentEndDate: '2026-05-09T00:00:00Z',
      },
      {
        id: 2,
        name: 'Later',
        studentStartDate: '2026-05-01T00:00:00Z',
        studentEndDate: '2026-05-15T00:00:00Z',
        descriptionUrl: 'https://rs.school/task2',
        maxScore: 100,
        scoreWeight: 1,
      },
      {
        id: 3,
        name: 'Sooner',
        studentStartDate: '2026-05-05T00:00:00Z',
        studentEndDate: '2026-05-12T00:00:00Z',
        descriptionUrl: 'javascript:alert(1)',
        maxScore: 50,
        scoreWeight: 0.5,
      },
    ];

    const active = getActiveDeadlines(tasks, now);
    assert.equal(active.length, 2);
    assert.equal(active[0].name, 'Sooner');
    assert.equal(active[1].name, 'Later');
    assert.ok(active[0].formattedDate.length > 0);
    assert.ok(formatDeadlineDate(new Date('2026-05-12T00:00:00-05:00')).length > 0);
  });
});

describe('formatCountdown', () => {
  it('formats under 24h, over 24h, and clamps expired dates to 00:00:00', () => {
    const now = new Date('2026-05-10T12:00:00Z');
    assert.equal(formatCountdown(new Date('2026-05-10T13:05:09Z'), now), '01:05:09');
    assert.equal(formatCountdown(new Date('2026-05-12T13:00:00Z'), now), '2d 01:00:00');
    assert.equal(formatCountdown(new Date('2026-05-10T11:59:59Z'), now), '00:00:00');
  });
});

describe('sanitizeUrl', () => {
  it('allows http/https and rejects javascript/data/invalid URLs', () => {
    assert.equal(sanitizeUrl('https://github.com/rolling-scopes-school/tasks'), 'https://github.com/rolling-scopes-school/tasks');
    assert.equal(sanitizeUrl('http://example.com/test'), 'http://example.com/test');
    assert.equal(sanitizeUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeUrl('not a url'), null);
  });
});
