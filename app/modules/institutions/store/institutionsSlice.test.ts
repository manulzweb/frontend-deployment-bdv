import { configureStore } from "@reduxjs/toolkit";
import { expect, it, vi } from "vitest";
import { institutionService } from "../services/institutionService";
import type { Institution } from "../types/institution.types";
import {
  fetchInstitutions,
  institutionsReducer,
  setSelectedInstitution,
  updateInstitution,
} from "./institutionsSlice";

vi.mock("../services/institutionService");

it("arranca en carga para no anunciar que no hay IES antes de la primera consulta", () => {
  const store = configureStore({ reducer: institutionsReducer });
  expect(store.getState()).toMatchObject({ items: [], loading: true, error: null });
});

it("carga todas las IES y actualiza el estado de la seleccionada", async () => {
  const store = configureStore({ reducer: institutionsReducer });
  const ies: Institution = {
    id: "a", name: "Universidad del Norte", taxId: "90001",
    contactInfo: {}, status: "DRAFT",
    createdAt: "2026-12-15", updatedAt: "2026-12-15",
  };
  const otra = { ...ies, id: "b", name: "Universidad del Sur" };
  const cambio = { status: "ACTIVE", reason: "Modelo publicado" } as const;
  const actualizada = { ...ies, status: cambio.status };
  vi.mocked(institutionService.getAll).mockResolvedValue([ies, otra]);
  vi.mocked(institutionService.update).mockResolvedValue(actualizada);

  await store.dispatch(fetchInstitutions()).unwrap();
  expect(store.getState().items).toEqual([ies, otra]);

  store.dispatch(setSelectedInstitution(ies));
  await store.dispatch(updateInstitution({ id: ies.id, data: cambio })).unwrap();
  expect(institutionService.update).toHaveBeenCalledWith(ies.id, cambio);
  expect(store.getState()).toMatchObject({
    items: [actualizada, otra], selectedInstitution: actualizada, submitting: false,
  });
});
