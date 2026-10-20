import { AfterViewInit, Directive, ElementRef, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Output, Renderer2, inject } from '@angular/core';

export interface TablePaginationMeta {
  current_page: number;
  last_page: number;
  total: number;
}

/** Limits the visible rows of a rendered table and keeps its controls next to the table. */
@Directive({ selector: 'table[appPaginateTable]' })
export class PaginateTableDirective implements AfterViewInit, OnChanges, OnDestroy {
  @Input() remotePagination: TablePaginationMeta | null = null;
  @Output() pageRequested = new EventEmitter<number>();
  private readonly table: HTMLTableElement = inject(ElementRef).nativeElement as HTMLTableElement;
  private readonly renderer = inject(Renderer2);
  private readonly zone = inject(NgZone);
  private readonly pageSize = 10;
  private readonly disposers: Array<() => void> = [];
  private observer?: MutationObserver;
  private frame: number | null = null;
  private page = 1;
  private controls?: HTMLElement;
  private summary?: HTMLElement;
  private previous?: HTMLButtonElement;
  private next?: HTMLButtonElement;

  ngAfterViewInit(): void {
    const parent = this.table.parentElement;
    const anchor = parent?.classList.contains('ui-table-region') ? parent : this.table;
    if (!anchor.parentNode) return;

    const controls = this.renderer.createElement('nav') as HTMLElement;
    this.renderer.addClass(controls, 'ui-table-pagination');
    this.renderer.setAttribute(controls, 'aria-label', `Paginación de ${parent?.getAttribute('aria-label') || this.table.getAttribute('aria-label') || 'tabla'}`);
    const summary = this.renderer.createElement('span') as HTMLElement;
    this.renderer.addClass(summary, 'ui-table-pagination__summary');
    this.renderer.appendChild(controls, summary);
    const actions = this.renderer.createElement('div') as HTMLElement;
    this.renderer.addClass(actions, 'ui-table-pagination__actions');
    const previous = this.makeButton('Anterior');
    const next = this.makeButton('Siguiente');
    this.renderer.appendChild(actions, previous);
    this.renderer.appendChild(actions, next);
    this.renderer.appendChild(controls, actions);
    this.renderer.insertBefore(anchor.parentNode, controls, anchor.nextSibling);
    this.controls = controls;
    this.summary = summary;
    this.previous = previous;
    this.next = next;
    this.disposers.push(this.renderer.listen(previous, 'click', () => this.changePage(-1)));
    this.disposers.push(this.renderer.listen(next, 'click', () => this.changePage(1)));
    this.disposers.push(this.renderer.listen('window', 'resize', () => this.scheduleUpdate()));

    this.zone.runOutsideAngular(() => {
      this.observer = new MutationObserver((mutations) => {
        if (mutations.some((mutation) => Array.from(mutation.addedNodes).some((node) => node.nodeName === 'TR' || node.nodeName === 'TBODY')
          || Array.from(mutation.removedNodes).some((node) => node.nodeName === 'TR' || node.nodeName === 'TBODY'))) this.page = 1;
        this.scheduleUpdate();
      });
      this.observer.observe(this.table, { childList: true, subtree: true });
      this.scheduleUpdate();
    });
  }

  ngOnChanges(): void {
    if (this.controls) this.scheduleUpdate();
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.disposers.forEach((dispose) => dispose());
    this.controls?.remove();
  }

  private makeButton(label: string): HTMLButtonElement {
    const button = this.renderer.createElement('button') as HTMLButtonElement;
    this.renderer.setAttribute(button, 'type', 'button');
    this.renderer.appendChild(button, this.renderer.createText(label));
    return button;
  }

  private scheduleUpdate(): void {
    if (this.frame !== null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.update();
    });
  }

  private changePage(direction: number): void {
    if (this.remotePagination) {
      const requested = this.remotePagination.current_page + direction;
      if (requested >= 1 && requested <= this.remotePagination.last_page) this.zone.run(() => this.pageRequested.emit(requested));
      return;
    }
    this.page += direction;
    this.update();
    this.table.scrollIntoView?.({ block: 'start', behavior: 'auto' });
  }

  private update(): void {
    const rows = Array.from(this.table.querySelectorAll<HTMLTableRowElement>('tbody tr'));
    if (this.remotePagination) {
      rows.forEach((row) => { this.renderer.setProperty(row, 'hidden', false); this.renderer.removeStyle(row, 'display'); });
      if (!this.controls || !this.summary || !this.previous || !this.next) return;
      const meta = this.remotePagination;
      this.renderer.setStyle(this.controls, 'display', meta.last_page > 1 && this.table.getClientRects().length ? 'flex' : 'none');
      this.renderer.setProperty(this.summary, 'textContent', `${meta.total} registros · Página ${meta.current_page} de ${meta.last_page}`);
      this.renderer.setProperty(this.previous, 'disabled', meta.current_page <= 1);
      this.renderer.setProperty(this.next, 'disabled', meta.current_page >= meta.last_page);
      return;
    }
    const pages = Math.max(1, Math.ceil(rows.length / this.pageSize));
    this.page = Math.max(1, Math.min(this.page, pages));
    rows.forEach((row, index) => {
      const visible = index >= (this.page - 1) * this.pageSize && index < this.page * this.pageSize;
      this.renderer.setProperty(row, 'hidden', !visible);
      if (visible) this.renderer.removeStyle(row, 'display');
      else this.renderer.setStyle(row, 'display', 'none');
    });
    if (!this.controls || !this.summary || !this.previous || !this.next) return;
    this.renderer.setStyle(this.controls, 'display', rows.length > this.pageSize && this.table.getClientRects().length ? 'flex' : 'none');
    this.renderer.setProperty(this.summary, 'textContent', `${rows.length} registros · Página ${this.page} de ${pages}`);
    this.renderer.setProperty(this.previous, 'disabled', this.page <= 1);
    this.renderer.setProperty(this.next, 'disabled', this.page >= pages);
  }
}
