import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import {
  Component,
  computed,
  DestroyRef,
  HostListener,
  inject,
  Injector,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  applyEach,
  FormField,
  form,
  min,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import {
  OutgoingPayment,
  Payable,
  PaymentMethod,
  Purchase,
  PurchasePayload,
  PurchaseStatus,
  ProcurementProduct,
} from '../../models/procurement.models';
import { ProcurementService } from '../../services/procurement';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';
import { KpiCard } from '../../../../shared/components/kpi-card/kpi-card';
import { HasPendingChanges } from '../../../../shared/guards/pending-changes.guard';
import { ProcurementTotals } from '../procurement-totals/procurement-totals';
// import { ComboboxComponent } from '../../../../shared/components/combobox-component/combobox-component';
import { NgFooterTemplateDirective, NgSelectComponent } from '@ng-select/ng-select';
import { ProductService } from '../../../products/services/product.service';
import { UnitOfMeasure } from '../../../products/models/product.models';


@Component({
  selector: 'app-procurement',
  imports: [AppIcon, PaginateTableDirective, FormField, FocusTrapDirective, KpiCard, ProcurementTotals, NgSelectComponent, NgFooterTemplateDirective],
  templateUrl: './procurement.html',
  styleUrl: './procurement.css',
})
export class Procurement implements OnInit, HasPendingChanges {
  private readonly service = inject(ProcurementService);
  private readonly productService = inject(ProductService);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private purchaseBaseline = '';
  private paymentBaseline = '';
  private returnBaseline = '';
  private paymentSourcePayableId = '';

  readonly purchases = this.service.purchases;
  readonly payables = this.service.payables;
  readonly payments = this.service.payments;
  readonly suppliers = this.service.suppliers;
  readonly products = this.service.products;
  readonly taxes = this.service.taxes;
  readonly warehouses = this.service.warehouses;
  readonly aging = this.service.aging;
  readonly isLoading = this.service.isLoading;
  readonly error = this.service.error;

  readonly activeView = signal<'purchases' | 'payables' | 'payments'>('purchases');
  readonly purchaseComposerOpen = signal(false);
  readonly paymentComposerOpen = signal(false);
  readonly returnComposerOpen = signal(false);
  readonly editingPurchaseId = signal('');
  readonly selectedPurchase = signal<Purchase | null>(null);

  readonly canCreate = computed(() => this.auth.hasPermission(PERMISSIONS.PURCHASES_CREATE));
  readonly canCreateSupplier = computed(() => this.auth.hasPermission(PERMISSIONS.PARTNERS_CREATE));
  readonly canCreateProduct = computed(() => this.auth.hasPermission(PERMISSIONS.PRODUCTS_CREATE));
  readonly canUpdate = computed(() => this.auth.hasPermission(PERMISSIONS.PURCHASES_UPDATE));
  readonly canReceive = computed(() => this.auth.hasPermission(PERMISSIONS.PURCHASES_RECEIVE));
  readonly canCancel = computed(() => this.auth.hasPermission(PERMISSIONS.PURCHASES_CANCEL));
  readonly canReturn = computed(() => this.auth.hasPermission(PERMISSIONS.PURCHASES_RETURN));
  readonly canAttach = computed(() => this.auth.hasPermission(PERMISSIONS.PURCHASES_ATTACH));
  readonly canPay = computed(() => this.auth.hasPermission(PERMISSIONS.PAYABLES_PAY));
  readonly canReverse = computed(() => this.auth.hasPermission(PERMISSIONS.PAYABLES_REVERSE));
  readonly onlySupplierProducts = signal(true);
  readonly quickCreate = signal<'supplier' | 'product' | null>(null);
  readonly quickProductLine = signal(0);
  readonly quickSaving = signal(false);
  readonly quickError = signal('');
  readonly quickSupplier = signal({ name: '', identification_type: 'ruc' as 'ci' | 'ruc' | 'passport', identification: '', phone: '' });
  readonly quickProduct = signal({ name: '', sku: '', barcode: '', type: 'product' as 'product' | 'service' | 'raw_material', base_unit_id: '', tax_id: '', minimum_stock: null as number | null, price: 0, allow_fractional_quantity: false, track_batches: false, track_expiration: false });
  readonly units = signal<UnitOfMeasure[]>([]);
  readonly productOptions = computed(() => this.products()
    .filter(product => !this.onlySupplierProducts() || !this.purchaseModel().supplier_id ||
      product.supplier_ids?.includes(this.purchaseModel().supplier_id ?? ''))
    .map(product => ({...product,
    displayName: `${product.name} · ${product.base_unit?.symbol || 'und'}`
  }))
);


  readonly purchaseModel = signal({
    supplier_id: null as string | null,
    warehouse_id: null as string | null,
    number: '',
    issue_date: this.today(),
    due_date: this.today(),
    currency: 'USD',
    notes: '',
    items: [
      {
        product_id: null as string | null,
        tax_id: '',
        warehouse_id: null as string | null,
        description: '',
        quantity: 1,
        unit_cost: 0,
        discount: 0,
        batch_code: '',
        expires_on: '',
      },
    ],
  });
  readonly purchaseForm = form(
    this.purchaseModel,
    (schema) => {
      required(schema.supplier_id, { message: 'Selecciona un proveedor.' });
      required(schema.number, { message: 'Ingresa el número del comprobante.' });
      required(schema.issue_date);
      required(schema.due_date);
      applyEach(schema.items, (item) => {
        required(item.description, { message: 'Describe la línea.' });
        min(item.quantity, 1, { message: 'La cantidad debe ser mayor que cero.' });
        min(item.unit_cost, 0);
        min(item.discount, 0);
      });
    },
    { injector: this.injector },
  );

  readonly paymentModel = signal({
    partner_id: '',
    payment_date: this.today(),
    notes: '',
    allow_unapplied: false,
    payments: [{ method: 'transfer' as PaymentMethod, amount: 0, reference: '' }],
    allocations: [{ payable_id: '', amount: 0 }],
  });
  readonly paymentForm = form(
    this.paymentModel,
    (schema) => {
      required(schema.partner_id);
      required(schema.payment_date);
      applyEach(schema.payments, (payment) => {
        required(payment.method);
        min(payment.amount, 0.01);
      });
      applyEach(schema.allocations, (allocation) => {
        required(allocation.payable_id);
        min(allocation.amount, 0.01);
      });
      validate(schema.allocations, ({ value, valueOf }) =>
        value().length === 0 && !valueOf(schema.allow_unapplied)
          ? { kind: 'allocationRequired', message: 'Aplica el pago o márcalo como anticipo.' }
          : undefined,
      );
    },
    { injector: this.injector },
  );

  readonly returnModel = signal({
    purchase_id: '',
    number: '',
    return_date: this.today(),
    reason: '',
    items: [{ purchase_item_id: '', quantity: 1 }],
  });
  readonly returnForm = form(
    this.returnModel,
    (schema) => {
      required(schema.purchase_id);
      required(schema.number);
      required(schema.return_date);
      required(schema.reason);
      applyEach(schema.items, (item) => {
        required(item.purchase_item_id);
        min(item.quantity, 1);
      });
    },
    { injector: this.injector },
  );
  readonly creditModel = signal({ payment_id: '', payable_id: '', amount: 0 });
  readonly creditForm = form(
    this.creditModel,
    (schema) => {
      required(schema.payment_id);
      required(schema.payable_id);
      min(schema.amount, 0.01);
    },
    { injector: this.injector },
  );
  readonly reversalModel = signal({ payment_id: '', reason: '' });
  readonly reversalForm = form(
    this.reversalModel,
    (schema) => {
      required(schema.payment_id);
      required(schema.reason);
    },
    { injector: this.injector },
  );

  readonly preview = computed(() => {
    let subtotal = 0;
    let discount = 0;
    let tax = 0;
    for (const item of this.purchaseModel().items) {
      const gross = this.roundMoney(Number(item.quantity || 0) * Number(item.unit_cost || 0));
      const lineDiscount = Math.min(gross, this.roundMoney(Number(item.discount || 0)));
      const net = this.roundMoney(gross - lineDiscount);
      const rate = this.taxes().find((row) => row.id === item.tax_id)?.percentage ?? 0;
      subtotal = this.roundMoney(subtotal + net);
      discount = this.roundMoney(discount + lineDiscount);
      tax = this.roundMoney(tax + this.roundMoney((net * rate) / 100));
    }
    return { subtotal, discount, tax, total: this.roundMoney(subtotal + tax) };
  });
  readonly availablePayables = computed(() =>
    this.payables().filter(
      (row) => row.partner_id === this.paymentModel().partner_id && row.balance > 0,
    ),
  );
  readonly availableCredits = computed(() =>
    this.payments().filter(
      (row) =>
        row.entry_type === 'disbursement' && row.unapplied_amount > 0 && row.status !== 'reversed',
    ),
  );
  readonly creditPayables = computed(() => {
    const payment = this.availableCredits().find((row) => row.id === this.creditModel().payment_id);
    return this.payables().filter(
      (row) => row.partner_id === payment?.partner_id && row.balance > 0,
    );
  });

  ngOnInit(): void {
    this.productService.listUnitsOfMeasure()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((units) => this.units.set(units));
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.syncModalFromUrl(params.get('modal'), params.get('modalId')));
    this.reload();
  }

  reload(): void {
    forkJoin([
      this.service.listPurchases(),
      this.service.listPayables(),
      this.service.loadAging(),
      this.service.listPayments(),
      this.service.listSuppliers(),
      this.service.listProducts(),
      this.service.listTaxes(),
      this.service.listWarehouses(),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() =>
        this.syncModalFromUrl(
          this.route.snapshot.queryParamMap.get('modal'),
          this.route.snapshot.queryParamMap.get('modalId'),
        ),
      );
  }

  openNewPurchase(): void {
    this.openPurchaseState();
    this.setModalUrl('purchase');
  }
  editPurchase(purchase: Purchase): void {
    this.openPurchaseState(purchase);
    this.setModalUrl('purchase', purchase.id);
  }
  closePurchaseComposer(force = false): void {
    if (!force && this.hasPurchasePendingChanges() && !this.confirmDiscardChanges()) return;
    this.closePurchaseState();
    this.setModalUrl(null);
  }

  private openPurchaseState(purchase?: Purchase): void {
    this.quickCreate.set(null);
    this.quickError.set('');
    this.onlySupplierProducts.set(true);
    if (!purchase) {
      this.editingPurchaseId.set('');
      this.resetPurchase();
      this.purchaseBaseline = JSON.stringify(this.purchaseModel());
      this.purchaseComposerOpen.set(true);
      return;
    }
    this.editingPurchaseId.set(purchase.id);
    this.purchaseModel.set({
      supplier_id: purchase.supplier_id,
      warehouse_id: purchase.warehouse_id ?? '',
      number: purchase.number,
      issue_date: purchase.issue_date,
      due_date: purchase.due_date,
      currency: purchase.currency,
      notes: purchase.notes ?? '',
      items: purchase.items.map((item) => ({
        product_id: item?.product_id ?? null,
        tax_id: item.tax_id ?? '',
        warehouse_id: item.warehouse_id ?? '',
        description: item.description,
        quantity: this.allowsFractional(item.product)
          ? item.quantity
          : Math.max(1, Math.round(Number(item.quantity) || 1)),
        unit_cost: item.unit_cost,
        discount: item.discount,
        batch_code: item.batch_code ?? '',
        expires_on: item.expires_on ?? '',
      })),
    });
    this.purchaseBaseline = JSON.stringify(this.purchaseModel());
    this.purchaseComposerOpen.set(true);
  }

  private closePurchaseState(): void {
    this.quickCreate.set(null);
    this.purchaseComposerOpen.set(false);
    this.editingPurchaseId.set('');
    this.purchaseBaseline = '';
  }
  addPurchaseItem(): void {
    this.purchaseModel.update((model) => ({
      ...model,
      items: [
        ...model.items,
        {
          product_id: null,
          tax_id: '',
          warehouse_id: model.warehouse_id,
          description: '',
          quantity: 1,
          unit_cost: 0,
          discount: 0,
          batch_code: '',
          expires_on: '',
        },
      ],
    }));
  }
  removePurchaseItem(index: number): void {
    this.purchaseModel.update((model) => ({
      ...model,
      items: model.items.filter((_, current) => current !== index),
    }));
  }
  onProductChange(index: number): void {
    this.purchaseModel.update((model) => ({
      ...model,
      items: model.items.map((item, current) => {
        if (current !== index) return item;
        const product = this.products().find((row) => row.id === item.product_id);
        const quantity = this.allowsFractional(product)
          ? item.quantity
          : Math.max(1, Math.round(Number(item.quantity) || 1));
        return {
          ...item,
          description: product?.name ?? item.description,
          tax_id: product?.tax_id ?? item.tax_id,
          unit_cost: Number(product?.cost ?? item.unit_cost),
          quantity,
        };
      }),
    }));
  }

  onSupplierChange(): void {
    this.onlySupplierProducts.set(true);
  }

  openQuickCreate(kind: 'supplier' | 'product', line = 0): void {
    this.quickCreate.set(kind);
    this.quickProductLine.set(line);
    this.quickError.set('');
  }

  async saveQuickSupplier(): Promise<void> {
    if (this.quickSaving()) return;
    const model = this.quickSupplier();
    if (!model.name.trim()) { this.quickError.set('Ingresa el nombre del proveedor.'); return; }
    this.quickSaving.set(true);
    this.quickError.set('');
    try {
      const supplier = await firstValueFrom(this.service.createSupplier({
        name: model.name.trim(), identification_type: model.identification_type,
        identification: model.identification.trim() || null,
        phone: model.phone.trim() || null,
      }));
      this.purchaseModel.update((purchase) => ({ ...purchase, supplier_id: supplier.id }));
      this.onlySupplierProducts.set(true);
      this.quickSupplier.set({ name: '', identification_type: 'ruc', identification: '', phone: '' });
      this.quickCreate.set(null);
    } catch {
      this.quickError.set(this.service.error() ?? 'No se pudo crear el proveedor.');
    } finally { this.quickSaving.set(false); }
  }

  async saveQuickProduct(): Promise<void> {
    if (this.quickSaving()) return;
    const model = this.quickProduct();
    if (model.name.trim().length < 3) { this.quickError.set('Ingresa un nombre de al menos 3 caracteres.'); return; }
    if (model.type !== 'service' && (model.minimum_stock === null || !Number.isFinite(Number(model.minimum_stock)) || Number(model.minimum_stock) < 0)) {
      this.quickError.set('Ingresa un stock mínimo válido.'); return;
    }
    if (!model.allow_fractional_quantity && !Number.isInteger(Number(model.minimum_stock))) {
      this.quickError.set('El stock mínimo debe ser entero si el producto no admite fracciones.'); return;
    }
    const unit = model.type === 'service'
      ? this.units().find((row) => row.code === 'service')
      : this.units().find((row) => row.id === model.base_unit_id)
        ?? this.units().find((row) => row.code === 'unit');
    if (!unit) { this.quickError.set('No se encontró la unidad base.'); return; }
    this.quickSaving.set(true);
    this.quickError.set('');
    try {
      const product = await firstValueFrom(this.productService.create({
        name: model.name.trim(), sku: model.sku.trim() || null, barcode: model.barcode.trim() || null,
        type: model.type, base_unit_id: unit.id,
        track_inventory: model.type !== 'service',
        allow_fractional_quantity: model.allow_fractional_quantity,
        track_batches: model.type !== 'service' && model.track_batches,
        track_expiration: model.type !== 'service' && model.track_batches && model.track_expiration,
        tax_id: model.tax_id || null,
        minimum_stock: model.type === 'service' ? 0 : Number(model.minimum_stock),
        price: Number(model.price) > 0 ? Number(model.price) : null,
      }));
      this.service.products.update((rows) => [{
        id: product.id, name: product.name, type: product.type,
        cost: product.cost, tax_id: product.tax_id, base_unit_id: product.base_unit_id,
        base_unit: product.base_unit ?? null, track_inventory: product.track_inventory,
        allow_fractional_quantity: product.allow_fractional_quantity,
        supplier_ids: [], track_batches: product.track_batches,
        track_expiration: product.track_expiration,
      }, ...rows]);
      this.onlySupplierProducts.set(false);
      this.purchaseModel.update((purchase) => ({ ...purchase,
        items: purchase.items.map((line, index) => index === this.quickProductLine()
          ? { ...line, product_id: product.id } : line),
      }));
      this.onProductChange(this.quickProductLine());
      this.quickProduct.set({ name: '', sku: '', barcode: '', type: 'product', base_unit_id: '', tax_id: '', minimum_stock: null, price: 0, allow_fractional_quantity: false, track_batches: false, track_expiration: false });
      this.quickCreate.set(null);
    } catch {
      this.quickError.set(this.productService.error() ?? 'No se pudo crear el producto.');
    } finally { this.quickSaving.set(false); }
  }

  purchaseUnit(index: number) {
    const productId = this.purchaseModel().items[index]?.product_id;
    return this.products().find((product) => product.id === productId)?.base_unit ?? null;
  }

  purchaseProduct(index: number): ProcurementProduct | undefined {
    return this.products().find((product) => product.id === this.purchaseModel().items[index]?.product_id);
  }

  purchaseQuantityStep(index: number): string {
    const productId = this.purchaseModel().items[index]?.product_id;
    const product = this.products().find((row) => row.id === productId);
    // console.log(this.allowsFractional(product), product?.id);
    if (!this.allowsFractional(product)) return '1';
    const precision = Math.min(6, Math.max(1, product?.base_unit?.decimal_precision ?? 6));
    return (1 / 10 ** precision).toFixed(precision);
  }

  normalizePurchaseQuantity(index: number): void {
    const item = this.purchaseModel().items[index];
    const product = this.products().find((row) => row.id === item?.product_id);
    if (!item || this.allowsFractional(product)) return;
    // console.log(this.allowsFractional(product), product?.id, item.quantity);
    const quantity = Math.max(1, Math.round(Number(item.quantity) || 1));
    if (quantity !== Number(item.quantity)) {
      this.purchaseModel.update((model) => ({
        ...model,
        items: model.items.map((line, current) => current === index ? { ...line, quantity } : line),
      }));
    }
  }

  private allowsFractional(product: ProcurementProduct | null | undefined): boolean {
    const value = product?.allow_fractional_quantity as unknown;
    // console.log('allowsFractional', product?.id, value, typeof value);
    return value === true || value === 1 || value === '1' || value === 'true';
  }

  returnUnit(purchaseItemId: string) {
    return (
      this.selectedPurchase()?.items.find((item) => item.id === purchaseItemId)?.product
        ?.base_unit ?? null
    );
  }

  returnQuantityStep(purchaseItemId: string): string {
    const product = this.selectedPurchase()?.items.find(
      (item) => item.id === purchaseItemId,
    )?.product;
    if (!this.allowsFractional(product)) return '1';
    const precision = Math.min(6, Math.max(1, product?.base_unit?.decimal_precision ?? 6));
    return (1 / 10 ** precision).toFixed(precision);
  }
  submitPurchase(): void {
    submit(this.purchaseForm, async () => {
      const model = this.purchaseModel();
      const payload: PurchasePayload = {
        ...model,
        warehouse_id: model.warehouse_id ?? null,
        notes: model.notes || null,
        items: model.items.map((item) => ({
          ...item,
          product_id: item.product_id || null,
          tax_id: item.tax_id || null,
          warehouse_id: item.warehouse_id || model.warehouse_id || null,
          batch_code: item.batch_code?.trim() || null,
          expires_on: item.expires_on || null,
        })),
      };
      const editingId = this.editingPurchaseId();
      if (editingId) await firstValueFrom(this.service.updatePurchase(editingId, payload));
      else await firstValueFrom(this.service.createPurchase(payload, crypto.randomUUID()));
      this.closePurchaseComposer(true);
      await firstValueFrom(this.service.listProducts());
      await this.refreshLedgers();
    });
  }
  async receivePurchase(purchase: Purchase): Promise<void> {
    await firstValueFrom(this.service.receivePurchase(purchase.id, crypto.randomUUID()));
    await this.refreshLedgers();
  }
  async cancelPurchase(purchase: Purchase): Promise<void> {
    const reason = window.prompt('Motivo de anulación de la compra:');
    if (reason && reason.trim().length >= 5) {
      await firstValueFrom(this.service.cancelPurchase(purchase.id, reason));
      await this.refreshLedgers();
    }
  }
  selectPurchase(purchase: Purchase): void {
    this.selectedPurchase.set(purchase);
  }

  startReturn(purchase: Purchase): void {
    this.openReturnState(purchase);
    this.setModalUrl('return', purchase.id);
  }

  closeReturnComposer(force = false): void {
    if (!force && this.hasReturnPendingChanges() && !this.confirmDiscardChanges()) return;
    this.closeReturnState();
    this.setModalUrl(null);
  }

  private openReturnState(purchase: Purchase): void {
    const first = purchase.items.find((item) => item.returned_quantity < item.quantity);
    this.selectedPurchase.set(purchase);
    this.returnModel.set({
      purchase_id: purchase.id,
      number: `DEV-${purchase.number}`,
      return_date: this.today(),
      reason: '',
      items: [{ purchase_item_id: first?.id ?? '', quantity: 1 }],
    });
    this.returnBaseline = JSON.stringify(this.returnModel());
    this.returnComposerOpen.set(true);
  }

  private closeReturnState(): void {
    this.returnComposerOpen.set(false);
    this.returnBaseline = '';
  }
  addReturnItem(): void {
    this.returnModel.update((model) => ({
      ...model,
      items: [...model.items, { purchase_item_id: '', quantity: 1 }],
    }));
  }
  removeReturnItem(index: number): void {
    this.returnModel.update((model) => ({
      ...model,
      items: model.items.filter((_, current) => current !== index),
    }));
  }
  submitReturn(): void {
    submit(this.returnForm, async () => {
      const model = this.returnModel();
      await firstValueFrom(
        this.service.returnPurchase(model.purchase_id, model, crypto.randomUUID()),
      );
      this.closeReturnComposer(true);
      await this.refreshLedgers();
    });
  }

  startPayment(payable?: Payable): void {
    this.openPaymentState(payable);
    this.setModalUrl('payment', payable?.id);
  }

  closePaymentComposer(force = false): void {
    if (!force && this.hasPaymentPendingChanges() && !this.confirmDiscardChanges()) return;
    this.closePaymentState();
    this.setModalUrl(null);
  }

  private openPaymentState(payable?: Payable): void {
    this.paymentSourcePayableId = payable?.id ?? '';
    this.paymentModel.set({
      partner_id: payable?.partner_id ?? '',
      payment_date: this.today(),
      notes: '',
      allow_unapplied: !payable,
      payments: [{ method: 'transfer', amount: payable?.balance ?? 0, reference: '' }],
      allocations: payable ? [{ payable_id: payable.id, amount: payable.balance }] : [],
    });
    this.paymentBaseline = JSON.stringify(this.paymentModel());
    this.paymentComposerOpen.set(true);
  }

  private closePaymentState(): void {
    this.paymentComposerOpen.set(false);
    this.paymentBaseline = '';
    this.paymentSourcePayableId = '';
  }
  addTender(): void {
    this.paymentModel.update((model) => ({
      ...model,
      payments: [...model.payments, { method: 'cash', amount: 0, reference: '' }],
    }));
  }
  removeTender(index: number): void {
    this.paymentModel.update((model) => ({
      ...model,
      payments: model.payments.filter((_, current) => current !== index),
    }));
  }
  addAllocation(): void {
    this.paymentModel.update((model) => ({
      ...model,
      allocations: [...model.allocations, { payable_id: '', amount: 0 }],
    }));
  }
  removeAllocation(index: number): void {
    this.paymentModel.update((model) => ({
      ...model,
      allocations: model.allocations.filter((_, current) => current !== index),
    }));
  }
  fillAllocation(index: number): void {
    this.paymentModel.update((model) => ({
      ...model,
      allocations: model.allocations.map((row, current) =>
        current === index
          ? {
              ...row,
              amount:
                this.availablePayables().find((item) => item.id === row.payable_id)?.balance ?? 0,
            }
          : row,
      ),
    }));
  }
  submitPayment(): void {
    submit(this.paymentForm, async () => {
      const model = this.paymentModel();
      await firstValueFrom(
        this.service.pay(
          {
            ...model,
            notes: model.notes || undefined,
            payments: model.payments.map((row) => ({
              ...row,
              reference: row.reference || undefined,
            })),
          },
          crypto.randomUUID(),
        ),
      );
      this.closePaymentComposer(true);
      await this.refreshLedgers();
    });
  }

  fillCredit(): void {
    const credit = this.availableCredits().find((row) => row.id === this.creditModel().payment_id);
    const payable = this.creditPayables().find((row) => row.id === this.creditModel().payable_id);
    this.creditModel.update((model) => ({
      ...model,
      amount: Math.min(credit?.unapplied_amount ?? 0, payable?.balance ?? 0),
    }));
  }
  onCreditPaymentChange(): void {
    this.creditModel.update((model) => ({ ...model, payable_id: '', amount: 0 }));
  }
  onPaymentPartnerChange(): void {
    this.paymentModel.update((model) => ({ ...model, allocations: [] }));
  }
  submitCredit(): void {
    submit(this.creditForm, async () => {
      const model = this.creditModel();
      await firstValueFrom(
        this.service.allocate(
          model.payment_id,
          model.payable_id,
          model.amount,
          crypto.randomUUID(),
        ),
      );
      this.creditModel.set({ payment_id: '', payable_id: '', amount: 0 });
      await this.refreshLedgers();
    });
  }
  startReversal(payment: OutgoingPayment): void {
    this.reversalModel.set({ payment_id: payment.id, reason: '' });
  }
  submitReversal(): void {
    submit(this.reversalForm, async () => {
      const model = this.reversalModel();
      await firstValueFrom(
        this.service.reversePayment(model.payment_id, model.reason, crypto.randomUUID()),
      );
      this.reversalModel.set({ payment_id: '', reason: '' });
      await this.refreshLedgers();
    });
  }

  upload(event: Event, purchase: Purchase): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.service
      .uploadAttachment(purchase.id, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.reload(), error: () => undefined });
  }
  download(purchase: Purchase, attachmentId: string, filename: string): void {
    this.service
      .downloadAttachment(purchase.id, attachmentId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((blob) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        URL.revokeObjectURL(url);
      });
  }
  statusLabel(status: PurchaseStatus): string {
    return {
      draft: 'Borrador',
      received: 'Recibida',
      partially_returned: 'Dev. parcial',
      returned: 'Devuelta',
      cancelled: 'Anulada',
    }[status];
  }
  money(value: number): string {
    return new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(value);
  }

  quantity(value: number | string | null | undefined, precision = 6): string {
    if (value === null || value === undefined) return '—';
    return new Intl.NumberFormat('es-EC', { maximumFractionDigits: precision }).format(
      Number(value),
    );
  }

  private roundMoney(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  hasPendingChanges(): boolean {
    return (
      this.hasPurchasePendingChanges() ||
      this.hasPaymentPendingChanges() ||
      this.hasReturnPendingChanges()
    );
  }

  confirmDiscardChanges(): boolean {
    return window.confirm('Tienes cambios sin guardar. ¿Deseas descartarlos y salir?');
  }

  @HostListener('window:beforeunload', ['$event'])
  protectPendingChanges(event: BeforeUnloadEvent): void {
    if (!this.hasPendingChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  private hasPurchasePendingChanges(): boolean {
    return (
      this.purchaseComposerOpen() && JSON.stringify(this.purchaseModel()) !== this.purchaseBaseline
    );
  }

  private hasPaymentPendingChanges(): boolean {
    return (
      this.paymentComposerOpen() && JSON.stringify(this.paymentModel()) !== this.paymentBaseline
    );
  }

  private hasReturnPendingChanges(): boolean {
    return this.returnComposerOpen() && JSON.stringify(this.returnModel()) !== this.returnBaseline;
  }

  private syncModalFromUrl(modal: string | null, modalId: string | null): void {
    const currentModal = this.currentModal();
    const targetMatchesCurrent =
      currentModal === modal &&
      (modal !== 'purchase' || (modalId ?? '') === this.editingPurchaseId()) &&
      (modal !== 'payment' || (modalId ?? '') === this.paymentSourcePayableId) &&
      (modal !== 'return' || (modalId ?? '') === this.returnModel().purchase_id);
    if (targetMatchesCurrent) return;

    if (currentModal && this.hasPendingChanges() && !this.confirmDiscardChanges()) {
      this.restoreCurrentModalUrl(true);
      return;
    }

    this.closeAllModalStates();

    if (modal === 'purchase') {
      if (modalId) {
        const purchase = this.purchases().find((row) => row.id === modalId);
        if (purchase && this.canUpdate()) this.openPurchaseState(purchase);
      } else if (this.canCreate()) {
        this.openPurchaseState();
      }
      return;
    }

    if (modal === 'payment' && this.canPay()) {
      const payable = modalId ? this.payables().find((row) => row.id === modalId) : undefined;
      if (!modalId || payable) this.openPaymentState(payable);
      return;
    }

    if (modal === 'return' && modalId && this.canReturn()) {
      const purchase = this.purchases().find((row) => row.id === modalId);
      if (purchase) this.openReturnState(purchase);
    }
  }

  private currentModal(): string | null {
    if (this.purchaseComposerOpen()) return 'purchase';
    if (this.paymentComposerOpen()) return 'payment';
    if (this.returnComposerOpen()) return 'return';
    return null;
  }

  private restoreCurrentModalUrl(replaceUrl = false): void {
    const modal = this.currentModal();
    if (modal === 'purchase') {
      this.setModalUrl(modal, this.editingPurchaseId() || null, replaceUrl);
    } else if (modal === 'payment') {
      this.setModalUrl(modal, this.paymentSourcePayableId || null, replaceUrl);
    } else if (modal === 'return') {
      this.setModalUrl(modal, this.returnModel().purchase_id, replaceUrl);
    }
  }

  private closeAllModalStates(): void {
    this.closePurchaseState();
    this.closePaymentState();
    this.closeReturnState();
  }

  private setModalUrl(
    modal: 'purchase' | 'payment' | 'return' | null,
    modalId: string | null = null,
    replaceUrl = false,
  ): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { modal, modalId: modal ? modalId : null },
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  private async refreshLedgers(): Promise<void> {
    await firstValueFrom(
      forkJoin([
        this.service.listPurchases(),
        this.service.listPayables(),
        this.service.loadAging(),
        this.service.listPayments(),
      ]),
    );
  }
  private resetPurchase(): void {
    this.purchaseModel.set({
      supplier_id: null as string | null,
      warehouse_id: null as string | null,
      number: '',
      issue_date: this.today(),
      due_date: this.today(),
      currency: 'USD',
      notes: '',
      items: [
        {
          product_id: null,
          tax_id: '',
          warehouse_id: '',
          description: '',
          quantity: 1,
          unit_cost: 0,
          discount: 0,
          batch_code: '',
          expires_on: '',
        },
      ],
    });
  }
  private today(): string {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  }
}
