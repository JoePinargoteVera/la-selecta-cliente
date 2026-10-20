import { Injectable } from '@angular/core';

export type DeviceKind = 'printer' | 'scanner' | 'scale' | 'other';
export type DeviceTransport = 'serial' | 'hid' | 'usb' | 'bluetooth' | 'network';
export interface LocalDevice {
  id: string;
  name: string;
  kind: DeviceKind;
  transport: DeviceTransport;
  detected: boolean;
  identity: string;
}

export type SerialPort = {
  getInfo(): { usbVendorId?: number; usbProductId?: number };
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
};
type HidDevice = { vendorId: number; productId: number; productName?: string };
type UsbDevice = { vendorId: number; productId: number; productName?: string; serialNumber?: string };
type BluetoothDevice = { id: string; name?: string; gatt?: { connected: boolean } };
type DeviceNavigator = Navigator & {
  serial?: { getPorts(): Promise<SerialPort[]>; requestPort(): Promise<SerialPort> };
  hid?: { getDevices(): Promise<HidDevice[]>; requestDevice(options: { filters: object[] }): Promise<HidDevice[]> };
  usb?: { getDevices(): Promise<UsbDevice[]>; requestDevice(options: { filters: object[] }): Promise<UsbDevice> };
  bluetooth?: { getDevices(): Promise<BluetoothDevice[]>; requestDevice(options: { acceptAllDevices: boolean }): Promise<BluetoothDevice> };
};
type SavedDevice = Pick<LocalDevice, 'name' | 'kind' | 'transport' | 'identity'>;

const STORAGE_KEY = 'the-precision:devices:v1';
const RECEIPT_PRINTER_KEY = 'the-precision:receipt-printer:v1';

@Injectable({
  providedIn: 'root',
})
export class BrowserDevices {
  receiptPrinter(): { id: string; baudRate: number } | null {
    try {
      const saved = JSON.parse(localStorage.getItem(RECEIPT_PRINTER_KEY) || 'null');
      return typeof saved?.id === 'string' && Number.isInteger(saved.baudRate) && saved.baudRate > 0
        ? saved : null;
    } catch { return null; }
  }

  setReceiptPrinter(id: string | null, baudRate = 9600): void {
    if (id) localStorage.setItem(RECEIPT_PRINTER_KEY, JSON.stringify({ id, baudRate }));
    else localStorage.removeItem(RECEIPT_PRINTER_KEY);
  }

  async receiptSerialPort(): Promise<{ port: SerialPort; baudRate: number } | null> {
    const choice = this.receiptPrinter();
    if (!choice || !this.capabilities().serial || this.saved()[choice.id]?.kind !== 'printer') return null;
    const ports = await (navigator as DeviceNavigator).serial!.getPorts();
    const matches = ports.filter(port => this.serialIdentity(port).id === choice.id);
    // Un identificador USB compartido por varios puertos no permite elegir con seguridad.
    return matches.length === 1 ? { port: matches[0], baudRate: choice.baudRate } : null;
  }

  capabilities(): Record<DeviceTransport, boolean> {
    const browser = navigator as DeviceNavigator;
    return {
      serial: !!browser.serial && window.isSecureContext,
      hid: !!browser.hid && window.isSecureContext,
      usb: !!browser.usb && window.isSecureContext,
      bluetooth: !!browser.bluetooth && window.isSecureContext,
      network: true,
    };
  }

  async discover(): Promise<LocalDevice[]> {
    const browser = navigator as DeviceNavigator;
    const [serial, hid, usb, bluetooth] = await Promise.allSettled([
      browser.serial?.getPorts() ?? Promise.resolve([]),
      browser.hid?.getDevices() ?? Promise.resolve([]),
      browser.usb?.getDevices() ?? Promise.resolve([]),
      browser.bluetooth?.getDevices() ?? Promise.resolve([]),
    ]);
    const visible = [
      ...(serial.status === 'fulfilled' ? serial.value.map(port => this.serialIdentity(port)) : []),
      ...(hid.status === 'fulfilled' ? hid.value.map(device => this.hidIdentity(device)) : []),
      ...(usb.status === 'fulfilled' ? usb.value.map(device => this.usbIdentity(device)) : []),
      ...(bluetooth.status === 'fulfilled' ? bluetooth.value.map(device => this.bluetoothIdentity(device)) : []),
    ];
    const saved = this.saved();
    const result = new Map<string, LocalDevice>();
    for (const device of visible) {
      const preference = saved[device.id];
      result.set(device.id, {
        ...device,
        name: preference?.name || device.name,
        kind: preference?.kind ?? 'other',
        detected: device.transport === 'bluetooth' ? ('connected' in device && device.connected === true) : true,
      });
    }
    for (const [id, device] of Object.entries(saved)) {
      if (!result.has(id)) result.set(id, { ...device, id, detected: false });
    }
    return Array.from(result.values()).sort((a, b) => Number(b.detected) - Number(a.detected) || a.name.localeCompare(b.name));
  }

  async pair(transport: Exclude<DeviceTransport, 'network'>, kind: DeviceKind): Promise<void> {
    const browser = navigator as DeviceNavigator;
    let device: Pick<LocalDevice, 'id' | 'name' | 'transport' | 'identity'>;
    if (transport === 'serial' && browser.serial) {
      device = this.serialIdentity(await browser.serial.requestPort());
    } else if (transport === 'hid' && browser.hid) {
      const selected = await browser.hid.requestDevice({ filters: [] });
      if (!selected.length) return;
      device = this.hidIdentity(selected[0]);
    } else if (transport === 'usb' && browser.usb) {
      device = this.usbIdentity(await browser.usb.requestDevice({ filters: [] }));
    } else if (transport === 'bluetooth' && browser.bluetooth) {
      device = this.bluetoothIdentity(await browser.bluetooth.requestDevice({ acceptAllDevices: true }));
    } else {
      throw new Error('Este navegador no ofrece acceso a la conexión elegida.');
    }
    this.save(device.id, { name: device.name, kind, transport, identity: device.identity });
  }

  addNetwork(kind: DeviceKind, name: string, host: string, port: number): void {
    const cleanHost = host.trim();
    if (!/^[a-z0-9.:-]{1,255}$/i.test(cleanHost) || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('Escribe una dirección de red y un puerto válidos.');
    }
    const identity = `${cleanHost}:${port}`;
    this.save(`network:${identity}`, { name: name.trim().slice(0, 80) || cleanHost, kind, transport: 'network', identity });
  }

  update(device: LocalDevice, changes: Partial<Pick<SavedDevice, 'name' | 'kind'>>): void {
    this.save(device.id, { name: changes.name ?? device.name, kind: changes.kind ?? device.kind, transport: device.transport, identity: device.identity });
  }

  remove(id: string): void {
    if (this.receiptPrinter()?.id === id) this.setReceiptPrinter(null);
    const saved = this.saved();
    delete saved[id];
    this.write(saved);
  }

  private serialIdentity(port: SerialPort) {
    const info = port.getInfo();
    const identity = `${this.hex(info.usbVendorId)}:${this.hex(info.usbProductId)}`;
    return { id: `serial:${identity}`, name: `Puerto serie ${identity}`, transport: 'serial' as const, identity };
  }

  private hidIdentity(device: HidDevice) {
    const identity = `${this.hex(device.vendorId)}:${this.hex(device.productId)}`;
    return { id: `hid:${identity}`, name: device.productName || `Dispositivo HID ${identity}`, transport: 'hid' as const, identity };
  }

  private usbIdentity(device: UsbDevice) {
    const identity = `${this.hex(device.vendorId)}:${this.hex(device.productId)}${device.serialNumber ? ':' + device.serialNumber : ''}`;
    return { id: `usb:${identity}`, name: device.productName || `Dispositivo USB ${identity}`, transport: 'usb' as const, identity };
  }

  private bluetoothIdentity(device: BluetoothDevice) {
    return { id: `bluetooth:${device.id}`, name: device.name || 'Dispositivo Bluetooth', transport: 'bluetooth' as const, identity: device.id, connected: device.gatt?.connected === true };
  }

  private hex(value?: number): string { return value?.toString(16).padStart(4, '0') ?? '----'; }

  private save(id: string, device: SavedDevice): void {
    const saved = this.saved();
    saved[id] = device;
    this.write(saved);
  }

  private saved(): Record<string, SavedDevice> {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, SavedDevice> : {};
    }
    catch { return {}; }
  }

  private write(devices: Record<string, SavedDevice>): void {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(devices)); }
    catch { /* El navegador puede bloquear el almacenamiento local. */ }
  }
}
