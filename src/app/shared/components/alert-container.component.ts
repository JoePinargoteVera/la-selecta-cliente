import { AppIcon } from './app-icon/app-icon';
import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AlertService } from '../services/alert.service';

@Component({
  selector: 'app-alert-container',
  standalone: true,
  imports: [AppIcon, CommonModule],
  template: `
    <div class="alert-stack">
      @for (alert of alerts(); track alert.id) {
        <div [class]="getAlertClasses(alert.type)" class="app-toast animate-fade-in"
          [attr.role]="alert.type === 'error' ? 'alert' : 'status'" aria-atomic="true">
          <app-icon class="app-icon app-toast__icon" aria-hidden="true" [name]="getAlertIcon(alert.type)" />
          <div>
            <strong>{{ getAlertTitle(alert.type) }}</strong>
            <p>{{ alert.message }}</p>
          </div>
          <button type="button" (click)="remove(alert.id)" aria-label="Cerrar alerta">
            <app-icon class="app-icon" aria-hidden="true" name="close" />
          </button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      @keyframes fadeIn {
        from {
          opacity: 0;
          transform: translateY(-10px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      .animate-fade-in {
        animation: fadeIn 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
      }
      .alert-stack {
        position: fixed;
        z-index: 300;
        top: 1rem;
        right: 1rem;
        display: grid;
        width: min(24rem, calc(100vw - 2rem));
        gap: 0.55rem;
      }
      .app-toast {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        align-items: start;
        gap: 0.7rem;
        border: 1px solid var(--outline-variant);
        border-radius: var(--radius-xl);
        background: var(--surface-container-lowest);
        padding: 0.85rem;
        box-shadow: var(--shadow-modal);
        color: var(--on-surface);
      }
      .app-toast__icon {
        font-size: 1.25rem;
      }
      .app-toast > div {
        display: grid;
        gap: 0.2rem;
      }
      .app-toast strong {
        font-size: 0.78rem;
      }
      .app-toast p {
        margin: 0;
        color: var(--on-surface-variant);
        font-size: 0.76rem;
        line-height: 1.45;
      }
      .app-toast button {
        display: grid;
        width: 2rem;
        min-width: 2rem;
        min-height: 2rem;
        place-items: center;
        border-radius: var(--radius-lg);
        background: transparent;
        color: inherit;
      }
      .app-toast button:hover {
        background: var(--surface-container-low);
      }
      .app-toast button .app-icon {
        font-size: 1rem;
      }
      .app-toast--success .app-toast__icon {
        color: var(--success);
      }
      .app-toast--error .app-toast__icon {
        color: var(--error);
      }
      .app-toast--warning .app-toast__icon {
        color: var(--tertiary);
      }
      .app-toast--info .app-toast__icon {
        color: var(--primary);
      }
    `,
  ],
})
export class AlertContainerComponent {
  private alertService = inject(AlertService);
  alerts = this.alertService.alerts;

  getAlertClasses(type: string): string {
    const typeClasses: Record<string, string> = {
      success: 'app-toast app-toast--success animate-fade-in',
      error: 'app-toast app-toast--error animate-fade-in',
      warning: 'app-toast app-toast--warning animate-fade-in',
      info: 'app-toast app-toast--info animate-fade-in',
    };
    return typeClasses[type] || typeClasses['info'];
  }

  getAlertTitle(type: string): string {
    const titles: Record<string, string> = {
      success: 'Éxito',
      error: 'Error',
      warning: 'Advertencia',
      info: 'Información',
    };
    return titles[type] || 'Mensaje';
  }

  getAlertIcon(type: string): string {
    return (
      { success: 'check_circle', error: 'error', warning: 'warning', info: 'info' }[type] ?? 'info'
    );
  }

  remove(id: string): void {
    this.alertService.remove(id);
  }
}
