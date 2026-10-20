import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PaginateTableDirective } from './paginate-table.directive';

@Component({
  imports: [PaginateTableDirective],
  template: `<div aria-label="Movimientos"><table appPaginateTable [remotePagination]="remote()" (pageRequested)="requested.set($event)"><tbody>
    @for (item of items(); track item) { <tr><td>{{ item }}</td></tr> }
  </tbody></table></div>`,
})
class TableHost {
  readonly items = signal(Array.from({ length: 12 }, (_, index) => index + 1));
  readonly remote = signal<{ current_page: number; last_page: number; total: number } | null>(null);
  readonly requested = signal<number | null>(null);
}

describe('PaginateTableDirective', () => {
  let fixture: ComponentFixture<TableHost>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TableHost] }).compileComponents();
    fixture = TestBed.createComponent(TableHost);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 40));
  });

  it('limits a table to ten rows and shows remaining rows on the next page', async () => {
    const rows = () => Array.from(fixture.nativeElement.querySelectorAll('tbody tr')) as HTMLTableRowElement[];
    const visible = () => rows().filter((row) => !row.hidden);
    expect(visible()).toHaveLength(10);

    const next = fixture.nativeElement.querySelector('.ui-table-pagination__actions button:last-child') as HTMLButtonElement;
    next.click();
    expect(visible()).toHaveLength(2);
    expect(visible()[0].textContent?.trim()).toBe('11');

    fixture.componentInstance.items.set([1, 2, 3]);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(visible()).toHaveLength(3);
    expect(fixture.nativeElement.querySelector('.ui-table-pagination__summary').textContent).toContain('Página 1 de 1');
  });

  it('requests the next server page without hiding rows already returned by the server', async () => {
    fixture.componentInstance.remote.set({ current_page: 2, last_page: 4, total: 40 });
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 40));

    const rows = Array.from(fixture.nativeElement.querySelectorAll('tbody tr')) as HTMLTableRowElement[];
    expect(rows.filter((row) => !row.hidden)).toHaveLength(12);
    expect(fixture.nativeElement.querySelector('.ui-table-pagination__summary').textContent).toContain('Página 2 de 4');
    (fixture.nativeElement.querySelector('.ui-table-pagination__actions button:last-child') as HTMLButtonElement).click();
    expect(fixture.componentInstance.requested()).toBe(3);
  });
});
