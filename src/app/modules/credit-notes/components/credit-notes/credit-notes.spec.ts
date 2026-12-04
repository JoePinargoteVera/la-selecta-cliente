import { TestBed } from '@angular/core/testing';
import { ROUTES, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { Auth } from '../../../auth/service/auth';
import { CreditNoteService } from '../../credit-note.service';
import { CreditNote, CreditNoteSource, CreditNotePreview } from '../../credit-note.models';
import { Invoice } from '../../../invoices/models/invoice.models';
import { CreditNotes } from './credit-notes';

describe('Credit note review and emission', () => {
  const source: CreditNoteSource = {
    invoice: {
      id: 'invoice-1',
      number: '001-001-000000001',
      total: 34.5,
      currency: 'USD',
      partner: { name: 'Cliente' },
    } as Invoice,
    items: [
      {
        document_item_id: 'line-1',
        description: 'Producto',
        quantity: '3',
        unit_price: '10',
        tax_rate: '15',
        available_quantity: '3',
        available_subtotal: '30',
        available_tax: '4.5',
      },
    ],
    pending_refunds: [{ id: 'refund-1', reason: 'Devolución registrada en caja', total: '11.50' }],
  };
  const preview: CreditNotePreview = {
    subtotal: '10.00',
    tax_total: '1.50',
    discount_total: '0.00',
    total: '11.50',
    items: [],
  };
  let api: {
    options: ReturnType<typeof vi.fn>;
    source: ReturnType<typeof vi.fn>;
    preview: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    mutate: ReturnType<typeof vi.fn>;
  };
  let auth: { hasPermission: ReturnType<typeof vi.fn> };
  let harness: RouterTestingHarness;
  let component: CreditNotes;

  beforeEach(async () => {
    api = {
      options: vi.fn(() =>
        of({
          invoices: [{ id: 'invoice-1', number: '001-001-000000001', partner_name: 'Cliente' }],
          payment_methods: [],
          cash_sessions: [],
        }),
      ),
      source: vi.fn(() => of(structuredClone(source))),
      preview: vi.fn(() => of(preview)),
      create: vi.fn(() => throwError(() => ({ status: 0 }))),
      mutate: vi.fn(),
    };
    auth = { hasPermission: vi.fn(() => true) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'credit-notes/new', component: CreditNotes, data: { mode: 'new' } },
        ]),
        { provide: CreditNoteService, useValue: api },
        { provide: Auth, useValue: auth },
      ],
    });
    TestBed.overrideProvider(ROUTES, {
      useValue: [[{ path: 'credit-notes/new', component: CreditNotes, data: { mode: 'new' } }]],
    });
    await TestBed.compileComponents();
    harness = await RouterTestingHarness.create();
    component = await harness.navigateByUrl('/credit-notes/new?invoice=invoice-1', CreditNotes);
  });
  afterEach(() => harness.fixture.destroy());

  function selectLine(): void {
    component.reason = 'Devolución parcial del producto';
    component.rows[0].selected = true;
    component.rows[0].value = '1,25';
    component.changed();
  }

  it('accepts a decimal comma and requests original-line pricing without submitting a tax rate', () => {
    selectLine();
    component.review();
    expect(api.preview).toHaveBeenCalledWith(
      expect.objectContaining({
        original_document_id: 'invoice-1',
        items: [{ document_item_id: 'line-1', quantity: '1.25' }],
      }),
    );
  });

  it('keeps the same idempotency key after a network failure and requires a new review after edits', () => {
    selectLine();
    component.review();
    component.create(false);
    component.create(false);
    expect(api.create).toHaveBeenCalledTimes(2);
    expect(api.create.mock.calls[0][1]).toBe(api.create.mock.calls[1][1]);
    component.rows[0].value = '2';
    component.changed();
    component.create(false);
    expect(api.create).toHaveBeenCalledTimes(2);
    expect(component.preview()).toBeNull();
  });

  it('links a recorded POS refund and leaves its amounts and inventory movement to the server', async () => {
    component = await harness.navigateByUrl(
      '/credit-notes/new?invoice=invoice-1&refund=refund-1',
      CreditNotes,
    );
    component.review();
    expect(api.preview).toHaveBeenLastCalledWith(
      expect.objectContaining({
        pos_refund_id: 'refund-1',
        restock: false,
        items: [],
      }),
    );
  });

  it('reuses an unconfirmed issue request but starts a new attempt after the queue accepts it', () => {
    const failed = { id: 'note-1', status: 'issued', sri_status: 'error' } as CreditNote;
    const queued = { ...failed, sri_status: 'processing' };
    component.note.set(failed);
    api.mutate
      .mockReturnValueOnce(throwError(() => ({ status: 0 })))
      .mockReturnValue(of(queued));

    component.issue();
    component.issue();
    component.note.set(failed);
    component.issue();

    const [first, retry, nextAttempt] = api.mutate.mock.calls;
    expect(first[0]).toBe('/note-1/issue');
    expect(retry[2]).toBe(first[2]);
    expect(nextAttempt[2]).not.toBe(first[2]);
  });

  it('lets a creator review a draft while hiding emission for a user without that permission', () => {
    auth.hasPermission.mockImplementation((permission: string) => permission !== 'documents.issue');
    selectLine();
    component.review();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Guardar borrador');
    expect(harness.routeNativeElement?.textContent).not.toContain('Emitir y enviar al SRI');
    component.create(true);
    expect(api.create).not.toHaveBeenCalled();
  });
});
