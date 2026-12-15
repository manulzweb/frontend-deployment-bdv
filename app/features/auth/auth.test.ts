import { beforeEach, describe, expect, it, vi } from "vitest";
import { meAdmin, meAdminIngles } from "./__fixtures__/me";

const API = "http://api.test";
type Route = (init: RequestInit) => Response | Promise<Response>;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** fetch simulado: responde según "METODO /ruta" y registra cada llamada. */
function mockFetch(routes: Record<string, Route | Route[]>) {
  const calls: { key: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${(init.method ?? "GET").toUpperCase()} ${url.replace(API, "")}`;
    calls.push({ key, init });
    const route = routes[key];
    const handler = Array.isArray(route) ? (route.length > 1 ? route.shift() : route[0]) : route;
    if (!handler) return json(404, { message: "Not Found" });
    return handler(init);
  });
  vi.stubGlobal("fetch", fn);
  return calls;
}

const header = (init: RequestInit, name: string) => new Headers(init.headers).get(name);

async function loadAuth() {
  vi.resetModules();
  return import("./auth");
}

beforeEach(() => { vi.unstubAllGlobals(); });

describe("login (HU-23)", () => {
  it("POST /auth/login → GET /auth/token → GET /auth/me con Bearer", async () => {
    const calls = mockFetch({
      "POST /auth/login": () => json(200, { redirect: false }),
      "GET /auth/token": () => json(200, { token: "jwt-1" }),
      "GET /auth/me": () => json(200, meAdmin),
    });
    const auth = await loadAuth();
    const usuario = await auth.login(" Admin@BDV.test ", "Secreta-1", true);

    expect(calls.map((c) => c.key)).toEqual(["POST /auth/login", "GET /auth/token", "GET /auth/me"]);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ email: "admin@bdv.test", password: "Secreta-1", rememberMe: true });
    expect(calls[0].init.credentials).toBe("include");
    expect(calls[1].init.credentials).toBe("include");
    expect(header(calls[2].init, "Authorization")).toBe("Bearer jwt-1");
    expect(usuario.rol).toBe("ADMIN");
    expect(auth.usuarioActual()).toEqual(usuario);
  });

  it("credenciales incorrectas → mensaje claro y sin sesión", async () => {
    mockFetch({ "POST /auth/login": () => json(401, { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }) });
    const auth = await loadAuth();
    await expect(auth.login("a@b.co", "x", false)).rejects.toMatchObject({ status: 401, message: expect.stringContaining("incorrectos") });
    expect(auth.usuarioActual()).toBeNull();
  });

  it("429 → demasiados intentos", async () => {
    mockFetch({ "POST /auth/login": () => json(429, { message: "ThrottlerException" }) });
    const auth = await loadAuth();
    await expect(auth.login("a@b.co", "x", false)).rejects.toMatchObject({ status: 429 });
  });

  it("rechaza un /auth/me que no cumple el contrato", async () => {
    mockFetch({
      "POST /auth/login": () => json(200, {}),
      "GET /auth/token": () => json(200, { token: "jwt" }),
      "GET /auth/me": () => json(200, { ...meAdmin, rol: "ROOT" }),
    });
    const auth = await loadAuth();
    await expect(auth.login("a@b.co", "x", false)).rejects.toMatchObject({ code: "usuario_invalido" });
  });

  it("acepta la forma HU-21 de /auth/me y usa POST /auth/refresh si /auth/token no existe", async () => {
    const calls = mockFetch({
      "POST /auth/login": () => json(200, {}),
      "POST /auth/refresh": () => json(200, { token: "jwt-21" }),
      "GET /auth/me": () => json(200, meAdminIngles),
    });
    const auth = await loadAuth();
    const usuario = await auth.login("a@b.co", "x", false);
    expect(calls.map((c) => c.key)).toEqual(["POST /auth/login", "GET /auth/token", "POST /auth/refresh", "GET /auth/me"]);
    expect(usuario.permisos).toContain("usuarios:gestionar");
  });
});

describe("llamadas protegidas", () => {
  it("renueva el JWT una vez ante 401 y reintenta", async () => {
    const calls = mockFetch({
      "GET /auth/token": [() => json(200, { token: "viejo" }), () => json(200, { token: "nuevo" })],
      "GET /datos": [() => json(401, { message: "Unauthorized" }), () => json(200, { ok: true })],
    });
    const auth = await loadAuth();
    const response = await auth.apiFetch("/datos");
    expect(await response.json()).toEqual({ ok: true });
    const datos = calls.filter((c) => c.key === "GET /datos");
    expect(datos.map((c) => header(c.init, "Authorization"))).toEqual(["Bearer viejo", "Bearer nuevo"]);
  });

  it("no reintenta si la cuenta está mal configurada", async () => {
    const calls = mockFetch({
      "GET /auth/token": () => json(200, { token: "t" }),
      "GET /datos": () => json(401, { code: "cuenta_mal_configurada" }),
    });
    const auth = await loadAuth();
    await expect(auth.apiFetch("/datos")).rejects.toMatchObject({ code: "cuenta_mal_configurada", message: "Contacte al administrador." });
    expect(calls.filter((c) => c.key === "GET /datos")).toHaveLength(1);
  });

  it("si la sesión venció pide iniciar sesión de nuevo", async () => {
    mockFetch({
      "GET /auth/token": [() => json(200, { token: "t" }), () => json(401, { code: "UNAUTHORIZED" })],
      "GET /datos": () => json(401, {}),
    });
    const auth = await loadAuth();
    await expect(auth.apiFetch("/datos")).rejects.toMatchObject({ status: 401, message: expect.stringContaining("venció") });
  });

  it("403 → sin permiso", async () => {
    mockFetch({ "GET /auth/token": () => json(200, { token: "t" }), "GET /datos": () => json(403, { message: "Forbidden" }) });
    const auth = await loadAuth();
    await expect(auth.apiFetch("/datos")).rejects.toMatchObject({ status: 403, message: expect.stringContaining("permiso") });
  });

  it("envía X-CSRF-Token en escrituras cuando el backend lo ofrece", async () => {
    const calls = mockFetch({
      "GET /auth/token": () => json(200, { token: "t" }),
      "GET /api/csrf-token": () => json(200, { csrfToken: "csrf-1" }),
      "POST /users": () => json(201, {}),
    });
    const auth = await loadAuth();
    await auth.apiFetch("/users", { method: "POST", body: "{}" });
    const post = calls.find((c) => c.key === "POST /users")!;
    expect(header(post.init, "X-CSRF-Token")).toBe("csrf-1");
    expect(post.init.credentials).toBe("include");
  });

  it("omite CSRF si el backend no tiene el endpoint (HU-24)", async () => {
    const calls = mockFetch({ "GET /auth/token": () => json(200, { token: "t" }), "POST /datos": () => json(200, {}) });
    const auth = await loadAuth();
    await auth.apiFetch("/datos", { method: "POST" });
    expect(header(calls.find((c) => c.key === "POST /datos")!.init, "X-CSRF-Token")).toBeNull();
  });

  it("no envía el JWT a otro origen", async () => {
    mockFetch({});
    const auth = await loadAuth();
    await expect(auth.fetchAutenticado("https://otro.example/datos")).rejects.toThrow("API configurada");
    await expect(auth.apiFetch("//otro.example/datos")).rejects.toThrow("relativa");
  });
});

describe("sesión", () => {
  it("restaura la sesión desde la cookie al recargar", async () => {
    mockFetch({ "GET /auth/token": () => json(200, { token: "t" }), "GET /auth/me": () => json(200, meAdmin) });
    const auth = await loadAuth();
    expect((await auth.restaurarSesion())?.email).toBe("admin@bdv.test");
  });

  it("sin cookie no hay sesión", async () => {
    mockFetch({ "GET /auth/token": () => json(401, { code: "UNAUTHORIZED" }) });
    const auth = await loadAuth();
    expect(await auth.restaurarSesion()).toBeNull();
  });

  it("logout limpia el estado y avisa a los suscriptores aunque falle la red", async () => {
    mockFetch({
      "POST /auth/login": () => json(200, {}),
      "GET /auth/token": () => json(200, { token: "t" }),
      "GET /auth/me": () => json(200, meAdmin),
      "POST /auth/logout": () => { throw new TypeError("Failed to fetch"); },
    });
    const auth = await loadAuth();
    await auth.login("a@b.co", "x", false);
    const cambios: unknown[] = [];
    auth.onSesionCambia((u) => cambios.push(u));
    await expect(auth.logout()).rejects.toThrow();
    expect(auth.usuarioActual()).toBeNull();
    expect(cambios).toEqual([null]);
  });
});

describe("recuperación de contraseña (HU-24)", () => {
  it("forgot-password envía el correo normalizado", async () => {
    const calls = mockFetch({ "POST /auth/forgot-password": () => json(200, { message: "genérico" }) });
    const auth = await loadAuth();
    await auth.requestPasswordReset(" Op@BDV.test ");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ email: "op@bdv.test" });
  });

  it("reset-password envía token y newPassword", async () => {
    const calls = mockFetch({ "POST /auth/reset-password": () => json(200, {}) });
    const auth = await loadAuth();
    await auth.resetPassword("tok", "Nueva-123a!");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ token: "tok", newPassword: "Nueva-123a!" });
  });

  it("no llama al backend con una contraseña que no cumple la política", async () => {
    const calls = mockFetch({});
    const auth = await loadAuth();
    await expect(auth.resetPassword("tok", "debil")).rejects.toMatchObject({ status: 400 });
    expect(calls).toHaveLength(0);
  });

  it("muestra el mensaje del backend para un enlace usado o vencido", async () => {
    mockFetch({ "POST /auth/reset-password": () => json(400, { message: "El enlace de recuperación es inválido, ya fue utilizado o ha expirado." }) });
    const auth = await loadAuth();
    await expect(auth.resetPassword("usado", "Nueva-123a!")).rejects.toThrow("ya fue utilizado");
  });
});

describe("URL del backend", () => {
  it.each([
    ["http://localhost:3002", "http://localhost:3002"],
    ["http://localhost:3002/", "http://localhost:3002"],
    ["http://localhost:3002/api/v1", "http://localhost:3002"],
    ["", ""],
  ])("VITE_API_URL=%j → raíz %j", async (valor, raiz) => {
    vi.stubEnv("VITE_API_URL", valor);
    try {
      const { baseUrl, apiBaseUrl } = await loadAuth();
      expect(baseUrl()).toBe(raiz);
      expect(apiBaseUrl()).toBe(`${raiz}/api/v1`);
    } finally { vi.unstubAllEnvs(); }
  });

  it("sin VITE_API_URL (proxy de Vite) solo acepta rutas del mismo origen", async () => {
    vi.stubEnv("VITE_API_URL", "");
    try {
      const { fetchAutenticado } = await loadAuth();
      await expect(fetchAutenticado("//evil.test/x")).rejects.toThrow("no pertenece");
      await expect(fetchAutenticado("https://evil.test/x")).rejects.toThrow("no pertenece");
    } finally { vi.unstubAllEnvs(); }
  });
});
