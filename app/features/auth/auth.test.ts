import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { meAdmin, meOperador } from "./__fixtures__/me";

const API = "http://api.test/api/v1";
type Route = (init: RequestInit) => Response | Promise<Response>;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const header = (init: RequestInit, name: string) => new Headers(init.headers).get(name);

const fetchOriginal = globalThis.fetch;

/** fetch simulado: responde según "METODO /ruta" (relativa a /api/v1) y registra cada llamada. */
function mockFetch(routes: Record<string, Route | Route[]>) {
  const calls: { key: string; url: string; init: RequestInit }[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const key = `${(init.method ?? "GET").toUpperCase()} ${url.replace(API, "")}`;
    calls.push({ key, url, init });
    const route = routes[key];
    const handler = Array.isArray(route) ? (route.length > 1 ? route.shift() : route[0]) : route;
    if (!handler) return json(404, { message: "Not Found" });
    return handler(init);
  }) as typeof fetch;
  return calls;
}

async function loadAuth() {
  vi.resetModules();
  return import("./auth");
}

beforeEach(() => { vi.stubEnv("VITE_API_URL", "http://api.test"); });
afterEach(() => { globalThis.fetch = fetchOriginal; vi.unstubAllEnvs(); });

describe("login (BDV-023)", () => {
  it("POST /api/v1/auth/login → POST /auth/refresh → GET /auth/me con Bearer", async () => {
    const calls = mockFetch({
      "POST /auth/login": () => json(200, { redirect: false }),
      "POST /auth/refresh": () => json(200, { token: "jwt-1" }),
      "GET /auth/me": () => json(200, meAdmin),
    });
    const auth = await loadAuth();
    const usuario = await auth.login(" Admin@Example.com ", "Secreta-1", true);

    expect(calls.map((c) => c.key)).toEqual(["POST /auth/login", "POST /auth/refresh", "GET /auth/me"]);
    expect(calls[0].url).toBe(`${API}/auth/login`);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ email: "admin@example.com", password: "Secreta-1", rememberMe: true });
    expect(calls[0].init.credentials).toBe("include");
    expect(calls[1].init.credentials).toBe("include");
    expect(header(calls[2].init, "Authorization")).toBe("Bearer jwt-1");
    expect(usuario).toMatchObject({ rol: "ADMIN", nombre: "Test Admin" });
    expect(auth.usuarioActual()).toEqual(usuario);
  });

  it("credenciales incorrectas → mensaje claro y sin sesión", async () => {
    mockFetch({ "POST /auth/login": () => json(401, { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }) });
    const auth = await loadAuth();
    await expect(auth.login("a@b.co", "x", false)).rejects.toMatchObject({ status: 401, message: expect.stringContaining("incorrectos") });
    expect(auth.usuarioActual()).toBeNull();
  });

  it("cuenta inactiva → lo dice en vez de culpar a la contraseña", async () => {
    mockFetch({ "POST /auth/login": () => json(403, { code: "ACCOUNT_INACTIVE", message: "The account is inactive." }) });
    const auth = await loadAuth();
    await expect(auth.login("a@b.co", "x", false)).rejects.toMatchObject({ code: "ACCOUNT_INACTIVE", message: expect.stringContaining("inactiva") });
  });

  it("429 → demasiados intentos", async () => {
    mockFetch({ "POST /auth/login": () => json(429, { message: "ThrottlerException" }) });
    const auth = await loadAuth();
    await expect(auth.login("a@b.co", "x", false)).rejects.toMatchObject({ status: 429 });
  });

  it("rechaza un /auth/me que no cumple el contrato", async () => {
    mockFetch({
      "POST /auth/login": () => json(200, {}),
      "POST /auth/refresh": () => json(200, { token: "jwt" }),
      "GET /auth/me": () => json(200, { ...meAdmin, role: "ROOT" }),
    });
    const auth = await loadAuth();
    await expect(auth.login("a@b.co", "x", false)).rejects.toMatchObject({ code: "usuario_invalido" });
  });
});

describe("llamadas protegidas", () => {
  it("renueva el JWT una vez ante 401 y reintenta", async () => {
    const calls = mockFetch({
      "POST /auth/refresh": [() => json(200, { token: "viejo" }), () => json(200, { token: "nuevo" })],
      "GET /datos": [() => json(401, { message: "Unauthorized" }), () => json(200, { ok: true })],
    });
    const auth = await loadAuth();
    const response = await auth.apiFetch("/datos");
    expect(await response.json()).toEqual({ ok: true });
    const datos = calls.filter((c) => c.key === "GET /datos");
    expect(datos.map((c) => header(c.init, "Authorization"))).toEqual(["Bearer viejo", "Bearer nuevo"]);
  });

  it("varias llamadas simultáneas comparten una sola renovación", async () => {
    const calls = mockFetch({ "POST /auth/refresh": () => json(200, { token: "t" }), "GET /a": () => json(200, {}), "GET /b": () => json(200, {}) });
    const auth = await loadAuth();
    await Promise.all([auth.apiFetch("/a"), auth.apiFetch("/b")]);
    expect(calls.filter((c) => c.key === "POST /auth/refresh")).toHaveLength(1);
  });

  it("no reintenta si la cuenta está mal configurada", async () => {
    const calls = mockFetch({
      "POST /auth/refresh": () => json(200, { token: "t" }),
      "GET /datos": () => json(401, { code: "misconfigured_account", message: "The IES operator has no IES assigned" }),
    });
    const auth = await loadAuth();
    await expect(auth.apiFetch("/datos")).rejects.toMatchObject({ code: "misconfigured_account", message: expect.stringContaining("administrador") });
    expect(calls.filter((c) => c.key === "GET /datos")).toHaveLength(1);
  });

  it("si la sesión venció pide iniciar sesión de nuevo", async () => {
    mockFetch({
      "POST /auth/refresh": [() => json(200, { token: "t" }), () => json(401, { code: "UNAUTHORIZED" })],
      "GET /datos": () => json(401, {}),
    });
    const auth = await loadAuth();
    await expect(auth.apiFetch("/datos")).rejects.toMatchObject({ status: 401, message: expect.stringContaining("venció") });
  });

  it("403 → sin permiso", async () => {
    mockFetch({ "POST /auth/refresh": () => json(200, { token: "t" }), "GET /users": () => json(403, { message: "Forbidden resource" }) });
    const auth = await loadAuth();
    await expect(auth.apiFetch("/users")).rejects.toMatchObject({ status: 403, message: expect.stringContaining("permiso") });
  });

  it("envía X-CSRF-Token (de /api/v1/csrf-token) en escrituras", async () => {
    const calls = mockFetch({
      "POST /auth/refresh": () => json(200, { token: "t" }),
      "GET /csrf-token": () => json(200, { csrfToken: "csrf-1" }),
      "POST /users": () => json(201, {}),
    });
    const auth = await loadAuth();
    await auth.apiFetch("/users", { method: "POST", body: "{}" });
    const post = calls.find((c) => c.key === "POST /users")!;
    expect(header(post.init, "X-CSRF-Token")).toBe("csrf-1");
    expect(post.init.credentials).toBe("include");
  });

  it("no pide CSRF en lecturas", async () => {
    const calls = mockFetch({ "POST /auth/refresh": () => json(200, { token: "t" }), "GET /users": () => json(200, {}) });
    const auth = await loadAuth();
    await auth.apiFetch("/users");
    expect(calls.some((c) => c.key === "GET /csrf-token")).toBe(false);
  });

  it("renueva el token CSRF si el backend lo rechaza y reintenta una vez", async () => {
    const calls = mockFetch({
      "POST /auth/refresh": () => json(200, { token: "t" }),
      "GET /csrf-token": [() => json(200, { csrfToken: "viejo" }), () => json(200, { csrfToken: "nuevo" })],
      "PATCH /users/1/status": [() => json(403, { code: "INVALID_CSRF_TOKEN", message: "Invalid or missing CSRF token" }), () => json(200, {})],
    });
    const auth = await loadAuth();
    await auth.apiFetch("/users/1/status", { method: "PATCH", body: "{}" });
    const patches = calls.filter((c) => c.key === "PATCH /users/1/status");
    expect(patches.map((c) => header(c.init, "X-CSRF-Token"))).toEqual(["viejo", "nuevo"]);
  });

  it("no envía el JWT a otro origen", async () => {
    mockFetch({});
    const auth = await loadAuth();
    await expect(auth.fetchAutenticado("https://otro.example/datos")).rejects.toThrow("API configurada");
    await expect(auth.fetchAutenticado("http://api.test/otra-ruta")).rejects.toThrow("API configurada");
    await expect(auth.apiFetch("//otro.example/datos")).rejects.toThrow("relativa");
  });
});

describe("sesión", () => {
  it("restaura la sesión desde la cookie al recargar", async () => {
    mockFetch({ "POST /auth/refresh": () => json(200, { token: "t" }), "GET /auth/me": () => json(200, meOperador) });
    const auth = await loadAuth();
    expect(await auth.restaurarSesion()).toMatchObject({ email: "operator.active@example.com", alcance: { tipo: "IES", iesId: "ies-1" } });
  });

  it("sin cookie no hay sesión", async () => {
    mockFetch({ "POST /auth/refresh": () => json(401, { code: "UNAUTHORIZED" }) });
    const auth = await loadAuth();
    expect(await auth.restaurarSesion()).toBeNull();
  });

  it("logout llama a /api/v1/auth/logout y limpia el estado aunque falle la red", async () => {
    const calls = mockFetch({
      "POST /auth/login": () => json(200, {}),
      "POST /auth/refresh": () => json(200, { token: "t" }),
      "GET /auth/me": () => json(200, meAdmin),
      "POST /auth/logout": () => { throw new TypeError("Failed to fetch"); },
    });
    const auth = await loadAuth();
    await auth.login("a@b.co", "x", false);
    const cambios: unknown[] = [];
    auth.onSesionCambia((u) => cambios.push(u));
    await expect(auth.logout()).rejects.toThrow();
    expect(calls.at(-1)).toMatchObject({ key: "POST /auth/logout", init: { credentials: "include" } });
    expect(auth.usuarioActual()).toBeNull();
    expect(cambios).toEqual([null]);
  });
});

describe("recuperación de contraseña (BDV-024)", () => {
  it("forgot-password envía el correo normalizado", async () => {
    const calls = mockFetch({ "POST /auth/forgot-password": () => json(200, { message: "If the email is registered, you will receive a recovery link." }) });
    const auth = await loadAuth();
    await auth.requestPasswordReset(" Op@Example.com ");
    expect(calls[0].url).toBe(`${API}/auth/forgot-password`);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ email: "op@example.com" });
  });

  it("reset-password envía token y newPassword", async () => {
    const calls = mockFetch({ "POST /auth/reset-password": () => json(200, {}) });
    const auth = await loadAuth();
    await auth.resetPassword("tok", "Nueva-123a!");
    expect(calls[0].url).toBe(`${API}/auth/reset-password`);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ token: "tok", newPassword: "Nueva-123a!" });
  });

  it("no llama al backend con una contraseña que no cumple la política", async () => {
    const calls = mockFetch({});
    const auth = await loadAuth();
    await expect(auth.resetPassword("tok", "debil")).rejects.toMatchObject({ status: 400 });
    expect(calls).toHaveLength(0);
  });

  it("enlace usado o vencido → mensaje en español", async () => {
    mockFetch({ "POST /auth/reset-password": () => json(400, { message: "The recovery link is invalid, already used or expired.", statusCode: 400 }) });
    const auth = await loadAuth();
    await expect(auth.resetPassword("usado", "Nueva-123a!")).rejects.toMatchObject({ code: "enlace_invalido", message: auth.ENLACE_INVALIDO });
  });
});

describe("URL de la API", () => {
  it.each([
    ["http://localhost:3002", "http://localhost:3002/api/v1"],
    ["http://localhost:3002/", "http://localhost:3002/api/v1"],
    ["http://localhost:3002/api/v1", "http://localhost:3002/api/v1"],
    ["", "/api/v1"],
  ])("VITE_API_URL=%j → %j", async (valor, base) => {
    vi.stubEnv("VITE_API_URL", valor);
    const { apiBaseUrl } = await loadAuth();
    expect(apiBaseUrl()).toBe(base);
  });

  it("sin VITE_API_URL (proxy de Vite) solo acepta rutas propias", async () => {
    vi.stubEnv("VITE_API_URL", "");
    const { fetchAutenticado } = await loadAuth();
    await expect(fetchAutenticado("//evil.test/api/v1/x")).rejects.toThrow("API configurada");
    await expect(fetchAutenticado("https://evil.test/api/v1/x")).rejects.toThrow("API configurada");
  });
});
