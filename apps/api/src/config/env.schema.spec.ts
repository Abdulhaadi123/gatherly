import { isSwaggerEnabled, loadEnv } from './env.schema.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/gatherly',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  JWT_ADMIN_SECRET: 'b'.repeat(40),
  ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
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

const production = {
  ...base,
  NODE_ENV: 'production',
  STORAGE_DRIVER: 's3',
  S3_BUCKET: 'gatherly-media',
  MAIL_DRIVER: 'smtp',
  SMTP_URL: 'smtp://mail.example.com:587',
  THROTTLE_STORAGE: 'redis',
  REALTIME_BUS: 'redis',
};

describe('isSwaggerEnabled', () => {
  it('is on outside production and off in production unless forced', () => {
    expect(isSwaggerEnabled(loadEnv({ ...base, NODE_ENV: 'development' }))).toBe(true);
    expect(isSwaggerEnabled(loadEnv(production))).toBe(false);
    expect(isSwaggerEnabled(loadEnv({ ...production, SWAGGER_ENABLED: 'true' }))).toBe(true);
  });
});

describe('production safety rules', () => {
  it('accepts a complete production configuration', () => {
    expect(() => loadEnv(production)).not.toThrow();
  });

  it.each([
    ['memory file storage', { STORAGE_DRIVER: 'memory' }, /STORAGE_DRIVER/],
    ['the log mailer', { MAIL_DRIVER: 'log' }, /MAIL_DRIVER/],
    ['in-memory rate limits', { THROTTLE_STORAGE: 'memory' }, /THROTTLE_STORAGE/],
    ['live messages that stay on one server', { REALTIME_BUS: 'memory' }, /REALTIME_BUS/],
    [
      'the public sample encryption key',
      { ENCRYPTION_KEY: 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=' },
      /ENCRYPTION_KEY/,
    ],
    ['a development secret', { JWT_ACCESS_SECRET: `dev-${'x'.repeat(40)}` }, /JWT_ACCESS_SECRET/],
    ['one secret for app and admin', { JWT_ADMIN_SECRET: 'a'.repeat(40) }, /JWT_ADMIN_SECRET/],
  ])('refuses %s', (_name, override, expected) => {
    expect(() => loadEnv({ ...production, ...override })).toThrowError(expected);
  });

  it('requires a bucket when S3 storage is chosen, and a URL for SMTP', () => {
    expect(() => loadEnv({ ...base, STORAGE_DRIVER: 's3' })).toThrowError(/S3_BUCKET/);
    expect(() => loadEnv({ ...base, MAIL_DRIVER: 'smtp' })).toThrowError(/SMTP_URL/);
  });

  it('rejects an encryption key that is not 32 bytes', () => {
    expect(() => loadEnv({ ...base, ENCRYPTION_KEY: 'c2hvcnQ=' })).toThrowError(/ENCRYPTION_KEY/);
  });

  it('rejects short JWT secrets', () => {
    expect(() => loadEnv({ ...base, JWT_ACCESS_SECRET: 'short' })).toThrowError(
      /JWT_ACCESS_SECRET/,
    );
  });
});
