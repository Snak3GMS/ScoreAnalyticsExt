const BASE_URL = 'https://app.rs.school';

/**
 * Structured error for RS School API calls.
 */
export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {{ code: 'UNAUTHORIZED' | 'HTTP_ERROR' | 'NETWORK_ERROR', status?: number }} options
   */
  constructor(message, { code, status = 0 }) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Client for RS School API with session cookies, AbortSignal support, and task caching.
 */
export class RsSchoolApi {
  /**
   * @param {{ fetchImpl?: typeof fetch, baseUrl?: string }} [options]
   */
  constructor({ fetchImpl = globalThis.fetch.bind(globalThis), baseUrl = BASE_URL } = {}) {
    this.fetch = fetchImpl;
    this.baseUrl = baseUrl;
    this.tasksCache = new Map();
  }

  clearCache() {
    this.tasksCache.clear();
  }

  /**
   * @param {string} path
   * @param {{ signal?: AbortSignal }} [options]
   */
  async requestJson(path, { signal } = {}) {
    let response;
    try {
      response = await this.fetch(`${this.baseUrl}${path}`, {
        credentials: 'include',
        signal,
      });
    } catch (error) {
      if (error && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiError('Не удалось выполнить запрос к app.rs.school', {
        code: 'NETWORK_ERROR',
      });
    }

    if (response.status === 401 || response.status === 403) {
      throw new ApiError('Требуется авторизация в app.rs.school', {
        code: 'UNAUTHORIZED',
        status: response.status,
      });
    }

    if (!response.ok) {
      throw new ApiError(`Ошибка сервера RS School (${response.status})`, {
        code: 'HTTP_ERROR',
        status: response.status,
      });
    }

    const data = await response.json();
    if (data && typeof data === 'object' && !Array.isArray(data) && data.message === 'Unauthorized') {
      throw new ApiError('Требуется авторизация в app.rs.school', {
        code: 'UNAUTHORIZED',
        status: 401,
      });
    }

    return data;
  }

  /**
   * @param {AbortSignal} [signal]
   */
  getSession(signal) {
    return this.requestJson('/api/v2/session', { signal });
  }

  /**
   * @param {AbortSignal} [signal]
   */
  getMyCourses(signal) {
    return this.requestJson('/api/v2/profile/me/courses', { signal });
  }

  /**
   * @param {AbortSignal} [signal]
   */
  getCourses(signal) {
    return this.requestJson('/api/v2/courses', { signal });
  }

  /**
   * @param {string | number} courseId
   * @param {AbortSignal} [signal]
   */
  async getTasks(courseId, signal) {
    const key = String(courseId);
    if (this.tasksCache.has(key)) {
      return this.tasksCache.get(key);
    }
    const tasks = await this.requestJson(`/api/v2/courses/${encodeURIComponent(key)}/tasks`, { signal });
    const list = Array.isArray(tasks) ? tasks : [];
    this.tasksCache.set(key, list);
    return list;
  }

  /**
   * @param {string | number} courseId
   * @param {{ githubId?: string, pageSize?: number }} [options]
   * @param {AbortSignal} [signal]
   */
  getCourseScores(courseId, { githubId = '', pageSize = 4000 } = {}, signal) {
    const params = new URLSearchParams({
      current: '1',
      pageSize: String(pageSize),
      orderBy: 'rank',
      orderDirection: 'asc',
      activeOnly: 'true',
    });
    if (githubId) {
      params.set('githubId', githubId);
    }
    return this.requestJson(
      `/api/v2/course/${encodeURIComponent(String(courseId))}/students/score?${params.toString()}`,
      { signal },
    );
  }

  /**
   * @param {string | number} courseId
   * @param {string} githubId
   * @param {AbortSignal} [signal]
   */
  getStudentScore(courseId, githubId, signal) {
    const cId = encodeURIComponent(String(courseId));
    const user = encodeURIComponent(githubId.trim().toLowerCase());
    return this.requestJson(`/api/v2/course/${cId}/students/score/${user}`, { signal });
  }

  /**
   * @param {string | number} courseId
   * @param {string} githubId
   * @param {string | number} taskId
   * @param {AbortSignal} [signal]
   */
  getCrossCheckFeedback(courseId, githubId, taskId, signal) {
    const cId = encodeURIComponent(String(courseId));
    const user = encodeURIComponent(githubId);
    const tId = encodeURIComponent(String(taskId));
    return this.requestJson(`/api/course/${cId}/student/${user}/task/${tId}/cross-check/feedback`, { signal });
  }
}
