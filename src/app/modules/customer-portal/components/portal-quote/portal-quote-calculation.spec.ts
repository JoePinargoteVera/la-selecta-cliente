import { describe, expect, it } from 'vitest';
import { QuotePreview } from '../../models/customer-portal.models';
import { calculateLiveQuote, validQuoteQuantity } from './portal-quote-calculation';

const preview: QuotePreview = {
  calculated_at: '2026-09-29T12:00:00Z',
  currency: 'USD',
  lines: [{
    product_id: 'product-1', description: 'Agenda', quantity: '1.000000',
    source_unit_price: '10.000000', source_discount: '2.50', unit_price: '10.000000',
    tax_rate: '15', tax_included: false, gross_subtotal: '10.00', discount: '2.50',
    subtotal: '7.50', tax_amount: '1.13', total: '8.63',
    promotion_rules: [{ name: 'Oferta', kind: 'percent', value: '25', buy_quantity: null, get_quantity: null }],
  }],
  unavailable_items: [],
  totals: { gross_subtotal: '10.00', discount_total: '2.50', subtotal: '7.50', tax_total: '1.13', total: '8.63' },
  disclaimer: 'Estimación',
};

describe('live quote calculation', () => {
  it('updates the discounted line and tax total immediately when quantity changes', () => {
    const result = calculateLiveQuote(preview, [{ productId: 'product-1', quantity: '2' }]);

    expect(result.lines[0].discount).toBe('5.00');
    expect(result.lines[0].total).toBe('17.25');
    expect(result.totals).toEqual({
      gross_subtotal: '20.00', discount_total: '5.00', subtotal: '15.00',
      tax_total: '2.25', total: '17.25',
    });
  });

  it('keeps the validated server totals when the quantity has the same numeric value', () => {
    expect(calculateLiveQuote(preview, [{ productId: 'product-1', quantity: '1' }])).toBe(preview);
  });

  it('applies bundle discounts and inclusive tax using the current quantity', () => {
    const line = {
      ...preview.lines[0], tax_rate: '10', tax_included: true, unit_price: '9.090909',
      promotion_rules: [{ name: 'Lleva tres', kind: 'bundle', value: '0', buy_quantity: 2, get_quantity: 3 }],
    };
    const result = calculateLiveQuote({ ...preview, lines: [line] }, [{ productId: 'product-1', quantity: '3' }]);

    expect(result.lines[0].source_discount).toBe('10.00');
    expect(result.totals).toEqual({
      gross_subtotal: '27.27', discount_total: '9.09', subtotal: '18.18',
      tax_total: '1.82', total: '20.00',
    });
  });

  it('rejects an incomplete or nonpositive quantity before server validation', () => {
    expect(validQuoteQuantity('')).toBe(false);
    expect(validQuoteQuantity('0')).toBe(false);
    expect(validQuoteQuantity('1.0000001')).toBe(false);
    expect(validQuoteQuantity('1.5')).toBe(true);
  });

  it('applies fixed discounts for each unit and caps them at the line amount', () => {
    const line = { ...preview.lines[0], promotion_rules: [
      { name: 'Oferta fija', kind: 'fixed', value: '3', buy_quantity: null, get_quantity: null },
    ] };
    const result = calculateLiveQuote({ ...preview, lines: [line] }, [{ productId: 'product-1', quantity: '2' }]);
    expect(result.lines[0].discount).toBe('6.00');
    expect(result.totals?.total).toBe('16.10');
  });
});
