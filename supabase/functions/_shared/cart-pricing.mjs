/**
 * Resolve o preço público vigente no catálogo.
 * O preço anterior é apenas referência visual; não condiciona a compra a associação.
 */
export function hasEligibleClubMembership(state) {
  return state !== null &&
    typeof state === "object" &&
    state.is_member === true;
}

export function resolveCatalogUnitPrice(product, _isClubMember) {
  const publicPrice = Number(product?.preco);
  if (!Number.isFinite(publicPrice) || publicPrice < 0 || publicPrice > 100000) {
    throw new Error("Preço inválido no catálogo.");
  }

  return Math.round((publicPrice + Number.EPSILON) * 100) / 100;
}

export function resolveCartItemPricing(product, quantity, isClubMember) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
    throw new Error("Quantidade inválida para calcular o preço.");
  }

  const baseUnitPriceCents = Math.round(resolveCatalogUnitPrice(product, isClubMember) * 100);
  const productId = String(product?.id ?? "");

  if (productId !== "11") {
    return [{
      quantity,
      unitPriceCents: baseUnitPriceCents,
      baseUnitPriceCents,
      progressive: false,
      tier: "standard"
    }];
  }

  const secondUnitPriceCents = Math.max(1, baseUnitPriceCents - 200);
  const thirdAndUpUnitPriceCents = Math.max(1, baseUnitPriceCents - 400);
  const tiers = [{
    quantity: 1,
    unitPriceCents: baseUnitPriceCents,
    baseUnitPriceCents,
    progressive: true,
    tier: "first"
  }];

  if (quantity >= 2) {
    tiers.push({
      quantity: 1,
      unitPriceCents: secondUnitPriceCents,
      baseUnitPriceCents,
      progressive: true,
      tier: "second"
    });
  }

  if (quantity >= 3) {
    tiers.push({
      quantity: quantity - 2,
      unitPriceCents: thirdAndUpUnitPriceCents,
      baseUnitPriceCents,
      progressive: true,
      tier: "third_and_up"
    });
  }

  return tiers;
}
