/**
 * Safely reads the GitHub username from the `dotcom_user` cookie if available.
 * Never throws when the cookie is missing or cookies API is unavailable.
 * @returns {Promise<string>}
 */
export function getGithubUsernameFromCookie() {
  const cookiesApi = globalThis.chrome?.cookies;
  if (!cookiesApi || typeof cookiesApi.get !== 'function') {
    return Promise.resolve('');
  }

  return new Promise((resolve) => {
    try {
      cookiesApi.get({ url: 'https://github.com', name: 'dotcom_user' }, (cookie) => {
        if (globalThis.chrome?.runtime?.lastError) {
          resolve('');
          return;
        }
        resolve(cookie?.value ?? '');
      });
    } catch {
      resolve('');
    }
  });
}
