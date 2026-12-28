import { afterEach, expect, it, vi } from "vitest";
import * as auth from "~/features/auth/auth";
import { meSupervisor } from "~/features/auth/__fixtures__/me";
import { usuarioSchema } from "~/features/auth/schemas";
import { clientLoader } from "./guest-layout";

const supervisor = usuarioSchema.parse(meSupervisor);
afterEach(() => { vi.restoreAllMocks(); });

it("redirects an active session without requesting another token", async () => {
  vi.spyOn(auth, "usuarioActual").mockReturnValue(supervisor);
  const restore = vi.spyOn(auth, "restaurarSesion");
  await expect(clientLoader()).rejects.toMatchObject({ status: 302 });
  expect(restore).not.toHaveBeenCalled();
});

it("restores the session before showing the login page on reload", async () => {
  vi.spyOn(auth, "restaurarSesion").mockResolvedValue(supervisor);
  const redirect = await clientLoader().catch((response: Response) => response);
  expect(redirect?.headers.get("Location")).toBe("/");
});

it("allows sign-in when there is no session", async () => {
  vi.spyOn(auth, "restaurarSesion").mockResolvedValue(null);
  await expect(clientLoader()).resolves.toBeNull();
});
