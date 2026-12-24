/** Settings for programs that run on a developer's machine only. Imported before anything reads them. */
process.env.NODE_ENV = 'development';
process.env.DATABASE_URL ??= 'postgresql://dev:dev@localhost:5432/dev';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET ??= 'dev-only-access-secret-0123456789abcdef0123';
process.env.JWT_ADMIN_SECRET ??= 'dev-only-admin-secret-0123456789abcdef01234';
process.env.ENCRYPTION_KEY ??= 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';
process.env.ARGON2_MEMORY_KIB ??= '4096';
process.env.ARGON2_TIME_COST ??= '1';
process.env.THROTTLE_LIMIT ??= '100000';
process.env.CORS_ORIGINS ??= 'http://localhost:3001';
process.env.TRUST_PROXY ??= '0';
process.env.VOICE_PROVIDER ??= 'demo';
