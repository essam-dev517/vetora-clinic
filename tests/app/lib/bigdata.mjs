/* بيانات كبيرة ومتنوعة للاختبار الشامل (E2E) — على الموك/الورشة بس، مش على أي بيانات حقيقية.
 *
 * كل الأرقام حتمية (PRNG ببذرة ثابتة) عشان أي حد يعيد التشغيل يطلع نفس الـ١٠٠٠ فاتورة بنفس الأرقام،
 * فأي فشل يتكرر ويتشخّص.
 *
 * الاستخدام:
 *   import { buildBig, seedLocalStorage } from './lib/bigdata.mjs';
 *   const data = buildBig();               // الكائن الكامل
 *   seedLocalStorage(page, data)           // يحقنه في localStorage قبل تحميل الصفحة
 */
import { todayLocal } from './today.mjs';

/* ── PRNG حتمي (mulberry32) ── */
export function rng(seed = 20261231) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const money = (r, a, b) => int(r, a / 5, b / 5) * 5;

/* ── الشكل الرسمي (من التطبيق نفسه) ──
 * د. = مفاتيح أكيدة من أكواد التطبيق وسيدز السويتات
 * TODO = محتاج تأكيد من كود الشاشة قبل الاعتماد عليه في فحص
 */

export const NAMES = ['أحمد علي', 'محمود عبد الله', 'سارة حسن', 'منى فتحي', 'كريم سمير', 'هدى رأفت', 'يوسف نبيل', 'دعاء ماهر', 'طارق عز', 'نهى صلاح', 'عمرو زكي', 'إيمان رجب', 'حسام الدين', 'شيماء فؤاد', 'مصطفى عادل', 'ريهام سامي'];
export const PETS = ['بسبس', 'كوكو', 'لوسي', 'سيمبا', 'مشمش', 'توتي', 'ركس', 'نيمي', 'فلة', 'بوني', 'زيكو', 'كيكي'];
export const SPECIES = ['كلب', 'قط', 'أرنب', 'طائر', 'سلحفاة'];
export const SERVICES = ['كشف بيطري', 'تحصين', 'عملية جراحية', 'تنظيف أسنان', 'أشعة', 'تحليل دم'];
export const PRODUCTS = ['شامبو كلاب', 'أكل قطط جاف', 'فيتامين كالسيوم', 'قلادة براغيث', 'مضاد حيوي', 'شاش طبي', 'سرنجة', 'محلول ملحي', 'طعام كلاب', 'مكمل غذائي'];
/* أقسام المخزن الحقيقية زي ما هي في index.html (قايمة Nl حول سطر 22154) — عشان الأصناف تظهر في الشاشة */
export const DEPTS = ['دراي فود', 'سوفت فود وباوتشات', 'رمل قطط', 'بيوت وليتر بوكس وشيالات', 'مكافآت وفيتامينات', 'إكسسوارات ولعب', 'أدوية وتطعيمات', 'مستهلكات طبية'];

export function buildBig(opts = {}) {
  const N_CLIENTS = opts.clients ?? 200;
  const N_VISITS = opts.visits ?? 500;
  const N_INVOICES = opts.invoices ?? 1000;
  const N_SHIFTS = opts.shifts ?? 30;
  const r = rng(opts.seed ?? 20261231);
  const today = todayLocal();
  const ymd = (d) => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  const dayBack = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d };
  const timeStr = (h) => (h < 12 ? h + ':' + pick(r, ['05', '15', '30', '45']) + ' ص' : (h - 12 || 12) + ':' + pick(r, ['05', '15', '30', '45']) + ' م');

  /* ── الورديات: ٣٠ وردية، ٢٧ مقفولة + ٣ آخرهم مفتوحة (واحدة النهارده) ── */
  const shifts = [];
  for (let i = 0; i < N_SHIFTS; i++) {
    const back = N_SHIFTS - 1 - i;
    const d = dayBack(back);
    const openedAt = new Date(d); openedAt.setHours(9, 0, 0, 0);
    const closedAt = new Date(d); closedAt.setHours(22, 0, 0, 0);
    const isOpen = back <= 2;
    shifts.push({
      id: 'sh-' + (i + 1),
      date: ymd(d),
      openedAt: openedAt.toISOString(), openedAtMs: +openedAt,
      openingCash: 500,
      closedAt: isOpen ? null : closedAt.toISOString(), closedAtMs: isOpen ? null : +closedAt,
      closingCash: isOpen ? null : money(r, 2000, 9000),
      isOpen,
      history: [],
      by: 'owner',
    });
  }
  const openShift = shifts.find((s) => s.date === today && s.isOpen) || shifts[shifts.length - 1];

  /* ── المخزون: ٦٠ صنف، ١٢ منهم قرب يخلص، ٣ خلصوا ── */
  const inventory = [];
  for (let i = 0; i < 60; i++) {
    const dept = DEPTS[i % DEPTS.length];
    const low = i % 5 === 0;
    const gone = i % 20 === 0;
    inventory.push({
      id: 'i-' + (i + 1),
      name: PRODUCTS[i % PRODUCTS.length] + ' ' + (Math.floor(i / PRODUCTS.length) + 1),
      department: dept,
      /* شاشة المخزن بتجمّع وتفلتر بالقسم من category (index.html سطر 34804 و35031) */
      category: dept,
      subCategory: dept,
      sellPrice: money(r, 40, 900),
      buyPrice: money(r, 20, 500),
      quantity: gone ? 0 : (low ? int(r, 1, 3) : int(r, 8, 120)),
      unit: 'قطعة',
      barcode: '6221' + String(100000 + i),
      expiry: ymd(dayBack(-int(r, 30, 900))),
    });
  }

  /* ── العملاء: ٢٠٠ عميل، كل واحد ١-٣ حيوانات ── */
  const clients = [];
  for (let i = 0; i < N_CLIENTS; i++) {
    const nPets = int(r, 1, 3);
    const pets = [];
    for (let k = 0; k < nPets; k++) {
      pets.push({
        id: 'p-' + (i + 1) + '-' + (k + 1),
        name: PETS[(i + k) % PETS.length] + (k ? ' ' + (k + 1) : ''),
        type: SPECIES[(i + k) % SPECIES.length],
        place: k === 0 ? 'clinic' : pick(r, ['clinic', 'home']),
        gender: pick(r, ['ذكر', 'أنثى']),
        birth: ymd(dayBack(int(r, 300, 3000))),
      });
    }
    clients.push({
      id: 'c-' + (i + 1),
      name: NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + (Math.floor(i / NAMES.length) + 1) : ''),
      phone: '010' + String(10000000 + i).slice(-8),
      balanceDue: i % 7 === 0 ? money(r, 50, 1200) : 0,
      pets,
      visits: [],
      createdAt: dayBack(int(r, 10, 900)).toISOString(),
    });
  }

  /* ── الزيارات: ٥٠٠ زيارة (٤٠٠ عيادة + ١٠٠ منزلية) ── */
  const homeVisits = [];
  const visits = [];
  for (let i = 0; i < N_VISITS; i++) {
    const c = clients[i % clients.length];
    const pet = c.pets[i % c.pets.length];
    const isHome = i % 5 === 4;
    const d = dayBack(int(r, 0, 29));
    const cost = money(r, 100, 1500);
    const paid = i % 9 === 0 ? Math.round(cost / 2) : cost;
    /* شكل الزيارة الحقيقي في التطبيق: serviceCost / paidAmount / remainingAmount (index.html ~30775) */
    const v = {
      id: 'v-' + (i + 1),
      date: ymd(d),
      time: timeStr(int(r, 9, 21)),
      petName: pet.name,
      petId: pet.id,
      visitType: pick(r, SERVICES),
      diagnosis: pick(r, ['التهاب بسيط', 'نزلة معوية', 'حصوة', 'جرب', 'كسر بسيط', 'تطعيم دوري']),
      treatment: pick(r, ['مضاد حيوي ٥ أيام', 'محلول ملحي', 'مرهم موضعي', 'متابعة بعد أسبوع', '']),
      nextVaccineDate: '',
      serviceCost: cost,
      paidAmount: paid,
      remainingAmount: cost - paid,
      paymentMethod: paid >= cost ? pick(r, ['كاش', 'فيزا', 'إنستاباي']) : 'آجل',
      temp: '', weight: '', ageText: '', notes: '',
      images: [],
    };
    visits.push(v);
    if (!isHome) c.visits.push(v);
    else {
      c.visits.push(Object.assign({}, v, { place: 'home' }));
      homeVisits.push({
        id: 'hv-' + (i + 1),
        date: ymd(d), clientId: c.id, clientName: c.name, petName: pet.name,
        address: pick(r, ['٦ أكتوبر - الحصري', 'الشيخ زايد - الحى الأول', 'كرداسة - الشارع الرئيسي']),
        doctor: v.doctor, kind: 'كشف منزلي', fee: cost, method: pick(r, ['كاش', 'فيزا']),
        note: '', saleIds: [], status: paid >= cost ? 'paid' : 'due',
        paidAt: paid >= cost ? d.toISOString() : null, by: 'owner',
      });
    }
  }

  /* ── الفواتير: ١٠٠٠ فاتورة موزعة على الورديات، فيها مرتجعات وجزئي وآجل ── */
  const sales = [];
  const methods = ['كاش', 'فيزا', 'إنستاباي'];
  let invNo = 1000;
  for (let i = 0; i < N_INVOICES; i++) {
    const sh = shifts[i % shifts.length];
    const c = clients[int(r, 0, clients.length - 1)];
    const nItems = int(r, 1, 4);
    const items = [];
    let total = 0;
    for (let k = 0; k < nItems; k++) {
      const prod = inventory[int(r, 0, inventory.length - 1)];
      const qty = int(r, 1, 3);
      const price = prod.sellPrice;
      total += price * qty;
      items.push({
        id: 'it-' + (i + 1) + '-' + (k + 1), productId: prod.id, sellMode: 'unit',
        name: prod.name, department: prod.department, qty, unitLabel: 'قطعة',
        deductKgOrUnits: qty, unitCost: prod.buyPrice, price,
      });
    }
    if (i % 3 === 0) { /* خدمة كشف مع الفاتورة */
      const svc = money(r, 100, 600);
      total += svc;
      items.push({ id: 'it-' + (i + 1) + '-s', productId: '', sellMode: 'service', name: pick(r, SERVICES), department: 'خدمات', qty: 1, unitLabel: 'خدمة', deductKgOrUnits: 0, unitCost: 0, price: svc });
    }
    const mode = i % 11 === 0 ? 'آجل' : (i % 7 === 0 ? 'جزئي' : pick(r, methods));
    const paid = mode === 'آجل' ? 0 : (mode === 'جزئي' ? Math.round(total / 2) : total);
    const payments = [];
    if (paid > 0) payments.push({ method: mode === 'جزئي' ? pick(r, methods) : mode, amount: paid });
    sales.push({
      id: 'sale-' + (i + 1),
      invoiceNum: 'VET-' + (++invNo),
      shiftId: sh.id, visitId: '',
      date: sh.date, time: timeStr(int(r, 9, 21)),
      clientId: c.id, clientName: c.name,
      cashierName: pick(r, ['د. محمد', 'د. سارة', 'عصام']), cashierId: 'owner',
      items, total, paid, remaining: total - paid,
      paymentMethod: mode, payments,
      status: i % 13 === 0 ? 'مرتجع' : 'مكتمل',
      refunded: i % 13 === 0 ? total : 0,
    });
  }

  /* ── مصروفات ومستحقات وحركات ومخزون تالف ── */
  const expenses = [];
  for (let i = 0; i < 45; i++) {
    const d = dayBack(int(r, 0, 60));
    expenses.push({
      id: 'exp-' + (i + 1), date: ymd(d),
      title: pick(r, ['كهرباء', 'إيجار', 'مرتبات', 'مستلزمات', 'صيانة', 'نقل', 'إنترنت']),
      amount: money(r, 100, 6000),
      category: pick(r, ['نظافة وتعقيم', 'كهرباء ومياه', 'مرتبات', 'إيجار', 'صيانة', 'نقل']),
      source: pick(r, ['درج الكاش', 'فيزا', 'إنستاباي', 'خارج الدرج']),
      notes: '', by: 'عصام', byId: 'owner',
    });
  }
  const payables = [];
  for (let i = 0; i < 18; i++) {
    const d = dayBack(int(r, 0, 90));
    const amount = money(r, 500, 8000);
    const paid = i % 4 === 0 ? amount : (i % 4 === 1 ? Math.round(amount / 2) : 0);
    payables.push({
      id: 'pay-' + (i + 1), date: ymd(d),
      supplierName: pick(r, ['شركة الأدوية', 'مورد الأكل', 'المستلزمات الطبية', 'شركة التطعيمات']),
      itemName: pick(r, ['دفعة أدوية', 'شحنة أكل', 'مستلزمات جراحية', 'تطعيمات']),
      totalAmount: amount, paidAmount: paid,
      payments: paid > 0 ? [{ method: 'درج الكاش', amount: paid, date: ymd(d) }] : [],
      notes: '',
    });
  }
  const grooming = [];
  for (let i = 0; i < 60; i++) {
    const c = clients[int(r, 0, clients.length - 1)];
    const d = dayBack(int(r, 0, 20));
    const st = pick(r, ['waiting', 'running', 'done']);
    grooming.push({
      id: 'gr-' + (i + 1), date: ymd(d), time: timeStr(int(r, 9, 21)),
      clientId: c.id, clientName: c.name, petName: c.pets[0].name,
      staffId: '', staffName: pick(r, ['عصام', 'هند', 'مصطفى']),
      packageName: pick(r, ['حمام وتجفيف وتقليم أظافر', 'قص شعر كامل', 'تنظيف أسنان', 'قص أظافر']),
      size: pick(r, ['صغير', 'متوسط', 'كبير']),
      price: money(r, 100, 500),
      billed: st === 'done', status: st, statusAt: d.toISOString(), statusBy: 'عصام',
      by: 'عصام', byId: 'owner', notes: '',
    });
  }
  const movements = [];
  for (let i = 0; i < 80; i++) {
    const prod = inventory[int(r, 0, inventory.length - 1)];
    const d = dayBack(int(r, 0, 40));
    movements.push({
      id: 'mv-' + (i + 1), date: ymd(d), productId: prod.id, name: prod.name,
      kind: pick(r, ['شراء', 'صرف', 'تسوية']), qty: int(r, 1, 20),
      unitCost: prod.buyPrice, by: 'owner',
    });
  }
  const wasteLogs = [];
  for (let i = 0; i < 12; i++) {
    const prod = inventory[int(r, 0, inventory.length - 1)];
    wasteLogs.push({
      id: 'w-' + (i + 1), date: ymd(dayBack(int(r, 0, 40))), productId: prod.id,
      name: prod.name, qty: int(r, 1, 5), reason: pick(r, ['منتهي الصلاحية', 'تالف', 'مكسور']), by: 'owner',
    });
  }

  /* ── الموظفين والحضور ── */
  const staffList = [
    { id: 'st-1', name: 'عصام', code: '1234', active: true, access: 'owner' },
    { id: 'st-2', name: 'د. محمد', code: '2345', active: true, access: 'employee' },
    { id: 'st-3', name: 'د. سارة', code: '3456', active: true, access: 'employee' },
    { id: 'st-4', name: 'هند', code: '4567', active: true, access: 'employee' },
    { id: 'st-5', name: 'مصطفى', code: '5678', active: true, access: 'employee' },
    { id: 'st-6', name: 'نور', code: '6789', active: false, access: 'employee' },
  ];
  const attendance = [];
  for (let i = 0; i < 90; i++) {
    const s = staffList[int(r, 0, 3)];
    attendance.push({
      id: 'at-' + (i + 1), staffId: s.id, name: s.name,
      date: ymd(dayBack(int(r, 0, 29))), in: timeStr(int(r, 9, 11)), out: timeStr(int(r, 17, 22)),
    });
  }

  const auditLogs = [];
  for (let i = 0; i < 120; i++) {
    auditLogs.push({
      id: 'au-' + (i + 1), at: dayBack(int(r, 0, 29)).toISOString(),
      action: pick(r, ['بيع', 'تقفيل وردية', 'تعديل عميل', 'مرتجع', 'شراء مخزون', 'تحصيل']),
      by: pick(r, ['عصام', 'د. محمد', 'د. سارة']), detail: '',
    });
  }

  const stockCounts = [];
  for (let i = 0; i < 20; i++) {
    const prod = inventory[i];
    stockCounts.push({
      id: 'sc-' + (i + 1), date: ymd(dayBack(int(r, 0, 20))), productId: prod.id,
      name: prod.name, systemQty: prod.quantity, countedQty: Math.max(0, prod.quantity - int(r, 0, 3)), by: 'عصام',
    });
  }

  return {
    sales, clients, inventory, expenses, payables, grooming, movements, wasteLogs,
    staffList, attendance, stockCounts, homeVisits,
    auditLogs,
    staffRoster: staffList.map((s) => ({ id: s.id, name: s.name, role: s.access, shifts: ['9-22'] })),
    shift: openShift, shiftsHistory: shifts.filter((s) => !s.isOpen),
    clinicProfile: { name: 'عيادة الاختبار الكبيرة', branchName: 'عيادة الاختبار الكبيرة', ownerName: 'عصام', phonesCleared: true },
    /* سجلات مش نصوص: التطبيق بيحفظ {id, species} وبيعتمد على id */
    petSpecies: SPECIES.map((sp, i) => ({ id: 'sp-' + (i + 1), species: sp, at: dayBack(30).toISOString(), by: 'عصام' })),
    instapayPurchases: [],
    backups: [],
  };
}

/* ── الحقن في الـlocalStorage قبل تحميل الصفحة ── */
export const KEYS = {
  CLIENTS: 'vetora_clients_v5', INVENTORY: 'vetora_inventory_v5', PAYABLES: 'vetora_payables_v5',
  SALES: 'vetora_sales_v5', EXPENSES: 'vetora_expenses_v5', GROOMING: 'vetora_grooming_v5',
  SHIFT: 'vetora_shift_v5', AUDIT: 'vetora_audit_log_v5', WASTE: 'vetora_waste_log_v5',
  STAFF: 'vetora_staff_v5', ATTENDANCE: 'vetora_attendance_v1', ROSTER: 'vetora_staff_roster_v1',
  SIGNED: 'vetora_staff_signed_v1', CLINIC_PROFILE: 'vetora_clinic_profile_v5',
  HOMEVISITS: 'vetora_home_visits_v1', MOVEMENTS: 'vetora_movements_v1', STOCK: 'vetora_stock_counts_v1',
};

/* opts.once: المزرعة بتشتغل مرة واحدة في التاب. من غير كده بترجع تشتغل في كل تحميل،
   وده بيمسح أي حالة التطبيق بناها بعد أول تحميل (مثلاً سجلات الأنواع اللي reconcile بيضيفها
   لكل حيوان) — فالاختبار يقرا رقم المزرعة بدل رقم التطبيق. */
export function seedLocalStorage(page, data, opts) {
  const once = !!(opts && opts.once);
  const onceKey = (opts && opts.onceKey) || 'qa_big_seeded';
  return page.evaluateOnNewDocument((d, K, once, onceKey) => {
    /* نفس شكل الحارس الموجود في الهارنس (subscriptions.mjs / support.mjs): علامة في sessionStorage */
    try { if (once && sessionStorage.getItem(onceKey) === '1') return; } catch (e) {}
    /* كل مرة المزارع بيشتغل بيسجّل نفسه: أي جيل صفحة، وكام صف أنواع بيكتب.
       (بيشتغل قبل أي سكربت تطبيق في كل تحميل، فالكتابة دي مش بتظهر في هوك الكتابة
       اللي بيتسجل بعديه — عشان كده بنسجّلها من جوه المزارع نفسه.) */
    try {
      const a = JSON.parse(sessionStorage.getItem('__seedLog') || '[]');
      a.push({ gen: Math.round((window.performance && performance.timeOrigin) || Date.now()), at: Date.now(),
               species: Array.isArray(d && d.petSpecies) ? d.petSpecies.length : -1,
               clients: Array.isArray(d && d.clients) ? d.clients.length : -1,
               sales: Array.isArray(d && d.sales) ? d.sales.length : -1 });
      sessionStorage.setItem('__seedLog', JSON.stringify(a.slice(-60)));
    } catch (e) {}
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-big'));
    localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
    localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
    localStorage.setItem('vetora_admin_pin_v6', '482193');
    localStorage.setItem('vetora_pin_skip_v1', '1');
    localStorage.setItem('vetora_role_v1', 'owner');
    localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st-1', name: 'عصام', at: new Date().toISOString() }));
    set(K.CLIENTS, d.clients); set(K.INVENTORY, d.inventory); set(K.PAYABLES, d.payables);
    set(K.SALES, d.sales); set(K.EXPENSES, d.expenses); set(K.GROOMING, d.grooming);
    set(K.SHIFT, d.shift); set(K.AUDIT, d.auditLogs); set(K.WASTE, d.wasteLogs);
    set(K.STAFF, d.staffList); set(K.ATTENDANCE, d.attendance); set(K.ROSTER, d.staffRoster);
    set(K.CLINIC_PROFILE, d.clinicProfile); set(K.HOMEVISITS, d.homeVisits);
    set(K.MOVEMENTS, d.movements); set(K.STOCK, d.stockCounts);
    set('vetora_pet_species_v1', d.petSpecies);
    try { if (once) sessionStorage.setItem(onceKey, '1') } catch (e) {}
  }, data, KEYS, once, onceKey);
}
