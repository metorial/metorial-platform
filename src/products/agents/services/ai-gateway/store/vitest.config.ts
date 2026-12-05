import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      OBJECT_STORAGE_URL: 'http://localhost:1'
    }
  }
});
