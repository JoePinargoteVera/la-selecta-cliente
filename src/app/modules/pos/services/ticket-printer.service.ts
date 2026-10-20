import { Injectable, inject } from '@angular/core';
import JsBarcode from 'jsbarcode';
import { BrowserDevices } from '../../settings/services/browser-devices';
import { PosSaleResult } from '../models/pos.models';

@Injectable({ providedIn: 'root' })
export class TicketPrinterService {
  private readonly devices = inject(BrowserDevices);
  private pendingPrint: Promise<void> = Promise.resolve();

  printDirect(sale: PosSaleResult, width: 58 | 80, printCount = 1): Promise<boolean> {
    const operation = this.pendingPrint.then(() => this.writeDirect(sale, width, printCount));
    this.pendingPrint = operation.then(() => undefined, () => undefined);
    return operation;
  }

  private async writeDirect(sale: PosSaleResult, width: 58 | 80, printCount: number): Promise<boolean> {
    const connection = await this.devices.receiptSerialPort();
    if (!connection) return false;
    const { port, baudRate } = connection;
    await port.open({ baudRate });
    try {
      if (!port.writable) throw new Error('La impresora no tiene un canal de escritura disponible.');
      const writer = port.writable.getWriter();
      try { await writer.write(this.escPosTicket(sale, width, printCount)); }
      finally { writer.releaseLock(); }
    } finally {
      await port.close();
    }
    return true;
  }

  private escPosTicket(sale: PosSaleResult, width: 58 | 80, printCount: number): Uint8Array {
    const invoice = sale.document;
    const columns = width === 58 ? 32 : 42;
    const clean = (value: unknown): string => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '?');
    const money = (value: unknown): string => `$${Number(value ?? 0).toFixed(2)}`;
    const row = (label: string, value: string): string => `${clean(label).slice(0, columns - value.length - 1).padEnd(columns - value.length)}${value}`;
    const lines = [
      clean(invoice.company?.trade_name || invoice.company?.name || ''),
      `RUC: ${clean(invoice.company?.ruc || '')}`,
      invoice.company?.address ? clean(invoice.company.address) : '',
      '-'.repeat(columns),
      `FACTURA ${clean(invoice.number)}`,
      new Intl.DateTimeFormat('es-EC', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(invoice.issued_at ?? Date.now())),
      `CLIENTE: ${clean(invoice.partner?.name || 'CONSUMIDOR FINAL')}`,
      `RUC/CI: ${clean(invoice.partner?.identification || '9999999999999')}`,
      '-'.repeat(columns),
      ...invoice.items.flatMap(item => [clean(item.description).slice(0, columns), row(`${this.quantity(item.quantity)} x ${money(item.source_unit_price ?? item.unit_price)}`, money(item.total ?? item.subtotal))]),
      '-'.repeat(columns),
      row('SUBTOTAL', money(invoice.subtotal)),
      row('DESCUENTO', money(invoice.discount_total)),
      row('IVA', money(invoice.tax_total)),
      row('TOTAL', money(invoice.total)),
      '-'.repeat(columns),
      ...sale.payments.map(payment => row(payment.payment_method?.name || 'Pago', money(payment.amount))),
      ...(invoice.access_key ? ['CLAVE DE ACCESO:', clean(invoice.access_key)] : []),
      printCount > 1 ? `REIMPRESION #${printCount}` : '',
      'Gracias por su compra', '', '', '',
    ].filter(Boolean);
    // ESC/POS inicializa la impresora y corta el papel al finalizar.
    const body = new TextEncoder().encode(lines.join('\n') + '\n');
    return new Uint8Array([0x1b, 0x40, ...body, 0x1d, 0x56, 0x00]);
  }

  print(sale: PosSaleResult, width: 58 | 80, printCount = 1): boolean {
    const popup = window.open('', '_blank', 'popup,width=460,height=720');
    if (!popup) return false;

    popup.document.open();
    popup.document.write(this.template(sale, width, printCount));
    popup.document.close();
    popup.focus();
    popup.addEventListener('afterprint', () => popup.close(), { once: true });
    window.setTimeout(() => popup.print(), 180);
    return true;
  }

  private template(sale: PosSaleResult, width: 58 | 80, printCount: number): string {
    const invoice = sale.document;
    const company = invoice.company;
    const customer = invoice.partner;
    const accessKey = invoice.access_key ?? '';
    const taxes = new Map<number, number>();
    invoice.items.forEach((item) => taxes.set(Number(item.tax_rate ?? 0), (taxes.get(Number(item.tax_rate ?? 0)) ?? 0) + Number(item.tax_amount ?? 0)));
    const barcode = accessKey ? this.barcode(accessKey, width) : '';
    const lines = invoice.items.map((item) => `<tr><td class="qty">${this.quantity(item.quantity)}</td><td>${this.escape(item.description)}</td><td class="money">${this.money(item.source_unit_price ?? item.unit_price)}</td><td class="money">${this.money(item.total ?? item.subtotal ?? 0)}</td></tr>`).join('');
    const taxRows = [...taxes.entries()].filter(([, amount]) => amount !== 0).map(([rate, amount]) => `<div><span>IVA (${this.quantity(rate)}%):</span><strong>${this.money(amount)}</strong></div>`).join('');
    const payments = sale.payments.map((payment) => `<li><span>${this.escape(payment.is_advance ? 'Saldo a favor generado' : (payment.payment_method?.name ?? 'Pago'))}</span><strong>$${this.money(Number(payment.amount))}</strong></li>`).join('');
    const appliedCredits = sale.applied_credits
      .map((credit) => `<li><span>Saldo a favor aplicado</span><strong>$${this.money(Number(credit.amount))}</strong></li>`)
      .join('');
    const timestamp = new Intl.DateTimeFormat('es-EC', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(invoice.issued_at ?? Date.now()));

    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Ticket ${this.escape(invoice.number)}</title><style>
      @page{size:${width}mm auto;margin:0}*{box-sizing:border-box}body{width:${width}mm;margin:0;padding:${width === 58 ? 2.4 : 4}mm;background:#fff;color:#000;font: ${width === 58 ? 8 : 9.5}pt/1.3 Arial,sans-serif}.center{text-align:center}.business{font-size:1.15em}.meta{display:grid;gap:.6mm}.separator{margin:2.5mm 0;border:0;border-top:1px dashed #000}.title{margin:0;font-size:1.15em;letter-spacing:.08em}.key{overflow-wrap:anywhere;font-size:.88em}.barcode{display:flex;justify-content:center;margin:1mm 0}.barcode svg{max-width:100%;height:auto}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{padding:1mm .5mm;vertical-align:top;text-align:left;overflow-wrap:anywhere}th{border-bottom:1px solid #000;font-size:.86em}.qty{width:11%}.money{width:18%;text-align:right;font-variant-numeric:tabular-nums}.totals{display:grid;gap:.6mm;margin-left:auto;width:70%}.totals div,.payments li{display:flex;justify-content:space-between;gap:2mm}.totals strong,.payments strong{font-variant-numeric:tabular-nums}.total{font-size:1.15em}.payments{margin:1mm 0 0;padding:0;list-style:none}.thanks{margin:2mm 0 0}.reprint{margin-top:2mm;font-weight:700;text-align:center}@media print{body{print-color-adjust:exact}}
    </style></head><body>
      <header class="center meta"><strong class="business">${this.escape(company?.trade_name || company?.name || '')}</strong><span>RUC: ${this.escape(company?.ruc || '—')}</span>${company?.address ? `<span>Dir: ${this.escape(company.address)}</span>` : ''}${company?.phone ? `<span>Tel: ${this.escape(company.phone)}</span>` : ''}${company?.email ? `<span>Email: ${this.escape(company.email)}</span>` : ''}</header>
      <hr class="separator"><section class="center meta"><h1 class="title">FACTURA ELECTRÓNICA</h1><strong>Nro: ${this.escape(invoice.number)}</strong><span>Fecha/Hora: ${this.escape(timestamp)}</span><span>Clave de acceso / autorización:</span><span class="key">${this.escape(accessKey || invoice.authorization_number || 'Pendiente')}</span>${barcode}</section>
      <hr class="separator"><section class="meta"><strong>CLIENTE: ${this.escape(customer?.name || 'CONSUMIDOR FINAL')}</strong><span>RUC/CI: ${this.escape(customer?.identification || '9999999999999')}</span>${customer?.address ? `<span>Dirección: ${this.escape(customer.address)}</span>` : ''}${customer?.phone ? `<span>Teléfono: ${this.escape(customer.phone)}</span>` : ''}</section>
      <hr class="separator"><table><thead><tr><th class="qty">CANT</th><th>DESCRIPCIÓN</th><th class="money">P.UNIT</th><th class="money">TOTAL</th></tr></thead><tbody>${lines}</tbody></table>
      <hr class="separator"><section class="totals"><div><span>SUBTOTAL:</span><strong>${this.money(invoice.subtotal)}</strong></div><div><span>DESCUENTO:</span><strong>${this.money(invoice.discount_total ?? 0)}</strong></div>${taxRows}<div class="total"><span>TOTAL:</span><strong>${this.money(invoice.total)}</strong></div></section>
      <hr class="separator"><section><strong>FORMA DE PAGO:</strong><ul class="payments">${payments}${appliedCredits}${payments || appliedCredits ? '' : '<li><span>Crédito</span><strong>$0.00</strong></li>'}</ul></section>
      <hr class="separator"><footer class="center"><strong>¡Gracias por su compra!</strong><p class="thanks">Este documento es la representación impresa de un comprobante de venta electrónico POS.</p>${printCount > 1 ? `<p class="reprint">REIMPRESIÓN #${printCount}</p>` : ''}</footer>
    </body></html>`;
  }

  private barcode(value: string, width: 58 | 80): string {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    JsBarcode(svg, value, { format: 'CODE128', displayValue: false, margin: 0, height: width === 58 ? 34 : 42, width: width === 58 ? 1 : 1.35 });
    return `<div class="barcode">${new XMLSerializer().serializeToString(svg)}</div>`;
  }

  private escape(value: unknown): string { const element = document.createElement('div'); element.textContent = String(value ?? ''); return element.innerHTML; }
  private money(value: unknown): string { return Number(value ?? 0).toFixed(2); }
  private quantity(value: unknown): string { return Number(value ?? 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 6 }); }
}
