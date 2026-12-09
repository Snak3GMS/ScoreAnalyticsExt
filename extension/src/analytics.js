/**
 * Filters global RS School courses to those present in the user's session, deduplicated by ID.
 * @param {Array<{ id: string | number, name: string }>} allCourses
 * @param {Record<string, unknown> | null | undefined} sessionCoursesMap
 * @returns {Array<{ id: string, name: string }>}
 */
export function filterUserCourses(allCourses, sessionCoursesMap) {
  if (!Array.isArray(allCourses) || !sessionCoursesMap || typeof sessionCoursesMap !== 'object') {
    return [];
  }
  const userIds = new Set(Object.keys(sessionCoursesMap).map(String));
  const seen = new Set();
  const result = [];

  for (const course of allCourses) {
    if (!course || course.id == null) {
      continue;
    }
    const id = String(course.id);
    if (!userIds.has(id) || seen.has(id)) {
      continue;
    }
    seen.add(id);
    result.push({ id, name: String(course.name ?? id) });
  }
  return result;
}

/**
 * Computes score distribution, average, and median for a specific task.
 * @param {Array<{ taskResults?: Array<{ courseTaskId: string | number, score: number }> }>} scoreEntries
 * @param {string | number} taskId
 * @param {Array<{ id: string | number, name: string }>} tasks
 */
export function computeTaskDistribution(scoreEntries, taskId, tasks) {
  const targetId = String(taskId);
  const taskMeta = Array.isArray(tasks) ? tasks.find((t) => String(t.id) === targetId) : null;
  const taskName = taskMeta ? String(taskMeta.name) : `Task #${targetId}`;

  const countsByScore = new Map();
  const allScores = [];

  if (Array.isArray(scoreEntries)) {
    for (const student of scoreEntries) {
      if (!student || !Array.isArray(student.taskResults)) {
        continue;
      }
      for (const result of student.taskResults) {
        if (String(result.courseTaskId) !== targetId) {
          continue;
        }
        const score = Number(result.score);
        if (!Number.isFinite(score)) {
          continue;
        }
        allScores.push(score);
        countsByScore.set(score, (countsByScore.get(score) ?? 0) + 1);
      }
    }
  }

  const entries = Array.from(countsByScore.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([score, count]) => ({ score, count }));

  const totalPassed = allScores.length;
  let average = 0;
  let median = 0;

  if (totalPassed > 0) {
    const sum = allScores.reduce((acc, s) => acc + s, 0);
    average = Math.round((sum / totalPassed) * 10) / 10;

    const sorted = [...allScores].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    median =
      sorted.length % 2 === 0
        ? Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10
        : sorted[mid];
  }

  return {
    taskName,
    entries,
    totalPassed,
    average,
    median,
    labels: entries.map((e) => `Score: ${e.score}`),
    counts: entries.map((e) => e.count),
  };
}

/**
 * Computes per-student task breakdown and chart series.
 * @param {Array<{ githubId: string, rank: number, totalScore: number, taskResults?: Array<{ courseTaskId: string | number, score: number }> }>} scoreEntries
 * @param {Array<{ id: string | number, name: string, maxScore?: number }>} tasks
 * @param {{ asPercentage?: boolean }} [options]
 */
export function computeStudentAnalytics(scoreEntries, tasks, { asPercentage = false } = {}) {
  const taskMap = new Map();
  if (Array.isArray(tasks)) {
    for (const task of tasks) {
      if (task && task.id != null) {
        taskMap.set(String(task.id), {
          name: String(task.name ?? task.id),
          maxScore: Number(task.maxScore ?? 0),
        });
      }
    }
  }

  const students = [];
  const labels = [];
  const values = [];

  if (Array.isArray(scoreEntries)) {
    for (const entry of scoreEntries) {
      if (!entry) {
        continue;
      }
      const taskRows = [];
      if (Array.isArray(entry.taskResults)) {
        for (const tr of entry.taskResults) {
          const id = String(tr.courseTaskId);
          const meta = taskMap.get(id) ?? { name: `Task #${id}`, maxScore: 0 };
          const score = Number(tr.score ?? 0);
          const maxScore = meta.maxScore;
          const percentage =
            maxScore > 0 ? Math.round((score / maxScore) * 1000) / 10 : 0;

          taskRows.push({
            id,
            name: meta.name,
            score,
            maxScore,
            percentage,
          });
          labels.push(meta.name);
          values.push(asPercentage ? percentage : score);
        }
      }

      students.push({
        githubId: String(entry.githubId ?? ''),
        rank: Number(entry.rank ?? 0),
        totalScore: Number(entry.totalScore ?? 0),
        tasks: taskRows,
      });
    }
  }

  return { students, labels, values };
}

/**
 * Returns active deadlines (started and not yet ended), sorted by end date ascending.
 * Uses Intl.DateTimeFormat so both positive and negative GMT offsets work reliably.
 * @param {Array<Record<string, any>>} tasks
 * @param {Date} [now]
 */
export function getActiveDeadlines(tasks, now = new Date()) {
  if (!Array.isArray(tasks)) {
    return [];
  }
  const nowMs = now.getTime();
  const active = [];

  for (const task of tasks) {
    if (!task || !task.studentStartDate || !task.studentEndDate) {
      continue;
    }
    const start = new Date(task.studentStartDate);
    const end = new Date(task.studentEndDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      continue;
    }
    if (start.getTime() < nowMs && end.getTime() > nowMs) {
      active.push({
        id: String(task.id),
        name: String(task.name ?? task.id),
        descriptionUrl: typeof task.descriptionUrl === 'string' ? task.descriptionUrl : '',
        maxScore: Number(task.maxScore ?? 0),
        scoreWeight: Number(task.scoreWeight ?? 0),
        type: 'deadline submit',
        deadlineDate: end,
        formattedDate: formatDeadlineDate(end),
      });
    }
  }

  active.sort((a, b) => a.deadlineDate.getTime() - b.deadlineDate.getTime());
  return active;
}

/**
 * Formats a deadline date with timezone name safely across all GMT offsets.
 * @param {Date} date
 */
export function formatDeadlineDate(date) {
  try {
    const formatted = new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'short',
    }).format(date);
    return formatted;
  } catch {
    return date.toLocaleString();
  }
}

/**
 * Formats remaining time until targetDate as HH:MM:SS (or Nd HH:MM:SS when >= 24h).
 * Clamps expired timestamps to 00:00:00.
 * @param {Date} targetDate
 * @param {Date} [now]
 */
export function formatCountdown(targetDate, now = new Date()) {
  const diffSec = Math.floor((targetDate.getTime() - now.getTime()) / 1000);
  if (!Number.isFinite(diffSec) || diffSec <= 0) {
    return '00:00:00';
  }
  const pad = (n) => String(n).padStart(2, '0');
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;

  if (days > 0) {
    return `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Allows only http: and https: URLs to prevent javascript:/data: XSS.
 * @param {string} rawUrl
 * @returns {string | null}
 */
export function sanitizeUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}
