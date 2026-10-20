import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, Subscription } from 'rxjs';
import { finalize } from 'rxjs';
import { PaginationMeta, PortalDocument } from '../../models/customer-portal.models';
import { CustomerPortalService } from '../../services/customer-portal';

import { AutoFilterDirective } from '../../../../shared/directives/auto-filter.directive';

@Component({
  selector: 'app-portal-documents',
  imports: [AppIcon, PaginateTableDirective, AutoFilterDirective, CurrencyPipe, DatePipe, RouterLink, FormsModule],
  templateUrl: './portal-documents.html',
  styleUrls: ['./portal-documents.css', '../portal-workspace.css'],
})
export class PortalDocuments implements OnInit {
  private readonly portal = inject(CustomerPortalService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private queryRequest?: Subscription;
  readonly documents = signal<PortalDocument[]>([]);
  readonly pagination = signal<PaginationMeta | null>(null);
  readonly isLoading = signal(true);
  search = '';
  type = '';
  status = '';
  dateFrom = '';
  dateTo = '';

  ngOnInit(): void {
    this.portal.me().subscribe({ error: () => undefined });
    this.loadDocuments();
  }

  loadDocuments(page = 1): void {
    this.queryRequest?.unsubscribe();
    this.isLoading.set(true);
    this.queryRequest = this.portal
      .documents({
        search: this.search,
        type: this.type,
        status: this.status,
        date_from: this.dateFrom,
        date_to: this.dateTo,
        page,
        per_page: 10,
      })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.isLoading.set(false)))
      .subscribe({ next: (response) => { this.documents.set(response.data); this.pagination.set(response.meta); }, error: () => undefined });
  }

  download(invoice: PortalDocument, kind: 'ride' | 'xml'): void {
    firstValueFrom(this.portal.downloadCustomerArtifact(invoice.id, kind))
      .then((blob) => {
        this.portal.saveBlob(
          blob,
          `${kind === 'ride' ? 'RIDE' : 'XML'}-${invoice.number}.${kind === 'ride' ? 'pdf' : 'xml'}`,
        );
      })
      .catch(() => undefined);
  }

  async closeSession(): Promise<void> {
    try {
      await firstValueFrom(this.portal.logout());
    } catch {
      /* La sesión local también debe cerrarse si el servidor no responde. */
    }
    this.portal.clearSession();
    await this.router.navigate(['/portal']);
  }
}
