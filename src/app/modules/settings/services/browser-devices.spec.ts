import { BrowserDevices } from './browser-devices';

describe('BrowserDevices', () => {
  const service = new BrowserDevices();

  afterEach(() => localStorage.removeItem('the-precision:devices:v1'));

  it('stores a network device as configured without claiming it is connected', async () => {
    service.addNetwork('printer', 'Caja norte', '192.168.1.50', 9100);
    const devices = await service.discover();
    expect(devices).toContainEqual(expect.objectContaining({
      name: 'Caja norte', kind: 'printer', transport: 'network', detected: false,
    }));
  });

  it('rejects invalid network addresses and ports', () => {
    expect(() => service.addNetwork('scale', 'Báscula', 'http://example.com', 9100)).toThrow();
    expect(() => service.addNetwork('scale', 'Báscula', '192.168.1.50', 0)).toThrow();
  });
});
