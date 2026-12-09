/** Mirrors the backend's order maths so the salesperson sees the total before sending. The server recalculates. */
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface PriceLine {
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  cgstRate: number;
  sgstRate: number;
}

/**
 * Each product has its own CGST/SGST, worked out per line on the amount after discount.
 * For an out-of-state customer the same total rate is charged as IGST. The bill is rounded to the nearest rupee.
 */
export function orderTotals(lines: PriceLine[], interState = false) {
  let subtotal = 0;
  let discount = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  for (const l of lines) {
    const lineSubtotal = round2(l.quantity * l.unitPrice);
    const lineDiscount = round2((lineSubtotal * l.discountPercent) / 100);
    const taxable = round2(lineSubtotal - lineDiscount);
    subtotal += lineSubtotal;
    discount += lineDiscount;
    if (interState) igst += round2((taxable * round2(l.cgstRate + l.sgstRate)) / 100);
    else {
      cgst += round2((taxable * l.cgstRate) / 100);
      sgst += round2((taxable * l.sgstRate) / 100);
    }
  }
  const taxable = round2(subtotal - discount);
  const gross = round2(taxable + cgst + sgst + igst);
  const total = Math.round(gross);
  return {
    subtotal: round2(subtotal), discount: round2(discount), taxable,
    cgst: round2(cgst), sgst: round2(sgst), igst: round2(igst), roundOff: round2(total - gross), total,
  };
}

