import { isSwaggerEnabled, loadEnv } from './env.schema.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/gatherly',
  REDIS_URL: 'redis://localhost:6379',
};

describe('loadEnv', () => {
  it('applies defaults', () => {
    const env = loadEnv(base);
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.THROTTLE_STORAGE).toBe('memory');
    expect(env.CORS_ORIGINS).toEqual([]);
  });

  it('parses numbers, lists and booleans', () => {
    const env = loadEnv({
      ...base,
      PORT: '8080',
      CORS_ORIGINS: 'https://a.example, https://b.example ,',
      SWAGGER_ENABLED: 'false',
    });
    expect(env.PORT).toBe(8080);
    expect(env.CORS_ORIGINS).toEqual(['https://a.example', 'https://b.example']);
    expect(env.SWAGGER_ENABLED).toBe(false);
  });

  it('lists every bad variable in one error', () => {
    expect(() => loadEnv({ PORT: 'abc', DATABASE_URL: 'mysql://x' })).toThrowError(
      /PORT[\s\S]*DATABASE_URL[\s\S]*REDIS_URL/,
    );
  });

  it('rejects a malformed minimum app version', () => {
    expect(() => loadEnv({ ...base, APP_MIN_SUPPORTED_VERSION: '1.2' })).toThrowError(
      /APP_MIN_SUPPORTED_VERSION/,
    );
  });
});

describe('isSwaggerEnabled', () => {
  it('is on outside production and off in production unless forced', () => {
    expect(isSwaggerEnabled(loadEnv({ ...base, NODE_ENV: 'development' }))).toBe(true);
    expect(isSwaggerEnabled(loadEnv({ ...base, NODE_ENV: 'production' }))).toBe(false);
    expect(
      isSwaggerEnabled(loadEnv({ ...base, NODE_ENV: 'production', SWAGGER_ENABLED: 'true' })),
    ).toBe(true);
  });
});
