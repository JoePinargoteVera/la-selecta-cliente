import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ComboboxComponent } from './combobox-component';

describe('ComboboxComponent', () => {
  let component: ComboboxComponent<Object>;
  let fixture: ComponentFixture<ComboboxComponent<Object>>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ComboboxComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ComboboxComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('items', []);
    fixture.componentRef.setInput('campoTexto', 'name');
    fixture.componentRef.setInput('campoValor', 'id');
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
