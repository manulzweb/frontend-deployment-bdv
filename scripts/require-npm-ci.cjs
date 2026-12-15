if (process.env.npm_command !== "ci") {
  console.error("\nInstalación bloqueada: usa npm ci en lugar de npm install (npm i).\n");
  process.exit(1);
}
