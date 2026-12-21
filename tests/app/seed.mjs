/* Writes the synthetic seed a test needs. Run it BEFORE starting the mock: mock.py loads its rows
 * once at startup. Usage: node tests/app/seed.mjs drawer|visit [rows-file] */
import fs from 'fs';
const mode = process.argv[2] || 'drawer';
const file = process.argv[3] || process.env.MOCK_ROWS || '/tmp/mock-rows.json';
const WS = process.env.QA_WORKSPACE || 'vtr-qa-par';
const now = new Date();
const YMD = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
const openedAt = new Date(Date.now() - 3600e3);
export const shift1 = { isOpen: true, date: YMD, openedAt: openedAt.toISOString(), openedAtMs: +openedAt, openingCash: 500, history: [] };
export function seedRows(m) {
  const seed = {
    sales: [], clients: [{ id: 'c1', name: 'أحمد', phone: '0100', balanceDue: 0, visits: [] }],
    inventory: [{ id: 'i1', name: 'شامبو', department: 'البيت شوب', sellPrice: 100, buyPrice: 60, quantity: 10 }],
    expenses: [], payables: [], grooming: [], movements: [], wasteLogs: [], staffList: [],
    instapayPurchases: [], auditLogs: [], staffRoster: [], attendance: [], stockCounts: [], petSpecies: [],
    backups: [], homeVisits: [], shift: shift1, clinicProfile: { name: 'عيادة الاختبار' },
  };
  if (m === 'drawer') {
    /* a sale rung in an older shift: it must stay out of today's drawer */
    const oldMs = +openedAt - 86400e3;
    const yst = new Date(Date.now() - 86400e3);
    const ymd2 = yst.getFullYear() + '-' + ('0' + (yst.getMonth() + 1)).slice(-2) + '-' + ('0' + yst.getDate()).slice(-2);
    seed.sales.push({ id: 'sale-old', invoiceNum: 'VET-OLD-0001', shiftId: String(oldMs), visitId: '', date: ymd2, time: '١٠:٠٠ ص', clientId: '', clientName: 'عميل أمس', cashierName: 'د. محمد', cashierId: 'owner', items: [{ id: 'it-old', productId: 'i1', sellMode: 'unit', name: 'شامبو', department: 'البيت شوب', qty: 3, unitLabel: 'قطعة', deductKgOrUnits: 3, unitCost: 60, price: 100 }], total: 300, paid: 300, remaining: 0, paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 300 }], status: 'مكتمل' });
    seed.inventory[0].quantity = 7;
  }
  if (m === 'visit') seed.homeVisits = [{ id: 'hv-1', date: YMD, clientId: 'c1', clientName: 'أحمد', petName: '', address: '', doctor: '', kind: 'كشف منزلي', fee: 250, method: 'كاش', note: '', saleIds: [], status: 'paid', paidAt: now.toISOString(), by: 'owner' }];
  const rows = {};
  for (const b of ['main', 'shared']) rows[WS + '|' + b] = { payload: JSON.parse(JSON.stringify(seed)), updated_at: now.toISOString(), version: 4 };
  return rows;
}
if (import.meta.url === 'file://' + process.argv[1]) {
  fs.writeFileSync(file, JSON.stringify(seedRows(mode)));
  fs.writeFileSync(file.replace(/mock-rows/, 'mock-bk'), '{}');
  console.log('seeded ' + mode + ' -> ' + file);
}
