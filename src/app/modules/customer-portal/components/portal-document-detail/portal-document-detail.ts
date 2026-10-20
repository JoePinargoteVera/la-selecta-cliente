import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PortalDocument } from '../../models/customer-portal.models';
import { CustomerPortalService } from '../../services/customer-portal';
@Component({
  selector: 'app-portal-document-detail',
  imports: [AppIcon, CurrencyPipe, DatePipe, DecimalPipe, RouterLink],
  templateUrl: './portal-document-detail.html',
  styleUrls: ['../portal-workspace.css', './portal-document-detail.css'],
})
export class PortalDocumentDetail implements OnInit {
  private readonly api = inject(CustomerPortalService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly document = signal<PortalDocument | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  ngOnInit() {
    this.api
      .document(this.route.snapshot.paramMap.get('id')!)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (value) => {
          this.document.set(value);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
  download(d: PortalDocument, k: 'ride' | 'xml') {
    firstValueFrom(this.api.downloadCustomerArtifact(d.id, k)).then((b) =>
      this.api.saveBlob(
        b,
        `${k === 'ride' ? 'RIDE' : 'XML'}-${d.number}.${k === 'ride' ? 'pdf' : 'xml'}`,
      ),
    );
  }
}
