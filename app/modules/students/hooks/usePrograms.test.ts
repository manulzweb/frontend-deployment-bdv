import { expect, it, vi } from "vitest";
import { beneficiaryService, type Program } from "../services/beneficiaryService";
import { invalidatePrograms, loadPrograms } from "./usePrograms";

it("ignora una consulta invalidada aunque termine después de iniciar una nueva", async () => {
  invalidatePrograms();
  const oldProgram = { id: "old", iesId: "ies", name: "Anterior", active: true, durationSemesters: 8 };
  const newProgram = { ...oldProgram, id: "new", name: "Actual" };
  let resolveOld!: (programs: Program[]) => void;
  let resolveNew!: (programs: Program[]) => void;
  const request = vi.spyOn(beneficiaryService, "programs")
    .mockReturnValueOnce(new Promise((resolve) => { resolveOld = resolve; }))
    .mockReturnValueOnce(new Promise((resolve) => { resolveNew = resolve; }));

  const previous = loadPrograms("ies");
  invalidatePrograms();
  const current = loadPrograms("ies");
  resolveOld([oldProgram]);
  await previous;
  expect(loadPrograms("ies")).toBe(current);

  resolveNew([newProgram]);
  await expect(current).resolves.toEqual([newProgram]);
  await expect(loadPrograms("ies")).resolves.toEqual([newProgram]);
  expect(request).toHaveBeenCalledTimes(2);
  invalidatePrograms();
});
