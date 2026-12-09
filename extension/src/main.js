import {
  computeStudentAnalytics,
  computeTaskDistribution,
  filterUserCourses,
  formatCountdown,
  getActiveDeadlines,
} from './analytics.js';
import { ApiError, RsSchoolApi } from './api.js';
import { ChartManager } from './charts.js';
import { getGithubUsernameFromCookie } from './storage.js';
import {
  populateSelect,
  renderCrossCheckFeedback,
  renderDeadlines,
  renderStatus,
  renderStudentAnalytics,
  renderTaskAnalytics,
  renderUnauthorizedBanner,
} from './ui.js';

export class ScoreAnalyticsApp {
  /**
   * @param {{ api?: RsSchoolApi, charts?: ChartManager }} [deps]
   */
  constructor({ api = new RsSchoolApi(), charts = new ChartManager() } = {}) {
    this.api = api;
    this.charts = charts;
    this.currentCourseId = '';
    this.activeController = null;
    this.deadlineIntervalId = null;
    this.dom = {
      courseSelect: document.getElementById('course-select'),
      taskSelect: document.getElementById('task-select'),
      githubInput: document.getElementById('github-input'),
      crossCheckSelect: document.getElementById('crosscheck-select'),
      myAnalyticsBtn: document.getElementById('btn-my-analytics'),
      taskAnalyticsBtn: document.getElementById('btn-task-analytics'),
      deadlinesBtn: document.getElementById('btn-deadlines'),
      output: document.getElementById('output'),
      chartContainer: document.getElementById('chart-container'),
    };
  }

  async init() {
    this.bindEvents();
    const ghNamePromise = getGithubUsernameFromCookie().then((username) => {
      if (username && !this.dom.githubInput.value) {
        this.dom.githubInput.value = username;
      }
    });

    await Promise.all([this.loadCourses(), ghNamePromise]);
  }

  bindEvents() {
    this.dom.courseSelect.addEventListener('change', () => {
      const nextCourseId = this.dom.courseSelect.value;
      if (!nextCourseId || nextCourseId === this.currentCourseId) {
        return;
      }
      this.currentCourseId = nextCourseId;
      this.resetView();
      this.loadTasks(nextCourseId);
    });

    this.dom.myAnalyticsBtn.addEventListener('click', () => {
      this.handleMyAnalytics();
    });

    this.dom.taskAnalyticsBtn.addEventListener('click', () => {
      this.handleTaskAnalytics();
    });

    this.dom.crossCheckSelect.addEventListener('change', () => {
      this.handleCrossCheckFeedback();
    });

    this.dom.deadlinesBtn.addEventListener('click', () => {
      this.handleDeadlines();
    });
  }

  resetView() {
    this.stopDeadlineTimer();
    this.charts.destroyAll(this.dom.chartContainer);
    this.dom.chartContainer.style.height = '';
    this.dom.output.replaceChildren();
  }

  cancelPendingRequest() {
    if (this.activeController) {
      this.activeController.abort();
    }
    this.activeController = new AbortController();
    return this.activeController.signal;
  }

  stopDeadlineTimer() {
    if (this.deadlineIntervalId !== null) {
      clearInterval(this.deadlineIntervalId);
      this.deadlineIntervalId = null;
    }
  }

  setLoading(isLoading) {
    const controls = [
      this.dom.myAnalyticsBtn,
      this.dom.taskAnalyticsBtn,
      this.dom.deadlinesBtn,
      this.dom.crossCheckSelect,
      this.dom.courseSelect,
    ];
    for (const control of controls) {
      control.disabled = isLoading;
    }
  }

  handleError(error) {
    if (error && error.name === 'AbortError') {
      return;
    }
    this.charts.destroyAll(this.dom.chartContainer);
    this.dom.chartContainer.style.height = '';

    if (error instanceof ApiError && error.code === 'UNAUTHORIZED') {
      renderUnauthorizedBanner(this.dom.output);
      return;
    }

    const message = error instanceof Error ? error.message : 'Произошла непредвиденная ошибка';
    renderStatus(this.dom.output, message, 'error');
  }

  async loadCourses() {
    const signal = this.cancelPendingRequest();
    this.setLoading(true);
    renderStatus(this.dom.output, 'Загрузка курсов...', 'loading');

    try {
      const [session, myCourses] = await Promise.all([
        this.api.getSession(signal),
        this.api.getMyCourses(signal),
      ]);

      if (session?.githubId && !this.dom.githubInput.value) {
        this.dom.githubInput.value = session.githubId;
      }

      const seen = new Set();
      const courses = [];
      if (Array.isArray(myCourses)) {
        for (const course of myCourses) {
          if (!course || course.id == null) {
            continue;
          }
          const id = String(course.id);
          if (seen.has(id)) {
            continue;
          }
          seen.add(id);
          courses.push({ id, name: String(course.name ?? id) });
        }
      }

      populateSelect(
        this.dom.courseSelect,
        courses.map((c) => ({ value: c.id, label: c.name })),
        'Выберите курс',
      );

      if (!courses.length) {
        renderStatus(this.dom.output, 'У вас нет активных курсов в RS School.', 'empty');
        return;
      }

      this.currentCourseId = courses[0].id;
      this.dom.courseSelect.value = this.currentCourseId;
      this.dom.output.replaceChildren();
      await this.loadTasks(this.currentCourseId);
    } catch (error) {
      this.handleError(error);
    } finally {
      this.setLoading(false);
    }
  }

  async loadTasks(courseId) {
    const signal = this.cancelPendingRequest();
    this.setLoading(true);

    try {
      const tasks = await this.api.getTasks(courseId, signal);
      populateSelect(
        this.dom.taskSelect,
        tasks.map((t) => ({ value: String(t.id), label: `${t.id} — ${t.name}` })),
        'Выберите таск',
      );

      const crossCheckTasks = tasks.filter((t) => t.checker === 'crossCheck');
      populateSelect(
        this.dom.crossCheckSelect,
        crossCheckTasks.map((t) => ({
          value: String(t.id),
          label: `${t.id} — ${t.name}`,
          dataset: { maxScore: String(t.maxScore ?? '') },
        })),
        'CrossCheck Feedback',
      );
    } catch (error) {
      this.handleError(error);
    } finally {
      this.setLoading(false);
    }
  }

  async handleTaskAnalytics() {
    const taskId = this.dom.taskSelect.value;
    if (!this.currentCourseId || !taskId) {
      this.resetView();
      renderStatus(this.dom.output, 'Сначала выберите курс и таск.', 'info');
      return;
    }

    const signal = this.cancelPendingRequest();
    this.resetView();
    this.setLoading(true);
    renderStatus(this.dom.output, 'Загрузка аналитики по таску...', 'loading');

    try {
      const [scoreResponse, tasks] = await Promise.all([
        this.api.getCourseScores(this.currentCourseId, {}, signal),
        this.api.getTasks(this.currentCourseId, signal),
      ]);

      const distribution = computeTaskDistribution(scoreResponse?.content, taskId, tasks);
      renderTaskAnalytics(this.dom.output, distribution);
      this.charts.renderHorizontalBar(this.dom.chartContainer, {
        id: 'task-chart',
        labels: distribution.labels,
        values: distribution.counts,
        datasetLabel: 'Количество студентов',
      });
    } catch (error) {
      this.handleError(error);
    } finally {
      this.setLoading(false);
    }
  }

  async handleMyAnalytics() {
    const githubId = this.dom.githubInput.value.trim();
    if (!this.currentCourseId) {
      this.resetView();
      renderStatus(this.dom.output, 'Сначала выберите курс.', 'info');
      return;
    }
    if (!githubId) {
      this.resetView();
      renderStatus(this.dom.output, 'Введите ваш GitHub-ник.', 'info');
      this.dom.githubInput.focus();
      return;
    }

    const signal = this.cancelPendingRequest();
    this.resetView();
    this.setLoading(true);
    renderStatus(this.dom.output, 'Загрузка личной аналитики...', 'loading');

    try {
      const tasksPromise = this.api.getTasks(this.currentCourseId, signal);
      let scoreEntries = [];

      try {
        const student = await this.api.getStudentScore(this.currentCourseId, githubId, signal);
        if (student && student.githubId) {
          scoreEntries = [student];
        }
      } catch (err) {
        if (err instanceof ApiError && err.code === 'HTTP_ERROR' && err.status === 404) {
          const scoreResponse = await this.api.getCourseScores(
            this.currentCourseId,
            { githubId, pageSize: 100 },
            signal,
          );
          scoreEntries = Array.isArray(scoreResponse?.content) ? scoreResponse.content : [];
        } else {
          throw err;
        }
      }

      const tasks = await tasksPromise;
      const analytics = computeStudentAnalytics(scoreEntries, tasks, {
        asPercentage: true,
      });
      renderStudentAnalytics(this.dom.output, analytics, { asPercentage: true });
      this.charts.renderHorizontalBar(this.dom.chartContainer, {
        id: 'student-chart',
        labels: analytics.labels,
        values: analytics.values,
        datasetLabel: '% от максимального балла',
      });
    } catch (error) {
      this.handleError(error);
    } finally {
      this.setLoading(false);
    }
  }

  async handleCrossCheckFeedback() {
    const taskId = this.dom.crossCheckSelect.value;
    if (!taskId) {
      return;
    }

    const githubId = this.dom.githubInput.value.trim();
    const maxScore = this.dom.crossCheckSelect.selectedOptions[0]?.dataset?.maxScore ?? '';
    this.dom.crossCheckSelect.selectedIndex = 0;

    if (!this.currentCourseId || !githubId) {
      this.resetView();
      renderStatus(this.dom.output, 'Введите ваш GitHub-ник, чтобы посмотреть кросс-чек.', 'info');
      return;
    }

    const signal = this.cancelPendingRequest();
    this.resetView();
    this.setLoading(true);
    renderStatus(this.dom.output, 'Загрузка отзывов кросс-чека...', 'loading');

    try {
      const response = await this.api.getCrossCheckFeedback(
        this.currentCourseId,
        githubId,
        taskId,
        signal,
      );
      const reviews = response?.data?.reviews ?? response?.reviews ?? [];
      renderCrossCheckFeedback(this.dom.output, reviews, maxScore);
    } catch (error) {
      this.handleError(error);
    } finally {
      this.setLoading(false);
    }
  }

  async handleDeadlines() {
    if (!this.currentCourseId) {
      this.resetView();
      renderStatus(this.dom.output, 'Сначала выберите курс.', 'info');
      return;
    }

    const signal = this.cancelPendingRequest();
    this.resetView();
    this.setLoading(true);
    renderStatus(this.dom.output, 'Загрузка дедлайнов...', 'loading');

    try {
      const tasks = await this.api.getTasks(this.currentCourseId, signal);
      const deadlines = getActiveDeadlines(tasks);
      renderDeadlines(this.dom.output, deadlines);
      if (deadlines.length) {
        this.startDeadlineTimer();
      }
    } catch (error) {
      this.handleError(error);
    } finally {
      this.setLoading(false);
    }
  }

  startDeadlineTimer() {
    this.stopDeadlineTimer();
    const tick = () => {
      const timerNodes = this.dom.output.querySelectorAll('.deadline-timer[data-deadline-ms]');
      if (!timerNodes.length) {
        this.stopDeadlineTimer();
        return;
      }
      const now = new Date();
      let hasActive = false;
      for (const node of timerNodes) {
        const ms = Number(node.dataset.deadlineMs);
        const target = new Date(ms);
        const formatted = formatCountdown(target, now);
        node.textContent = formatted;
        if (formatted !== '00:00:00') {
          hasActive = true;
        }
      }
      if (!hasActive) {
        this.stopDeadlineTimer();
      }
    };

    this.deadlineIntervalId = setInterval(tick, 1000);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new ScoreAnalyticsApp();
  app.init();
});
