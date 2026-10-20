import { TestBed } from '@angular/core/testing';
import { CustomerQuoteStore } from './customer-quote.store';

describe('CustomerQuoteStore', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('persists only product ids and quantities for the current tab', () => {
    const store = TestBed.inject(CustomerQuoteStore);
    store.add('product-1');
    store.add('product-1');
    expect(store.items()).toEqual([{ productId: 'product-1', quantity: '2' }]);
    expect(JSON.parse(sessionStorage.getItem('customer_portal_quote_v1')!).items).toEqual([
      { productId: 'product-1', quantity: '2' },
    ]);
    store.remove('product-1');
    expect(store.count()).toBe(0);
  });
});
