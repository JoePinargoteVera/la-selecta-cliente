import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SearchComponent } from './search-component';

describe('SearchComponent', () => {
  let component: SearchComponent<Object>;
  let fixture: ComponentFixture<SearchComponent<Object>>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SearchComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SearchComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('items', []);
    fixture.componentRef.setInput('campoBusqueda', 'name');
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
