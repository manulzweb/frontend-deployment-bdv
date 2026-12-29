import { describe, expect, it } from "vitest";
import { ApiError } from "~/shared/api/httpClient";
import { promotionErrorMessage, translatePromotionMessage } from "./apiMessages";

describe("promotions apiMessages", () => {
  it("translates backend promotion domain conflicts into clear Spanish", () => {
    expect(
      translatePromotionMessage(
        'Academic period "2027-1" must be CLOSED for the IES before running promotion.',
      ),
    ).toContain("2027-1");

    expect(
      translatePromotionMessage(
        "Rejecting a promotion exception request requires a reason.",
      ),
    ).toContain("motivo obligatorio");

    expect(
      translatePromotionMessage(
        'Beneficiary evaluation "abc" is classified as REQUIRES_DECISION and needs an explicit individual decision before bulk promotion.',
      ),
    ).toContain("Requiere decisión");
  });

  it("maps 403 and 404 ApiErrors gracefully", () => {
    expect(
      promotionErrorMessage(new ApiError(403, "Forbidden"), "fallback"),
    ).toContain("permiso");
    expect(
      promotionErrorMessage(new ApiError(404, "Not found"), "fallback"),
    ).toContain("alcance");
  });
});
