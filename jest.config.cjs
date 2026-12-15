/**
 * Jest para las pruebas unitarias (Zod, RBAC y cliente de autenticación).
 * ts-jest transpila TypeScript a CommonJS sin chequear tipos: eso lo hace `npm run typecheck`.
 *
 * @type {import('jest').Config}
 */
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/app"],
  testMatch: ["**/*.test.ts"],
  setupFiles: ["<rootDir>/jest.setup.cjs"],
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          module: "commonjs",
          moduleResolution: "node",
          target: "ES2022",
          jsx: "react-jsx",
          esModuleInterop: true,
          isolatedModules: true,
          verbatimModuleSyntax: false,
        },
      },
    ],
  },
  moduleNameMapper: {
    // `env.ts` lee import.meta.env (solo existe en Vite); en Jest se usa process.env.
    "^~/shared/config/env$": "<rootDir>/app/shared/config/env.jest.ts",
    "^~/(.*)$": "<rootDir>/app/$1",
  },
  restoreMocks: true,
};
