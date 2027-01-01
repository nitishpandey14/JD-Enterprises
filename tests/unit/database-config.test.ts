import { describe, expect, it } from 'vitest';
import { redactMongoUri, validateMongoUri } from '@jd/database';
import { loadEnv } from '../../apps/backend/src/config/env.js';

describe('MongoDB Atlas & Local URI Configuration', () => {
  it('detects MongoDB Atlas SRV URIs and redacts credentials safely', () => {
    const atlasUri = 'mongodb+srv://jd_app:SuperSecretPass123@cluster0.abcd1.mongodb.net/jd_enterprises?retryWrites=true&w=majority';
    expect(validateMongoUri(atlasUri)).toEqual({ valid: true, isAtlas: true });
    expect(redactMongoUri(atlasUri)).toBe(
      'mongodb+srv://[REDACTED]@cluster0.abcd1.mongodb.net/jd_enterprises?retryWrites=true&w=majority',
    );
    expect(redactMongoUri(atlasUri)).not.toContain('SuperSecretPass123');
    expect(redactMongoUri(atlasUri)).not.toContain('jd_app');
  });

  it('detects local MongoDB URIs and rejects invalid schemes', () => {
    expect(validateMongoUri('mongodb://localhost:27017/jd_enterprises')).toEqual({
      valid: true,
      isAtlas: false,
    });
    expect(validateMongoUri('https://not-mongo.example.com').valid).toBe(false);
    expect(validateMongoUri('').valid).toBe(false);
  });

  it('switches database mode cleanly via environment variables', () => {
    const prevUri = process.env.MONGODB_URI;
    const prevNodeEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'development';
      process.env.MONGODB_URI = 'mongodb+srv://user:pass@cluster0.abcde.mongodb.net/jd';
      expect(loadEnv().databaseMode).toBe('atlas');

      process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/jd';
      expect(loadEnv().databaseMode).toBe('local');

      delete process.env.MONGODB_URI;
      expect(loadEnv().databaseMode).toBe('unconfigured');
    } finally {
      if (prevUri === undefined) delete process.env.MONGODB_URI;
      else process.env.MONGODB_URI = prevUri;
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
    }
  });
});
