export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['**/tests/**/*.test.js'],
  testTimeout: 30000,
  collectCoverageFrom: ['src/services/**/*.js'],
  coverageDirectory: 'coverage',
};
