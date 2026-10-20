import { Injectable, signal } from '@angular/core';

export type AlertType = 'success' | 'error' | 'warning' | 'info';

export interface Alert {
  id: string;
  type: AlertType;
  message: string;
  duration?: number;
}

@Injectable({
  providedIn: 'root',
})
export class AlertService {
  alerts = signal<Alert[]>([]);
  private alertCounter = 0;
  private readonly recentAlerts = new Map<string, number>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  show(message: string, type: AlertType = 'info', duration = 5000): void {
    const key = `${type}:${message.trim()}`;
    const now = Date.now();
    const previous = this.recentAlerts.get(key);
    if (previous !== undefined && now - previous < 2500) return;
    this.recentAlerts.set(key, now);
    if (this.recentAlerts.size > 100) {
      for (const [recentKey, timestamp] of this.recentAlerts) {
        if (now - timestamp >= 2500) this.recentAlerts.delete(recentKey);
      }
      while (this.recentAlerts.size > 100) {
        const oldestKey = this.recentAlerts.keys().next().value;
        if (oldestKey === undefined) break;
        this.recentAlerts.delete(oldestKey);
      }
    }

    const id = `alert-${++this.alertCounter}`;
    const alert: Alert = { id, message, type, duration };

    this.alerts.update((current) => [...current, alert].slice(-4));

    if (duration) {
      this.timers.set(id, setTimeout(() => this.remove(id), duration));
    }
  }

  success(message: string, duration = 5000): void {
    this.show(message, 'success', duration);
  }

  error(message: string, duration = 5000): void {
    this.show(message, 'error', duration);
  }

  warning(message: string, duration = 5000): void {
    this.show(message, 'warning', duration);
  }

  info(message: string, duration = 5000): void {
    this.show(message, 'info', duration);
  }

  remove(id: string): void {
    const timer = this.timers.get(id);
    if (timer) clearTimeout(timer);
    this.timers.delete(id);
    this.alerts.update((current) => current.filter((alert) => alert.id !== id));
  }

  clear(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
    this.alerts.set([]);
  }
}
