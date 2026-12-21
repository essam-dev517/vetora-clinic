/* Seeds the synthetic workspace the offline tests expect: 3 sales, 2 clients, 2 items, on both
 * the owner row (main) and the shared row. Synthetic data only. */
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const WS = process.env.QA_WORKSPACE || 'vtr-qa-par';

const sales = [1, 2, 3].map((n) => ({ id: 's' + n, date: '2026-12-18', total: 100 * n, items: [] }));
const clients = [{ id: 'c1', name: 'أ', phone: '0100' }, { id: 'c2', name: 'ب', phone: '0101' }];
const inventory = [{ id: 'i1', name: 'شامبو', price: 100, buyPrice: 60, quantity: 10 }, { id: 'i2', name: 'سيروم', price: 200, buyPrice: 140, quantity: 5 }];

const main = { sales, clients, inventory, expenses: [], payables: [], grooming: [], auditLogs: [], wasteLogs: [], staffList: [], instapayPurchases: [], movements: [], backups: [], staffRoster: [], attendance: [], stockCounts: [], petSpecies: [], shift: null, clinicProfile: null };
const shared = { sales, clients, inventory };

for (const [branch, payload] of [['main', main], ['shared', shared]]) {
  const res = await fetch(`${MOCK}/rest/v1/vetora_state`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ workspace_id: WS, branch_id: branch, payload, updated_at: new Date().toISOString(), version: 10 }),
  });
  console.log(branch, res.status);
}
