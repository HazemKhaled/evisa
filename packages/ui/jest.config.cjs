/** @type {import('jest').Config} */
module.exports = {
  displayName: "ui",
  testEnvironment: "node",
  // Scoped to this package. The root config runs every project in its own
  // tree, so this one never collects the website's suites and stays fast.
  roots: ["<rootDir>/src"],
  testMatch: ["<rootDir>/src/**/__tests__/**/*.test.ts?(x)"],
  transform: {
    "^.+\\.tsx?$": ["ts-jest", { tsconfig: "<rootDir>/tsconfig.json" }],
  },
  testPathIgnorePatterns: ["<rootDir>/dist/", "<rootDir>/node_modules/"],
};
