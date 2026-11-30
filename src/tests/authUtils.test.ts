// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest';
import { getIsAuthenticated } from '../utils/authUtils';

const setCookie = (cookie: string) => {
  document.cookie = cookie;
};

afterEach(() => {
  for (const cookie of document.cookie.split('; ')) {
    const name = cookie.split('=')[0];
    if (name) setCookie(`${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT`);
  }
});

describe('getIsAuthenticated', () => {
  test('is true with both an access and a refresh token', () => {
    setCookie('valid_access_token=yes');
    setCookie('valid_refresh_token=yes');
    expect(getIsAuthenticated()).toBe(true);
  });

  test('finds the tokens among other cookies', () => {
    setCookie('theme=dark');
    setCookie('valid_access_token=yes');
    setCookie('session=abc');
    setCookie('valid_refresh_token=yes');
    expect(getIsAuthenticated()).toBe(true);
  });

  test('is false without any cookies', () => {
    expect(getIsAuthenticated()).toBe(false);
  });

  test.each(['valid_access_token', 'valid_refresh_token'])(
    'is false with only %s',
    (name) => {
      setCookie(`${name}=yes`);
      expect(getIsAuthenticated()).toBe(false);
    }
  );

  test('is false when a token cookie is empty', () => {
    setCookie('valid_access_token=');
    setCookie('valid_refresh_token=yes');
    expect(getIsAuthenticated()).toBe(false);
  });

  test('does not mistake a cookie whose name ends with a token name for the token', () => {
    setCookie('not_valid_access_token=yes');
    setCookie('valid_refresh_token=yes');
    expect(getIsAuthenticated()).toBe(false);
  });
});
