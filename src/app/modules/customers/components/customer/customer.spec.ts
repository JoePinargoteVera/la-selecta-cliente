import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { Customer } from './customer';
import { CustomerService } from '../../services/customer';

describe('Customer', () => {
  let component: Customer;
  let fixture: ComponentFixture<Customer>;
  const customerServiceMock = {
    partners: signal([]),
    isLoading: signal(false),
    error: signal<string | null>(null),
    list: () => of([]),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Customer],
      providers: [provideRouter([]), { provide: CustomerService, useValue: customerServiceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(Customer);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
