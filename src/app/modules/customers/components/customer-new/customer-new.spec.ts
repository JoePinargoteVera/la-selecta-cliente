import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CustomerNew } from './customer-new';
import { CustomerService } from '../../services/customer';

describe('CustomerNew', () => {
  let component: CustomerNew;
  let fixture: ComponentFixture<CustomerNew>;
  const customerServiceMock = {
    isLoading: signal(false),
    error: signal<string | null>(null),
    successMessage: signal<string | null>(null),
    create: vi.fn(() => of({ id: 1, name: 'Cliente Test', identification: '0000000000' })),
    clearMessages: () => undefined,
  };

  beforeEach(async () => {
    customerServiceMock.isLoading.set(false);
    customerServiceMock.create.mockClear();
    await TestBed.configureTestingModule({
      imports: [CustomerNew],
      providers: [provideRouter([]), { provide: CustomerService, useValue: customerServiceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(CustomerNew);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('disables the reactive form from the control model while saving', async () => {
    customerServiceMock.isLoading.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.customerForm.disabled).toBe(true);

    customerServiceMock.isLoading.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.customerForm.enabled).toBe(true);
  });

  it('shows a fixed partner type and only keeps the identification type select', () => {
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('Tipo de registro');
    expect(element.textContent).toContain('Cliente');
    expect(element.querySelectorAll('select')).toHaveLength(1);
  });

  it('submits the role assigned by the current route', () => {
    component.customerForm.setValue({
      name: 'Cliente de prueba',
      identification: '0912345678',
      email: '',
      phone: '',
      address: '',
      identification_type: 'ci',
    });

    component.onSubmit();

    expect(customerServiceMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'customer',
        roles: ['customer'],
      }),
    );
  });
});
