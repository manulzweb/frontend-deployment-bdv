import { describe, expect, it } from "vitest";
import { sanitizeApiMessage } from "./httpClient";

const id = "9de0a30f-1111-4222-8333-444455556666";

describe("sanitizeApiMessage", () => {
  it.each([
    [`IES "${id}" is not ready to register beneficiaries yet.`, "La institución aún se está preparando para recibir beneficiarios. Intenta de nuevo en unos segundos."],
    [`Program "${id}" is inactive.`, "El programa está inactivo."],
    [`Program "${id}" does not exist in IES "${id}".`, "El programa no pertenece a la institución seleccionada."],
    [`IES "${id}" does not exist.`, "La institución no existe."],
    ["A condonation plan cannot change from IN_REVIEW to IN_REVIEW.", "El plan ya no está en un estado que permita este paso. Actualiza la página."],
    ["A condonation plan in IN_REVIEW cannot be edited; only DRAFT and REJECTED plans can.", "El plan está bloqueado: solo se corrige en borrador o después de un rechazo."],
    ["The condonation plan does not accept evidences now.", "El plan no admite archivos en este momento. Actualiza la página."],
    ["The condonation plan status changed meanwhile; read it again and retry.", "Otra persona cambió el plan mientras tanto. Actualiza la página e intenta de nuevo."],
    ["Executed activities are recorded only in APPROVED or IN_PROGRESS plans; this one is DRAFT.", "Solo se registran actividades en planes aprobados o en ejecución. Actualiza la página."],
    [`Activity "${id}" does not belong to condonation plan "${id}".`, "La actividad no pertenece a este plan. Actualiza la página."],
    ["Only the institution operator can correct a rejected plan.", "Solo el operador de la institución puede corregir un plan rechazado."],
    ["A rejection requires observations.", "Para rechazar el plan escribe las observaciones."],
    [`Catalog activity "${id}" does not exist or is inactive.`, "Una de las actividades elegidas ya no está disponible en el catálogo. Elige otra."],
    [`Beneficiary "${id}" does not exist.`, "El estudiante no existe o no está en tu alcance."],
    [`Condonation plan "${id}" does not exist.`, "El plan de condonación no existe o no está en tu alcance."],
    ["Grade 5.5 is outside the model scale (0 to 5).", "La nota está fuera de la escala del modelo."],
    ["Grade 3.456 exceeds the model precision of 2 decimal place(s).", "La nota tiene más decimales de los que permite el modelo."],
    ["A submitted cutoff grade is locked; use the correction endpoint with a mandatory reason.", "El corte ya fue enviado: corrígelo indicando el motivo."],
    ['Cutoff "First" (position 1) must be registered before position 2.', "Registra primero los cortes anteriores."],
    ["Cannot request or approve closure with pending cutoffs: First, Second.", "No se puede cerrar: faltan notas por enviar (First, Second)."],
    ["Cannot request or approve closure with pending cutoffs.", "Faltan cortes por enviar para cerrar la ficha."],
    ["Cannot request or approve closure without a grade for extracurricular English.", "Registra el inglés extracurricular antes de cerrar la ficha."],
    ["Tracking record cannot transition from CLOSED to CLOSED.", "La ficha ya está en «Cerrada» y no permite este paso."],
    ["Tracking record cannot transition from UNKNOWN to CLOSED.", "La ficha ya no está en un estado que permita este paso. Actualiza la página."],
    [`Tracking record for beneficiary "${id}" in period "${id}" does not exist.`, "La ficha de seguimiento no existe o no está en tu alcance."],
    [`Beneficiary "${id}" is SUSPENDED: only ACTIVE beneficiaries can open tracking records.`, "Solo se abren fichas de estudiantes activos."],
    [`No published grading model is assigned to IES "${id}" and program "${id}" for period "${id}".`, "La institución no tiene un modelo de calificación publicado y asignado para este programa y periodo."],
    ["The tracking record already has indicator PHYSICAL_HEALTH: correct it with PATCH instead.", "Este indicador ya está registrado en la medición actual. Actualiza la página y corrígelo."],
  ])("maps %s", (input, expected) => {
    expect(sanitizeApiMessage(input)).toBe(expected);
  });

  it("strips uuids and quotes from unknown messages", () => {
    expect(sanitizeApiMessage(`Thing "${id}" is broken`)).toBe("Thing is broken");
  });

  it("leaves clean messages untouched", () => {
    expect(sanitizeApiMessage("Invalid input")).toBe("Invalid input");
  });
});
