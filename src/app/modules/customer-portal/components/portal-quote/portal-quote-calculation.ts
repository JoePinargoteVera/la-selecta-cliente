import { QuoteItem, QuotePreview } from '../../models/customer-portal.models';

type QuoteLine = QuotePreview['lines'][number];

const cents = (value: number): number => Math.round((Number(value) || 0) * 100);
const money = (value: number): string => (value / 100).toFixed(2);

export function validQuoteQuantity(value: string): boolean {
  if (!/^\d+(?:\.\d{1,6})?$/.test(value)) return false;
  const quantity = Number(value);
  return Number.isFinite(quantity) && quantity > 0 && quantity <= 999999;
}

function promotionDiscount(line: QuoteLine, quantity: number, gross: number): number {
  const unitPrice = Number(line.source_unit_price);
  let best = 0;
  for (const rule of line.promotion_rules ?? []) {
    const value = Number(rule.value) || 0;
    let amount = 0;
    if (rule.kind === 'percent') amount = cents((gross / 100) * value / 100);
    if (rule.kind === 'fixed') amount = cents(Math.min(gross / 100, value * quantity));
    if (rule.kind === 'bundle' && rule.buy_quantity && rule.get_quantity &&
        rule.get_quantity > rule.buy_quantity && quantity >= rule.get_quantity) {
      amount = cents(Math.floor(quantity / rule.get_quantity) *
        (rule.get_quantity - rule.buy_quantity) * unitPrice);
    }
    best = Math.max(best, amount);
  }
  return Math.min(gross, best);
}

function recalculateLine(line: QuoteLine, quantity: number): QuoteLine {
  const gross = cents(quantity * Number(line.source_unit_price));
  const discount = promotionDiscount(line, quantity, gross);
  const net = Math.max(0, gross - discount);
  const rate = Math.max(0, Number(line.tax_rate) || 0);
  let grossSubtotal = gross;
  let subtotal = net;
  let taxAmount = 0;
  let normalizedDiscount = discount;

  if (line.tax_included && rate > 0) {
    const factor = 1 + rate / 100;
    grossSubtotal = cents(quantity * Number(line.unit_price));
    subtotal = Math.min(grossSubtotal, Math.round(net / factor));
    normalizedDiscount = Math.max(0, grossSubtotal - subtotal);
    taxAmount = net - subtotal;
  } else {
    taxAmount = Math.round(subtotal * rate / 100);
  }

  return {
    ...line,
    quantity: String(quantity),
    source_discount: money(discount),
    gross_subtotal: money(grossSubtotal),
    discount: money(normalizedDiscount),
    subtotal: money(subtotal),
    tax_amount: money(taxAmount),
    total: money(subtotal + taxAmount),
  };
}

export function calculateLiveQuote(preview: QuotePreview, items: QuoteItem[]): QuotePreview {
  const quantities = new Map(items.map((item) => [item.productId, item.quantity]));
  const lines = preview.lines
    .filter((line) => quantities.has(line.product_id))
    .map((line) => {
      const quantity = quantities.get(line.product_id)!;
      return Number(quantity) === Number(line.quantity) ? line : recalculateLine(line, Number(quantity));
    });
  const unavailableItems = preview.unavailable_items.filter((item) => quantities.has(item.product_id));
  if (items.length === lines.length + unavailableItems.length &&
      lines.length === preview.lines.length &&
      lines.every((line, index) => line === preview.lines[index]) &&
      unavailableItems.length === preview.unavailable_items.length) {
    return preview;
  }
  const totals = lines.length ? {
    gross_subtotal: money(lines.reduce((sum, line) => sum + cents(Number(line.gross_subtotal)), 0)),
    discount_total: money(lines.reduce((sum, line) => sum + cents(Number(line.discount)), 0)),
    subtotal: money(lines.reduce((sum, line) => sum + cents(Number(line.subtotal)), 0)),
    tax_total: money(lines.reduce((sum, line) => sum + cents(Number(line.tax_amount)), 0)),
    total: money(lines.reduce((sum, line) => sum + cents(Number(line.total)), 0)),
  } : null;

  return {
    ...preview,
    lines,
    unavailable_items: unavailableItems,
    totals,
  };
}
