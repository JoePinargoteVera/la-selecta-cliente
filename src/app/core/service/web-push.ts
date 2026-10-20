import { API_TRANSPORT } from '../http/api-client';

import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { APP_API } from '../constants/app.constants';
import { ApiResponse } from '../http/api-response.model';

@Injectable({ providedIn: 'root' })
export class WebPushService {
  private readonly http = inject(API_TRANSPORT);
  private readonly endpoint = `/web-push`;

  async publicKey(): Promise<string | null> {
    const response = await firstValueFrom(this.http.get<ApiResponse<{ public_key: string | null }>>(`${this.endpoint}/key`));
    return response.data?.public_key ?? null;
  }

  async subscribe(): Promise<void> {
    if (!window.isSecureContext) {
      throw new Error('Los avisos push requieren HTTPS o localhost.');
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      throw new Error('Este navegador no admite avisos push.');
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('El navegador no concedió permiso para avisos.');
    const publicKey = await this.publicKey();
    if (!publicKey) throw new Error('Web Push aún no está configurado en el servidor.');

    try {
      await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
    } catch {
      throw new Error('No se pudo instalar el servicio de notificaciones. Comprueba que /push-sw.js se sirva por HTTPS como JavaScript.');
    }
    const registration = await navigator.serviceWorker.ready;
    const key = this.decodeBase64Url(publicKey);
    const existing = await registration.pushManager.getSubscription();
    if (existing && !(await this.isSubscribed())) await existing.unsubscribe();
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      try {
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      } catch (error) {
        if (error instanceof Error && /push service error/i.test(error.message)) {
          const brave = await this.isBrave();
          throw new Error(brave
            ? 'Brave no pudo registrar avisos push. Abre brave://settings/privacy, activa «Usar servicios de Google para la mensajería push», reinicia Brave y vuelve a intentarlo.'
            : 'El servicio push del navegador no respondió. Revisa la conexión y la configuración de mensajería push del navegador.');
        }
        throw error;
      }
    }
    await firstValueFrom(this.http.post(`${this.endpoint}/subscription`, subscription.toJSON()));
  }

  async unsubscribe(): Promise<void> {
    if (!('serviceWorker' in navigator)) return;
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await firstValueFrom(this.http.delete(`${this.endpoint}/subscription`, { body: { endpoint: subscription.endpoint } }));
    await subscription.unsubscribe();
  }

  async isSubscribed(): Promise<boolean> {
    if (!('serviceWorker' in navigator)) return false;
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return false;
    const response = await firstValueFrom(this.http.post<ApiResponse<{ subscribed: boolean }>>(
      `${this.endpoint}/subscription/status`, { endpoint: subscription.endpoint },
    ));
    return response.data.subscribed;
  }

  private decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
    const result = new Uint8Array(new ArrayBuffer(bytes.length));
    result.set(bytes);
    return result;
  }

  private async isBrave(): Promise<boolean> {
    const browser = navigator as Navigator & { brave?: { isBrave?: () => Promise<boolean> } };
    try {
      return await browser.brave?.isBrave?.() ?? false;
    } catch {
      return false;
    }
  }
}
