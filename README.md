# Beca de tu Vida — Frontend

Web admin panel for **Beca de tu Vida** (BDV), the scholarship program of the Secretaría Distrital de Educación de Barranquilla.

## Purpose

The platform tracks the program's beneficiaries across the participating universities (IES). It replaces a rigid, single-university grade sheet with a grading model that is configurable per IES and per program. Operators record real grades, and the Secretaría can compare results across institutions.

This repository is the frontend only: an internal, Spanish-only panel behind a login. It talks to a separate NestJS backend through its REST API (`/api/v1`). Its users are:

- **Secretaría staff** (Administrador, Supervisor), the main users. They configure institutions, programs, grading models and academic periods, review beneficiaries' progress, and check the audit log (bitácora).
- **Operador IES**, one per university. They register beneficiaries (one by one or by Excel import), record each period's follow-up and close the period for their institution.

The main flows are:

- Institutions, academic programs and grading models.
- Academic periods: opening, closing requests and approvals per IES.
- Students and beneficiaries, including the Excel import (template in `public/beneficiarios-plantilla.xlsx`).
- Users and the audit log.

See `PRODUCT.md` for product principles, brand rules and accessibility requirements.

## Stack

React Router 8 (framework mode, SSR), React 19, Vite 8, TypeScript, Tailwind CSS 4, Redux Toolkit, Zod, Formik + Yup and Vitest.

## Configuration

Copy the example environment file and adjust it:

```bash
cp .env.example .env
```

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend URL **as the browser sees it** (root, e.g. `http://localhost:3000`, or the API base `http://localhost:3000/api/v1`). Never a Docker container name. |
| `PORT` | Host port of the production container (default `3001`). |

The backend must list the frontend origin (`http://localhost:3000` in development with Docker, `http://localhost:5173` in development without Docker, `http://localhost:<PORT>` in production) in its `TRUSTED_ORIGINS` and `CORS_ORIGINS`.

## Running with Docker

There are two Compose files: one for production and one for development. Both read the variables from `.env`.

### Production (`docker-compose.yml`)

Builds the optimized bundle and serves it with the React Router server.

```bash
docker compose up --build        # add -d to run it in the background
```

The app is available at `http://localhost:<PORT>` (default `http://localhost:3001`).

- `VITE_API_URL` is passed as a build argument because Vite embeds it at build time. After changing it, rebuild with `--build`.
- Stop it with `docker compose down`.

### Development (`docker-compose.dev.yml`)

Runs the Vite dev server inside the container with hot reload, using Compose watch.

```bash
sudo docker compose -f docker-compose.dev.yml up --build --watch
```

If `up` fails with `network ... not found`, a leftover `frontend-dev` container points to a deleted network. Remove it and start again:

```bash
sudo docker rm -f frontend-dev
sudo docker compose -f docker-compose.dev.yml up --build --watch
```

The app is available at `http://localhost:3000`. Port 3000 must be free on the host, so the backend has to run on another port (the dev Compose file defaults `VITE_API_URL` to `http://localhost:3002`).

- Changes in `app/` and `public/` are synced into the container, and Vite reloads them instantly.
- Changes in `package.json`, `package-lock.json`, `vite.config.ts`, `react-router.config.ts` or `tsconfig.json` rebuild the image automatically.
- Without `--watch`, the container starts but your changes are not synced.
- Stop it with `docker compose -f docker-compose.dev.yml down`. Always pass the same `-f` you used for `up`: a plain `docker compose down` targets the production file and leaves the dev container behind.

Production uses `PORT` (default `3001`) and development uses `3000`, so they can run at the same time as long as `PORT` is not `3000`. They also use different Compose project names (`bdv-frontend` for production, taken from the folder name, and `bdv-frontend-dev` for development, set with `name:` in `docker-compose.dev.yml`), so each one has its own network and stopping one does not affect the other.

#### Stopping the development environment

Stop it with the same file you used to start it:

```bash
sudo docker compose -f docker-compose.dev.yml down -v
```

`-v` also removes the project's volumes. Without `-f docker-compose.dev.yml`, Compose uses the production file and leaves the `frontend-dev` container behind.

## Running without Docker

Requires Node.js and npm (the Docker images use Node 24).

```bash
npm ci                 # install dependencies (`npm install` is blocked on purpose)
npm run dev            # dev server at http://localhost:5173
```

If `VITE_API_URL` is empty, the dev server proxies `/api` to `http://localhost:3000`.

Other scripts:

```bash
npm run build          # production build into build/client and build/server
npm run start          # serve the production build (port 3000)
npm run typecheck      # generate route types and run tsc
npm test               # run the unit tests once
npm run test:watch     # run the unit tests in watch mode
```

## Contributing

- Branches: `feat/hu-XX-<slug>` off `develop`, merged back into `develop` through a pull request. `main` is the release branch.
- Commit messages must follow `[US-<number>] <type>: <description>`, where `<type>` is one of `feat`, `fix`, `test`, `refactor`, `docs` or `chore` (e.g. `[US-002] feat: add programs table`). A Git hook rejects other formats.
- The pre-commit hook runs `npm run typecheck`, so a type error blocks the commit.
- Code and documentation are written in English; everything the user sees (UI text, messages, URLs) is in Spanish.
