/** Jest runs against a real MySQL instance; tests must be serial to avoid cross-file races. */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/test/**/*.spec.ts'],
  setupFiles: ['<rootDir>/test/env.ts'],
  setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],
  testTimeout: 60000,
  maxWorkers: 1,
  // Sequelize's pool keeps the event loop alive after the last test.
  forceExit: true,
};
