import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { BrowserDevices, DeviceKind, DeviceTransport, LocalDevice } from '../../services/browser-devices';

@Component({
  selector: 'app-devices-printers',
  imports: [AppIcon, ],
  templateUrl: './devices-printers.html',
  styleUrl: './devices-printers.css',
})
export class DevicesPrinters implements OnInit {
  private readonly browserDevices = inject(BrowserDevices);
  private readonly destroyRef = inject(DestroyRef);
  readonly devices = signal<LocalDevice[]>([]);
  readonly selectedId = signal<string | null>(null);
  readonly category = signal<DeviceKind | 'all'>('all');
  readonly pairingKind = signal<DeviceKind>('printer');
  readonly pairingTransport = signal<DeviceTransport>('serial');
  readonly networkName = signal('');
  readonly networkHost = signal('');
  readonly networkPort = signal(9100);
  readonly loading = signal(false);
  readonly message = signal('');
  readonly scanResult = signal<string | null>(null);
  readonly receiptPrinter = signal(this.browserDevices.receiptPrinter());
  readonly capabilities = this.browserDevices.capabilities();
  readonly secure = window.isSecureContext;
  readonly categories: Array<{ id: DeviceKind | 'all'; label: string; icon: string }> = [
    { id: 'all', label: 'Todos', icon: 'devices' },
    { id: 'printer', label: 'Impresoras', icon: 'print' },
    { id: 'scanner', label: 'Lectores de códigos', icon: 'barcode_scanner' },
    { id: 'scale', label: 'Básculas', icon: 'scale' },
    { id: 'other', label: 'Otros', icon: 'usb' },
  ];
  readonly visibleDevices = computed(() => this.devices().filter(device =>
    this.category() === 'all' || device.kind === this.category(),
  ));
  readonly selected = computed(() => this.visibleDevices().find(device => device.id === this.selectedId()) ?? null);
  readonly detectedCount = computed(() => this.devices().filter(device => device.detected).length);

  ngOnInit(): void {
    void this.refresh();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void this.refresh(); }, 12_000);
    this.destroyRef.onDestroy(() => window.clearInterval(timer));
  }

  async refresh(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    try {
      const devices = await this.browserDevices.discover();
      this.devices.set(devices);
      if (!devices.some(device => device.id === this.selectedId())) this.selectedId.set(devices[0]?.id ?? null);
    } catch {
      this.message.set('No fue posible consultar los dispositivos autorizados en este navegador.');
    } finally {
      this.loading.set(false);
    }
  }

  async pair(): Promise<void> {
    this.message.set('');
    try {
      if (this.pairingTransport() === 'network') {
        this.browserDevices.addNetwork(this.pairingKind(), this.networkName(), this.networkHost(), this.networkPort());
      } else {
        await this.browserDevices.pair(this.pairingTransport() as Exclude<DeviceTransport, 'network'>, this.pairingKind());
      }
      await this.refresh();
      this.message.set(this.pairingTransport() === 'network'
        ? 'Dirección guardada en esta estación. La conexión de red y el protocolo del dispositivo aún no están verificados.'
        : 'Dispositivo autorizado. La detección no confirma funcionamiento ni protocolo de impresión o pesaje.');
    } catch (error) {
      if ((error as Error).name === 'NotFoundError') return;
      this.message.set(error instanceof Error ? error.message : 'No se pudo vincular el dispositivo.');
    }
  }

  changeKind(device: LocalDevice, kind: DeviceKind): void {
    this.browserDevices.update(device, { kind });
    void this.refresh();
  }

  rename(device: LocalDevice, name: string): void {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    this.browserDevices.update(device, { name: clean });
    void this.refresh();
  }

  remove(device: LocalDevice): void {
    this.browserDevices.remove(device.id);
    this.receiptPrinter.set(this.browserDevices.receiptPrinter());
    this.devices.update(devices => devices.filter(item => item.id !== device.id || item.detected));
    if (!device.detected) this.selectedId.set(null);
    this.message.set('Se quitó el registro local. El permiso del navegador se administra en sus ajustes del sitio.');
  }

  selectReceiptPrinter(device: LocalDevice, baudRate: number): void {
    if (device.kind !== 'printer' || device.transport !== 'serial' || !Number.isInteger(baudRate) || baudRate < 1200 || baudRate > 115200) return;
    this.browserDevices.setReceiptPrinter(device.id, baudRate);
    this.receiptPrinter.set(this.browserDevices.receiptPrinter());
    this.message.set('Impresora de tickets guardada para esta estación. Usa una impresora ESC/POS y configura su velocidad serie.');
  }

  clearReceiptPrinter(): void {
    this.browserDevices.setReceiptPrinter(null);
    this.receiptPrinter.set(null);
    this.message.set('Impresión automática desactivada en esta estación.');
  }

  verifyScan(value: string): void {
    const code = value.trim();
    if (!code) return;
    this.scanResult.set(code);
  }

  printTest(): void {
    const popup = window.open('', '_blank', 'popup,width=360,height=440');
    if (!popup) {
      this.message.set('El navegador bloqueó la ventana de prueba. Permite ventanas emergentes para este sitio.');
      return;
    }
    popup.document.write('<!doctype html><html lang="es"><head><title>Prueba de impresión</title><style>@page{size:80mm auto;margin:0}body{width:72mm;padding:4mm;font:12px Arial;text-align:center}hr{border:0;border-top:1px dashed #000}</style></head><body><h1>La Selecta</h1><hr><p>Prueba de impresión térmica</p><p>Verifica el papel, el corte y la legibilidad.</p><hr></body></html>');
    popup.document.close();
    popup.focus();
    window.setTimeout(() => popup.print(), 180);
    this.message.set('Se abrió el diálogo de impresión. Confirma en la impresora si la prueba salió correctamente.');
  }

  kindLabel(kind: DeviceKind): string {
    return ({ printer: 'Impresora', scanner: 'Lector de códigos', scale: 'Báscula', other: 'Otro dispositivo' })[kind];
  }

  transportLabel(transport: DeviceTransport): string {
    return ({ serial: 'Puerto serie', hid: 'HID', usb: 'USB', bluetooth: 'Bluetooth', network: 'Red' })[transport];
  }

  statusLabel(device: LocalDevice): string {
    if (device.transport === 'network') return 'Configurado, sin verificar';
    if (device.transport === 'bluetooth') return device.detected ? 'Sesión GATT activa' : 'Conexión no verificada';
    return device.detected ? 'Detectado' : 'Sin detectar';
  }
}
