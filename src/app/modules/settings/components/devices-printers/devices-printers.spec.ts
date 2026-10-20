import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserDevices, LocalDevice } from '../../services/browser-devices';
import { DevicesPrinters } from './devices-printers';

describe('DevicesPrinters', () => {
  let fixture: ComponentFixture<DevicesPrinters>;
  const device: LocalDevice = {
    id: 'usb:0001:0002', name: 'Lector USB', kind: 'scanner', transport: 'usb',
    detected: true, identity: '0001:0002',
  };
  const browserDevices = {
    capabilities: () => ({ serial: true, hid: true, usb: true, bluetooth: false, network: true }),
    receiptPrinter: vi.fn(() => null),
    setReceiptPrinter: vi.fn(),
    discover: vi.fn(async () => [device]),
    update: vi.fn(), remove: vi.fn(), pair: vi.fn(), addNetwork: vi.fn(),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DevicesPrinters],
      providers: [{ provide: BrowserDevices, useValue: browserDevices }],
    }).compileComponents();
    fixture = TestBed.createComponent(DevicesPrinters);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => fixture?.destroy());

  it('shows a browser detected device without claiming printer availability', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Lector USB');
    expect(text).toContain('Detectado');
    expect(text).toContain('Estado no verificable');
  });
});
