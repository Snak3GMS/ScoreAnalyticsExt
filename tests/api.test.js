import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, RsSchoolApi } from '../extension/src/api.js';

function createMockFetch(status, body) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    };
  };
  return { fetchImpl, calls };
}

describe('RsSchoolApi', () => {
  it('throws UNAUTHORIZED ApiError on 401 or { message: "Unauthorized" }', async () => {
    const { fetchImpl } = createMockFetch(401, {});
    const api = new RsSchoolApi({ fetchImpl });

    await assert.rejects(
      () => api.getSession(),
      (err) => err instanceof ApiError && err.code === 'UNAUTHORIZED',
    );

    const { fetchImpl: fetch200 } = createMockFetch(200, { message: 'Unauthorized' });
    const api2 = new RsSchoolApi({ fetchImpl: fetch200 });
    await assert.rejects(
      () => api2.getCourses(),
      (err) => err instanceof ApiError && err.code === 'UNAUTHORIZED',
    );
  });

  it('caches getTasks per courseId', async () => {
    const { fetchImpl, calls } = createMockFetch(200, [{ id: 1, name: 'Task 1' }]);
    const api = new RsSchoolApi({ fetchImpl });

    const first = await api.getTasks('42');
    const second = await api.getTasks(42);
    assert.equal(calls.length, 1);
    assert.deepEqual(first, second);

    api.clearCache();
    await api.getTasks('42');
    assert.equal(calls.length, 2);
  });

  it('properly URL-encodes parameters in getCourseScores and getCrossCheckFeedback', async () => {
    const { fetchImpl, calls } = createMockFetch(200, { content: [] });
    const api = new RsSchoolApi({ fetchImpl });

    await api.getCourseScores('12/3', { githubId: 'user name&x=1', pageSize: 50 });
    await api.getCrossCheckFeedback('12/3', 'user/name', '99');

    assert.match(calls[0].url, /\/api\/v2\/course\/12%2F3\/students\/score\?/);
    assert.match(calls[0].url, /githubId=user\+name%26x%3D1/);
    assert.equal(calls[0].options.credentials, 'include');
    assert.match(calls[1].url, /\/api\/course\/12%2F3\/student\/user%2Fname\/task\/99\/cross-check\/feedback$/);
  });

  it('uses v2 session, profile courses, and direct student score endpoints', async () => {
    const { fetchImpl, calls } = createMockFetch(200, {});
    const api = new RsSchoolApi({ fetchImpl });

    await api.getSession();
    await api.getMyCourses();
    await api.getStudentScore('36', 'Snak3GMS');

    assert.match(calls[0].url, /\/api\/v2\/session$/);
    assert.equal(calls[0].options.credentials, 'include');
    assert.match(calls[1].url, /\/api\/v2\/profile\/me\/courses$/);
    assert.match(calls[2].url, /\/api\/v2\/course\/36\/students\/score\/snak3gms$/);
  });
});
