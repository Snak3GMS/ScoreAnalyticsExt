import { formatCountdown, sanitizeUrl } from './analytics.js';

/**
 * Safe DOM element builder using textContent only (no innerHTML).
 * @param {string} tag
 * @param {Record<string, string | Record<string, string>>} [attrs]
 * @param {Array<Node | string | null | undefined>} [children]
 * @returns {HTMLElement}
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null) {
      continue;
    }
    if (key === 'className') {
      node.className = String(value);
    } else if (key === 'dataset' && typeof value === 'object') {
      for (const [dataKey, dataVal] of Object.entries(value)) {
        node.dataset[dataKey] = String(dataVal);
      }
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    if (child == null) {
      continue;
    }
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

/**
 * Populates a <select> element safely.
 * @param {HTMLSelectElement} selectEl
 * @param {Array<{ value: string, label: string, dataset?: Record<string, string> }>} items
 * @param {string} placeholder
 */
export function populateSelect(selectEl, items, placeholder) {
  const placeholderOption = el(
    'option',
    { value: '', disabled: 'true', selected: 'true', hidden: 'true' },
    [placeholder],
  );
  const options = items.map((item) =>
    el('option', { value: item.value, dataset: item.dataset }, [item.label]),
  );
  selectEl.replaceChildren(placeholderOption, ...options);
}

/**
 * Renders a status/feedback banner inside the output container.
 * @param {HTMLElement} container
 * @param {string} message
 * @param {'loading' | 'error' | 'empty' | 'info'} [variant]
 */
export function renderStatus(container, message, variant = 'info') {
  container.replaceChildren(
    el('div', { className: `status status--${variant}` }, [message]),
  );
}

/**
 * Renders an inline authorization prompt without blocking window.alert().
 * @param {HTMLElement} container
 */
export function renderUnauthorizedBanner(container) {
  const link = el(
    'a',
    {
      className: 'btn-link',
      href: 'https://app.rs.school/',
      target: '_blank',
      rel: 'noopener noreferrer',
    },
    ['Открыть app.rs.school'],
  );

  container.replaceChildren(
    el('div', { className: 'status status--error auth-banner' }, [
      el('p', {}, ['Нужно авторизоваться в app.rs.school, затем снова открыть расширение.']),
      link,
    ]),
  );
}

/**
 * Renders task score distribution summary and table.
 * @param {HTMLElement} container
 * @param {{ taskName: string, entries: Array<{ score: number, count: number }>, totalPassed: number, average: number, median: number }} distribution
 */
export function renderTaskAnalytics(container, distribution) {
  if (!distribution.totalPassed) {
    renderStatus(container, `По таску «${distribution.taskName}» пока нет оценок.`, 'empty');
    return;
  }

  const summary = el('div', { className: 'summary-grid' }, [
    el('div', { className: 'stat-card' }, [
      el('span', { className: 'stat-label' }, ['Сдали']),
      el('strong', { className: 'stat-value' }, [String(distribution.totalPassed)]),
    ]),
    el('div', { className: 'stat-card' }, [
      el('span', { className: 'stat-label' }, ['Средний балл']),
      el('strong', { className: 'stat-value' }, [String(distribution.average)]),
    ]),
    el('div', { className: 'stat-card' }, [
      el('span', { className: 'stat-label' }, ['Медиана']),
      el('strong', { className: 'stat-value' }, [String(distribution.median)]),
    ]),
  ]);

  const rows = distribution.entries.map((entry) =>
    el('tr', {}, [
      el('td', {}, [String(entry.score)]),
      el('td', {}, [String(entry.count)]),
    ]),
  );

  const table = el('table', { className: 'data-table' }, [
    el('thead', {}, [
      el('tr', {}, [el('th', {}, ['Балл']), el('th', {}, ['Студентов'])]),
    ]),
    el('tbody', {}, rows),
  ]);

  container.replaceChildren(
    el('div', { className: 'section-title' }, [distribution.taskName]),
    summary,
    table,
  );
}

/**
 * Renders individual student analytics.
 * @param {HTMLElement} container
 * @param {{ students: Array<{ githubId: string, rank: number, totalScore: number, tasks: Array<{ id: string, name: string, score: number, maxScore: number, percentage: number }> }> }} analytics
 * @param {{ asPercentage?: boolean }} [options]
 */
export function renderStudentAnalytics(container, analytics, { asPercentage = false } = {}) {
  if (!analytics.students.length) {
    renderStatus(container, 'Студент с таким GitHub-ником не найден на выбранном курсе.', 'empty');
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const student of analytics.students) {
    const header = el('div', { className: 'summary-grid' }, [
      el('div', { className: 'stat-card' }, [
        el('span', { className: 'stat-label' }, ['GitHub']),
        el('strong', { className: 'stat-value' }, [student.githubId]),
      ]),
      el('div', { className: 'stat-card' }, [
        el('span', { className: 'stat-label' }, ['Rank']),
        el('strong', { className: 'stat-value' }, [String(student.rank)]),
      ]),
      el('div', { className: 'stat-card' }, [
        el('span', { className: 'stat-label' }, ['Total Score']),
        el('strong', { className: 'stat-value' }, [String(student.totalScore)]),
      ]),
    ]);

    const rows = student.tasks.map((task) => {
      const scoreText =
        asPercentage && task.maxScore > 0
          ? `${task.score}/${task.maxScore} (${task.percentage}%)`
          : String(task.score);
      return el('tr', {}, [
        el('td', {}, [task.name]),
        el('td', { className: 'num-cell' }, [scoreText]),
      ]);
    });

    const table = el('table', { className: 'data-table' }, [
      el('thead', {}, [
        el('tr', {}, [el('th', {}, ['Таск']), el('th', {}, ['Результат'])]),
      ]),
      el('tbody', {}, rows),
    ]);

    fragment.append(header, table);
  }

  container.replaceChildren(fragment);
}

/**
 * Renders cross-check feedback cards safely without innerHTML.
 * @param {HTMLElement} container
 * @param {Array<{ author?: { githubId?: string }, score: number, comment?: string }>} reviews
 * @param {string | number} maxScore
 */
export function renderCrossCheckFeedback(container, reviews, maxScore) {
  if (!Array.isArray(reviews) || !reviews.length) {
    renderStatus(container, 'Отзывов по выбранному кросс-чеку пока нет.', 'empty');
    return;
  }

  const cards = reviews.map((review, index) => {
    const githubId = review?.author?.githubId;
    const authorNode = githubId
      ? el(
          'a',
          {
            href: `https://github.com/${encodeURIComponent(githubId)}`,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          [githubId],
        )
      : el('span', {}, [`Student ${index + 1}`]);

    const maxLabel = maxScore ? `/${maxScore}` : '';

    return el('article', { className: 'card feedback' }, [
      el('div', { className: 'card-header' }, [
        el('div', { className: 'gh-name' }, ['GitHub: ', authorNode]),
        el('div', { className: 'fb-score' }, [`Score: ${review.score}${maxLabel}`]),
      ]),
      el('div', { className: 'comment' }, [String(review.comment ?? '')]),
    ]);
  });

  container.replaceChildren(...cards);
}

/**
 * Renders active deadlines with safe URLs and data attributes for countdown updates.
 * @param {HTMLElement} container
 * @param {Array<{ id: string, name: string, descriptionUrl: string, maxScore: number, scoreWeight: number, type: string, deadlineDate: Date, formattedDate: string }>} deadlines
 */
export function renderDeadlines(container, deadlines) {
  if (!deadlines.length) {
    renderStatus(container, 'Активных дедлайнов нет.', 'empty');
    return;
  }

  const now = new Date();
  const cards = deadlines.map((item) => {
    const safeHref = sanitizeUrl(item.descriptionUrl);
    const titleNode = safeHref
      ? el('a', { href: safeHref, target: '_blank', rel: 'noopener noreferrer' }, [item.name])
      : el('span', {}, [item.name]);

    const timerNode = el(
      'span',
      {
        className: 'deadline-timer',
        dataset: { deadlineMs: String(item.deadlineDate.getTime()) },
      },
      [formatCountdown(item.deadlineDate, now)],
    );

    return el('article', { className: 'card task' }, [
      el('div', { className: 'task-top' }, [
        el('span', { className: 'badge' }, [item.type]),
        el('span', { className: 'task-meta' }, [`Score: ${item.maxScore} · Weight: ${item.scoreWeight}`]),
      ]),
      el('div', { className: 'task-name' }, [titleNode]),
      el('div', { className: 'task-date' }, [`До: ${item.formattedDate}`]),
      el('div', { className: 'task-countdown' }, ['Осталось: ', timerNode]),
    ]);
  });

  container.replaceChildren(...cards);
}
