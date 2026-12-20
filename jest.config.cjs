/** @type {import('jest').Config} */
module.exports = {
  projects: [
    "<rootDir>/apps/website",
    "<rootDir>/apps/admin",
    "<rootDir>/packages/database",
    "<rootDir>/packages/ui",
  ],
  forceExit: true,
  coverageReporters: ["text", "lcov", "html"],
};
