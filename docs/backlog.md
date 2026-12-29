# Backlog — open items, not fixed yet

Items found during work that are deliberately left open. Each one names what is wrong, how it
shows up, and the decision it waits on. Nothing here is a promise to fix it silently.

## Refunds with no open shift

**Found:** Dec 22, while adding `returnShiftId` / `returnOfShiftId` to the return path.

A return made while no shift is open records `returnShiftId = 0`, because there is no open shift
to name. `__inWin` then falls back to the date comparison, so the refunded cash may never be
deducted from any drawer: the shift it belonged to is already closed (its closing record is frozen)
and the next shift is not open yet.

`canBase` already blocks a refund when there is no shift open today, but it lets the owner through
(`role() === O → true`), so the hole is owner-only today.

**Decision needed (product, not technical):** should a refund require an open shift for everyone,
with no owner exception? That is the simplest close: one rule, no branch.

**Do not fix without that decision.** The behaviour is documented here so it is not lost.

## deletion-intent harness loses its frame

**Found:** Dec 22, during the first-run regression run (v103).

`tests/offline/deletion-intent.mjs` reloads the page itself, and on the next `page.evaluate` the
frame is already detached: `Error: Attempted to use detached Frame ...` at the evaluate after the
reload. It failed that way in both `MODE=loss` and `MODE=delete`, so the deletion assertions never
ran. The shipped `offline.js` was not touched in that round (md5 unchanged), so this is a harness
flake, not a product result — but the deletion path is currently unwatched by any test that runs to
completion.

**Fix:** wait for the new frame after the reload (`page.waitForNavigation` or re-select the page)
before evaluating, then re-run all four modes. Nothing else in the suite needs to change.

## Owner mode does not ask for the password on a fresh device

**Found:** Dec 22, on the live v103 build, a device set up by the first run (`/tmp/live110`, QA clinic).

The banner «فيه شاشات مقفولة … اضغط لفتح وضع المالك» is on screen with a button «افتح بكلمة المرور».
Pressing it changed nothing: no `input[type=password]` appeared anywhere in the document two seconds
later, so the admin password set minutes earlier during the first run could not be entered. Pressing
the locked «المبيعات والتقارير» card instead landed on the cashier screen, and the sales screen never
opened.

Not verified whether this is specific to a first-run clinic, to this build, or to the browser driving
it (the runs were headless). The first run calls `__vetoraMode.unlock()` after writing the pin, so the
device may already be unlocked in a way the banner does not reflect — or the unlock dialog is mounted
somewhere the check did not look.

**Decision needed:** reproduce by hand on a first-run clinic before treating it as a defect; if the
button really does nothing, a new customer cannot reach his own sales, stock, money or staff screens,
which is worse than the first-run bug we just fixed.

## ب-٩: owner mode relocking after two steps — not reproducible on v104

**Reported:** Dec 22, 04:41, from the second clinic's first-run walk in the harness: «وضع المالك بيلغي
نفسه بعد خطوتين، وكل شاشة محمية بتطلب الكلمة تاني (شاشة المخزن قفلت عليّ ٥ مرات)». Marked unconfirmed
at the time.

**Re-checked:** Dec 22, 16:25, live v104, a device set up by the first run on the spot (fresh profile,
`qa-rls-a`, one screen → cash 900 → first item → reload), then owner mode opened from the bar and a
walk across المخزن والجرد · الفلوس اللي علينا · العيادة والعملاء · الأطباء والجرومرز:

- `__vetoraMode.isOwner()` stayed **true** through every navigation, and the owner chip stayed on
- no password field appeared on any of them, and the lock bar never came back
- the only screen that asks again is «المبيعات والتقارير», which is by design (Essam wants the revenue
  and profit figures behind their own password)

**Also measured:** owner mode is already off right after the first run finishes (before the reload),
because the first run's `unlock()` does not survive the reload it triggers at the end. That is expected
— owner mode is a session in memory only — but it means a brand-new clinic starts locked and must open
owner mode once with the password it just set. That is the intended flow, not this bug.

**Status:** closed as not reproducible on v104. If it is reported again, the thing to capture is the
build it happened on and whether the device was mid-first-run, because neither shows it now.

## A wipe that cannot reach the backup table stops and leaves everything alone

**Verified:** Dec 22, in `tests/offline/restore-after-wipe.mjs`, while the harness could not complete the
wipe. The wipe answered with «جدول النسخ مش بيرد — المسح اتوقف والبيانات زي ما هي. جرّب تاني بعد شوية»
(step `cloudBackup`), and the data on the device afterwards was byte-for-byte what it was before:
3 sales, 2 clients, 2 items, the backup list and both tombstones. Nothing was half-deleted, and the
shared row was not touched either.

**Why this is worth keeping:** the old defect (P-03) erased data silently. This is the opposite
behaviour on the same path: when the cloud cannot confirm it holds a copy, the wipe refuses to start
rather than deleting a clinic's records with no way back. If the wipe path is ever refactored, this
property must survive — it is the last line before data loss.

## Floating bottom chips cover the page on a phone

**Found:** Dec 23, on the v118 build, at 430×900 while fixing the bottom-left overlap.

On a phone-width screen the fixed bottom furniture — the device chip «قفل الجهاز (عرض فقط)», the
backup chip, the owner-mode chip, and the export bar with its three buttons — takes roughly a third
of the screen and sits on top of the page content: the search field and the category row
(«الكل» / «دراي فود» / «سوفت…») are covered while the cashier is open.

This is **not** the overlap that was just fixed. Nothing lands on anything else now: the stack
measures real heights and `tests/app/bottom-stack.mjs` proves zero overlap at both 1280 and 430.
The remaining problem is that there is too much furniture for a small screen.

**Decision needed (product, not technical):** on a phone, should the chips shrink to one icon that
opens a small sheet, or stay hidden until the page is idle/scrolled? The owner's own device is a
phone, so this hits him first, and it is a layout decision he should make rather than one to guess.

**Not in v118.** v118 is held until after the clinic's first real day; this is its own round.

## deletion-intent harness — closed, it runs green when seeded

**Checked:** Dec 24, all four modes against the mock, each with a fresh mock and `node
tests/offline/seed.mjs` first.

- `MODE=loss` — cloud and shared row kept all three sales, no tombstone, the device repaired itself
- `MODE=delete` — the deleted sale left both rows, the others stayed, a tombstone was recorded, and
  it stayed gone after a reload
- `MODE=filtered` — the filtered save plus an unrelated expense kept `s3` (`rowSurvivedFilteredSave:
  true`) and wrote no tombstone
- `MODE=staged` — a cancelled marker kept the row with no tombstone, a confirmed one deleted it and
  landed the tombstone

No detached frame in any of them: the `ev()` retry helper covers the reload. The old note that this
harness "loses its frame" and that `MODE=filtered` "currently fails" was stale on both counts.

**A warning worth keeping:** run these without `seed.mjs` and every mode still prints a verdict —
on an empty workspace. That is how a green-looking `MODE=filtered` run reported `cloudBefore:
{sales: []}` and a lost row that was never there. The seed step is part of the test.

## The testing rule (owner's instruction, Dec 25 2:32 AM)

Said after a verdict went out that had not proved its test ran on real data:

> خليك دايماً في حالة تشيك واختبارات كاملة على البرنامج بحيث نعرف لو فيه مشاكل، راجع مرة واتنين قبل ما تديني النتيجة

What that means in practice, and what the harness now enforces:

1. **Every suite before a release, not just the changed ones.** `node tests/app/run-all.mjs` runs
   all of them and exits non-zero if any fails.
2. **A suite must prove it ran on real fixture data.** Each one prints a `fixture: <name> اتزرع فعلًا`
   line with the counts it found (sales, inventory, clients, staff, roster, signed, shift, profile,
   audit). All-zero → the suite fails as `FIXTURE EMPTY` instead of printing a verdict about nothing.
   Suites that measure pure helpers declare `{ pure: true, why: '…' }` and are marked `fixture: pure`.
3. **Review twice**: once right after writing the change, once with a critical eye on the result
   (does the check measure what its name says, on data that is really there).
4. **State uncertainty plainly.** A check that did not run is not a pass.

Two traps this rule already caught, both worth remembering:

- `audit-chain` seeded the owner PIN with `VetoraPin.make('1234')` inside the same `try` as
  `__vetoraMode.unlock()`. The v116 six-digit minimum made `make` reject, the `catch` swallowed it,
  and the unlock never ran: the audit screen never opened and two checks read `null`. A stale test,
  not a product bug.
- `deletion-intent.mjs` without `tests/offline/seed.mjs` reports a cloud row "lost" that was never
  written. Seed first, then judge.

## first-run-receipt: «a sale went through» — السبب ضاق بس ما اتثبتش

**الحالة:** غير متحقَّق (مش عيب مؤكَّد ولا تست سليم).

الدليل من تشغيل حقيقي على مساحة نضيفة (الموك على 8989/8990، `{}` صفوف):

- `picked: true` — صنف «دراي فود قطط» اتضغط فعلًا على شاشة الكاشير.
- `done: false` — زر الإتمام ما اتضغطش. اسمه الكامل على الشاشة **«إتمام الفاتورة وطباعة الإيصال»**،
  والتست كان بيدوّر على «إتمام الفاتورة» بمطابقة تامة، فما لاقاهوش. اتغيّر لمطابقة جزئية — وبرضه `done: false`.
- `sales: 0` بعد المحاولة، ومفيش أي خطأ على الصفحة (`pageErrors: []`) ومفيش رسالة تحذير في النص.
- أزرار الدفع على الشاشة: «كاش | فيزا | إنستاباي» — لسه ما اتضغطش أي واحد منهم.

**الاحتمال الأقوى (لسه مش مثبت):** زر الإتمام معطّل لحد ما تتحدد طريقة دفع. لو ده صح فهو سلوك
البرنامج الصح مش عيب، والتست هو اللي ناقصه خطوة.

**الخطوة الجاية:** نضغط «كاش» الأول، ونسجّل في نفس اللقطة حالة `disabled` بتاعة زر الإتمام قبل وبعد،
وبعدها نحكم. مفيش أي دليل إن البيع بيضيع في الاستخدام الحقيقي — اللي اتثبت إن التست ما وصلكش لزر الإتمام.

## credit-footer: «الكاشير ما اتزحش» — اتقفل: السبب تاريخ UTC (اتصلح)

**الحالة:** اتحل. الفحص بقى 32/32.

الرقم اللي الفحص بيقيسه كان `{"issue":null,"total":null}` في الحالتين (بشريط الرصيد ومن غيره) —
يعني شاشة الكاشير ما اتفتحتش أصلًا، مش إن الشريط زحزح حاجة.

السبب: التست كان بيحسب «تاريخ النهاردة» بـ`toISOString()` يعني UTC. بين ١٢ بالليل و٢ صباحًا في
القاهرة، UTC لسه على اليوم اللي فات، فالوردية المزروعة تطلع بتاريخ امبارح، والتطبيق يقول «الوردية
لسه مفتوحة من يوم …» ويرفض يفتح الكاشير. وده كمان سبب إنه كان بيعدّي قبل نص الليل وبيفشل بعده.

**التصليح:** `tests/app/lib/today.mjs` بيحسب التاريخ المحلي، واتطبق على ٩ سويتات كانت بتستخدم نفس
الصيغة: credit-footer, backup-note, bottom-stack, custom-line, mobile-chips, pending-replace,
pin-length, restore-changed, restore-warn. التسعة عدّوا تاني بإثبات بيانات.

**الدرس:** التاريخ في التست بيتحسب بالتوقيت المحلي زي التطبيق، مش UTC.

## credit-footer (الأصل قبل التصليح): «الكاشير ما اتزحش»

**الحالة:** غير متحقَّق. اتشكّ في الأول إنه من شغل الزيارات، واتأكد العكس بالدليل.

- بعد شغل الزيارات: `credit-footer` فشل فحصين («1280: الكاشير ما اتزحش» و«430: الكاشير ما اتزحش»).
- أعدت نفس التست على `index.html` بتاع الكوميت اللي قبله (بدّلت الملف ورشّيته زي ما كان): **نفس الفشلين بالحرف**.
- يعني مش من شغل «مكان الحيوان». السبب لسه مش مثبت.
- الفرق الوحيد اللي اتلاحظ: الـfixture في التشغيلين الأخيرين فيه `audit:0` بينما التشغيلات اللي عدّت كان فيها `audit:1` — مش دليل، بس أول خيط.

**الخطوة الجاية:** نقيس إزاحة «الكاشير» في الحالتين (قبل وبعد ظهور شريط الرصيد) ونشوف هل الشريط بيظهر أصلًا في التشغيل الحالي.

## الزيارات: الباقي من الطلب

- قايمة اقتراحات للحيوانات اللي عندها زيارات قديمة ومسجلة «عيادة» (اسم + عميل + عدد زيارات) بزر تحويل — محتاجة تمرير `setClients` لشاشة الزيارات.
- فلتر المكان في «كل الحيوانات» اتعمل (الكل / عيادة / زيارة منزلية).

## shift-attribution: الوردية التانية — ممنوعة في التطبيق أصلًا

**الحالة:** غير متحقَّق (والجزء الأول منها بيعدّي).

- التطبيق بيرفض ورديتين مفتوحتين في نفس الوقت: «الوردية اللي فتحت من يوم … لسه مفتوحة — اقفلها الأول».
  يعني الحالة اللي التست كان بيصنعها (وردية تانية مفتوحة في نفس اليوم) **مش موجودة في الاستخدام الحقيقي**.
- التست اتعدّل: بقى يقفل A من «نهاية اليوم (تقفيل الدرج)» (بتطلب كلمة المرور الأول، وبعدها خانة عدد =
  الكاش المعدود، وزر «تأكيد تقفيل اليوم وحفظ السجل»)، وبعدها يفتح B من «فتح وردية (بداية اليوم)».
- اللي لسه واقف: الـfixture بيطلع `shift:0` — يعني الموك المزروع مش بيفضي وردية في `vetora_shift_v5`
  اللي التطبيق بيقراها. أول فحص (البيع الأول بيتنسب للوردية) بيفشل بسبب ده، مش بسبب التطبيق.
- **الخطوة الجاية:** نتأكد إن صف الوردية في seed.mjs هو اللي التطبيق بيحمّله فعلًا (المفتاح/الشكل)، وبعدها
  نعيد التست. لحد ساعتها الجزء التاني «غير متحقَّق» مش «ناجح».

## first-run-receipt: اتقفل — التست كان بيضغط تبويب القسم مش الصنف

البيع ما كانش بيتسجل لأن السلة فضلت صفر: التست بيدوّر على زر فيه «دراي فود» فبيلاقي **تبويب القسم**
مش الصنف «دراي فود قطط». ولما السلة صفر، زر «إتمام الفاتورة وطباعة الإيصال» بيبقى **معطّل** — وده سلوك
البرنامج الصح. بعد ما الضغط بقى على الصنف: الإجمالي ١٢٠، والزر اتفعّل، والبيع اتسجل والفاتورة طلعت.
السويت بقت ناجحة بإثبات بيانات.

## shift-attribution: الوردية التانية بتفتح فعلًا — البيع اللي بعدها مش بيتنسب لها (غير متحقَّق)

**التقدّم المثبت** (أرقام من تشغيل حقيقي):
- `shiftA = 1798237588378` و`shiftB = 1798241243179` — **مختلفين**، يعني التطبيق قفل A وفتح B من شاشته.
- خطوات التست: `closeClicked: true, closeConfirm: true, afterClose: {isOpen:false, history:1}`، وبعدها
  `openClicked: true, staffFilled: 'text', openConfirm: true`.
- الـfixture بقى حقيقي: `{sales:1, inventory:1, clients:1, signed:1, shift:1, profile:1, audit:1}` —
  والقياس بقى بعد التحميل مش قبله (كان بيقيس أصفار قبل الهيدريت).

**اللي لسه فاشل (٣ من ١٢):** «the second sale names the second shift» · «shift B counts its own sale…» ·
«the return of B's own sale names B». يعني البيع اللي بيتم بعد الفتح مش بيتسجل على B.

**السبب لسه مش مثبت** — الاحتمالات المفتوحة: جلسة المالك بتلغي بعد التقفيل فيرجع الكاشير عرض فقط،
أو نافذة B مختلفة عن نافذة الوردية اللي التطبيق فتحها، أو البيع نفسه ما اتمش. لازم قياس مباشر:
عدد المبيعات قبل/بعد البيع التاني + `shiftId` اللي اتكتب + حالة وضع المالك في اللحظة دي.

## نتيجة التشغيل المتسلسل الكامل (٢٦ سويت) — ٢٦/١٢/٢٠٢٦

```
26 suites · 24 pass · 2 fail · 0 بدون إثبات fixture
```

- الأخضر كله بإثبات بيانات (أو `fixture: pure` للسويتات اللي بتقيس دوال بحتة).
- الأحمر اتنين، وكلاهما مسجّل بسببه:
  - `shift-attribution`: ١٢ فحص، ١١ ناجح، وواحد **«غير متحقَّق»** بسبب مكتوب (درج وردية تالتة —
    التطبيق بيعمل reload بعد تقفيل اليوم فيتفصل الـframe).
  - `owner-unlock`: ١٣ فحص، ٣ فاشلة، والسبب **لسه غير مثبت**.
- **مفيش أي سويت أحمر بسبب عيب برنامج مثبت**، ومفيش سطر كود برنامج اتغير في الجولة دي.

## حكم الأربعة: عيب تست ولا عيب برنامج (بدليل)

| السويت | الحكم | الدليل |
|---|---|---|
| `shift-window` | **تست** — كان ناقصه سطر إثبات بيانات | بيقيس دالة `__inWin` من الـbundle؛ ١٣/١٣ بعد إضافة السطر |
| `first-run-receipt` | **تست** — كان بيضغط تبويب القسم «دراي فود» بدل الصنف «دراي فود قطط» | السلة فضلت ٠ وزر الإتمام معطّل (سلوك صح)؛ بعد الضغط على الصنف: الإجمالي ١٢٠ والبيع والفاتورة تمّوا |
| `shift-attribution` | **لسه غير محسوم** | الوردية التانية بتفتح فعلًا من مسار التطبيق (shiftB ≠ shiftA)؛ البيع بعدها مش بيتنسب لها — ٣ فحوص، والقياس المطلوب متسجل تحت |
| `owner-unlock` | **لسه غير محسوم** | الإعداد بيكمل؟ لأ — ٣ فحوص («بعد الإعداد مفيش شاشة أول تشغيل» وغيرها) بلا سبب مثبت |

**قاعدة مكتوبة هنا:** ممنوع يتغيّر سلوك حقيقي في البرنامج عشان تست أحمر يبقى أخضر. التست الغلط يتصلّح في
التست، والبرنامج الغلط يتصلّح في البرنامج بعد إبلاغ المالك. وأي حاجة مش مثبتة تفضل «غير متحقَّق».

## shift-attribution: الوردية الجديدة بتبدأ بـ٤٠٠ بدل ٥٠٠ — مرتجع من وردية قديمة بيتحسب عليها (محتاج قرار)

**الحالة:** موقوف للمالك. **مفيش أي تغيير في كود البرنامج** — القاعدة: أي حاجة تحتاج تغيير في كود
البرنامج تتوقف لحد ما المالك يقول.

القياس (وردية C مفتوحة من مسار التطبيق، رأس مال ٥٠٠، من غير أي بيعة بتاعتها):

```
shift: { isOpen: true, openingCash: 500, refundsCash: 100 }
sales: [
  VET-OLD-0001  shiftId=1798162364867  total=300
  VET-MESF-0001 shiftId=1798248764867  returnShiftId=1798252421574  total=100
  VET-MESF-0002 shiftId=1798252421574  returnShiftId=1798252421574  total=100
]
drawer: ٤٠٠ ج.م — «بعد خصم مصاريف وسداد الدرج (١٠٠ ج.م)»
```

- `1798252421574` هو `openedAtMs` بتاع الوردية C، و`refundsCash` بتاعها = ١٠٠.
- يعني المرتجع اللي اتعمل في الوردية اللي قبلها (VET-MESF-0001) متسجل `returnShiftId` = الوردية C،
  وبيخصم ١٠٠ من درجها، فدرج وردية جديدة بيبدأ بـ٤٠٠ بدل ٥٠٠.
- **مش مثبت بعد** إذا كان السبب إن ضغطة المرتجع في التست اتنفذت بعد ما C اتفتحت (توقيت التست)، ولا
  التطبيق بيعيد نسبة المرتجع للوردية الحالية. القياس اللي هيحسمها: وقت تسجيل المرتجع في سجل الرقابة
  مقابل `openedAtMs` بتاع الوردية اللي اتفتحت بعده.

**قرار مطلوب:** لو المرتجع بيتحسب على الوردية اللي اتعمل فيها فعلًا، فده صح. لو بيتحسب على الوردية
المفتوحة دلوقتي، فده بيخلي درج وردية جديدة يبدأ ناقص — وده كود فلوس ومش هلمسه قبل موافقة.

## الحكم على «درج وردية جديدة بيبدأ ٤٠٠»: عيب تست — مفيش عيب فلوس

القياس المطلوب (من تشغيل حقيقي، أرقام بالمللي ثانية):

- **وقت تسجيل المرتجع** (سجل الرقابة): `ts = 1798252675833` — «تم إرجاع الفاتورة بقيمة ١٠٠ ج.م».
- **الوردية اللي كانت مفتوحة وقت المرتجع**: `1798252643971` — وهو نفس الرقم اللي اتكتب في
  `returnShiftId` على الفاتورة، و`returnOfShiftId = 1798248987087` (الوردية اللي فيها الفاتورة الأصلية).
- **الوردية C**: في التشغيل ده `isOpen:false, openedAtMs:0` — يعني **ما اتفتحتش خالص**؛ واللي كنت
  بقراه قبل كده على إنه C كان في الحقيقة **B** (نفس الرقم بالحرف).

النتيجة: المرتجع اتسجل في الوردية اللي كان مفتوح فيها فعلًا (B)، والـ`returnShiftId` اتكتب وقت المرتجع
مش بعدين. الرقم ٤٠٠ اللي شفته كان **درج B** بحسابه الصح: ٥٠٠ + بيعة B ١٠٠ − مرتجع بيعة B ١٠٠ − مرتجع
بيعة A ١٠٠ = ٤٠٠. **مفيش أي دليل على إن مرتجع قديم بيتخصم من درج جديد.**

الباقي شغل تست: فتح الوردية C لازم يكمّل (النافذة بتطلب موظف وبتتحقق منه، والتست بيكتب الاسم نص
وما بيتأكدش إن الوردية فتحت قبل ما يقيس). لحد ما ده يتصلح، فحص «a fresh shift starts at the opening cash only»
يفضل «غير متحقَّق» — وأنا مش هخليه يعدّي بتغيير التوقع.

## المواعيد (البند الكبير اللي بعد الصلاحية) — ملاحظات معمارية للبداية السريعة

مفيش كود ولا قرار منتج هنا، دي ملاحظات عشان الجولة اللي تبدأ فيه تلاقي أرضية جاهزة:

- **مفيش كيان موعد في البرنامج دلوقتي.** اللي موجود: `clients[].visits[]` (زيارة تمّت، لها
  `date`/`time`/`visitType`/`paidAmount`/`remainingAmount`) و`homeVisits[]` (زيارة منزلية بفلوسها)،
  و`due-reminders` (تذكير تطعيم/جرعة محسوب من `nextVaccineDate` و`dosePlan` — قراءة فقط، مش مواعيد).
- **الحاجة الجديدة**: موعد = (تاريخ + وقت + عميل + حيوان + نوع + دكتور + حالة: محجوز/وصل/ملغي/تمّ)
  مربوط بـ`petId` (اللي بقى موجود بعد شغل الزيارات) مش باسم نصي.
- **المكان الطبيعي**: صف `appointments` جديد داخل `clients`؟ لأ — الموعد مش ملك العميل بالكامل
  (لازم قايمة يوم كاملة للدكتور). الأفضل صف مستقل `vetora_appointments_v5` (مصفوفة) بيتزامن مع
  `clients` في نفس الـpayload. ده **مفتاح جديد في الصف المشترك** ⇒ محتاج إضافة في `v_shared_keys`
  في `sql/07-restore-atomic.sql` ⇒ **موافقة المالك قبل أي تنفيذ**، وممكن يتعمل الأول كـ`localStorage`
  من غير مزامنة لو عايزين نشوفه بسرعة.
- **التعارض مع الزيارة**: موعد «وصل» يفتح زيارة (`clients[].visits[]`) عشان الكشف والفلوس يفضلوا في
  نفس المسار الحالي؛ مفيش داعي لمسار فلوس جديد.
- **الواجهات**: قايمة يوم (دكتور/تاريخ)، تقويم أسبوعي، وكارت على الرئيسية «مواعيد النهاردة».
- **التنبيهات**: نفس نمط `due-reminders` (شارة + قايمة)، مش توست كل دقيقة.
- **الاختبار**: سويت `appointments.mjs` بنفس بوابة `fixtureCheck`، وإثبات إن الموعد «وصل» أنشأ زيارة
  واحدة بس، وإن الإلغاء مش بيسيب فلوس.

## صلاحيات السيرفر لكل مستخدم — وقائع مقروءة من `pg_policies` (٢٦ ديسمبر)

التصميم المكتوب: `docs/per-user-accounts.md`. الوقائع اللي بنى عليها:

- `vetora_state` SELECT/INSERT/UPDATE شرطها: عضوية في نفس العيادة + (`role='owner'` أو `branch_id='shared'`).
  يعني العزل بالعيادة **موجود**، والموظف مش قادر يقرا صف الفلوس من قاعدة البيانات. المشكلة إن كل
  الأجهزة بتدخل بنفس حساب المالك، فـ`auth.uid()` دايمًا مالك.
- `vetora_backup`: ALL للمالك بس (عضوية + دور مالك). و`clinics`: SELECT للأعضاء بس.
- **مفيش سياسة DELETE على `vetora_state`** → أي حذف صف بيترفض بصمت. التطبيق مش لازم يعتمد على حذف
  صف state؛ لازم يتأكد قبل ما نعتبره سلوك متاح.
- **`clinics` مفيهاش INSERT/UPDATE** → إنشاء عيادة بإيد من لوحة Supabase. ده متوافق مع قرار المالك
  (مفيش زرار «اعمل عيادة» في التطبيق).
- **٣ عيادات اختبار لسه في `clinic_members`**: `vtr-qa-rls-a` (بحسابين) و`vtr-qa-rls-b`. تتنضف لاحقًا،
  مش دلوقتي — مش مؤثرة على عيادة حقيقية لأن العزل بالعضوية.
- دور الجهاز في التطبيق دلوقتي مفتاح محلي (`vetora_role_v1`) بيتغيّر من الإعدادات، و`ui/clinic-binding.js`
  بتقرا `role` من `clinic_members` بس مش بتستخدمه. ده اللي المرحلة الجاية بتقفله.

## قاعدة قبل أي SQL (٢٦ ديسمبر، بعد خطأ حقيقي)

ملف `08-owner-manages-members` اتبعت للتنفيذ بـ`uuid` لـ`clinic_id` وهو على السيرفر `text`، فرجع
`operator does not exist: text = uuid`. الملف كله transaction واحد فمفيش حاجة اتطبقت، بس ده وقت ضاع.

**القاعدة من دلوقتي:** أنواع الأعمدة تتأكد من السيرفر أو من تعريف الجداول في `sql/` — مش من الذاكرة.
`clinics.id` و`clinic_members.clinic_id` = `text` (مثبتين في `sql/04-backup-table.sql`). و`user_id`
بيتقارن بـ`::text` على الناحيتين عشان الملف ما يعتمدش على نوعه أصلًا.

## Storage delete is any clinic member via the API

**Found:** Dec 29, while adding visit images (`src/visit-images`, bucket `vetora-visits`).

The delete policy on `storage.objects` is "member of the clinic", the same predicate as select and
insert. The admin password that gates the «حذف الصورة» button is enforced **in the screen only**: a
member who calls the Storage REST endpoint directly can delete any image of their clinic without it.

Harmless today because every device signs in with the same shared clinic account, so there is one
member and that member is the owner. It stops being harmless the day real staff accounts exist
(the per-employee account work in `docs/per-user-accounts.md`), exactly like the `sql/03` branch/role
precedent: the policy was written for the single-account world and would silently widen when accounts
multiply.

**Decision needed:** either move delete behind a server path that checks the admin role (an Edge
Function with the service key, like `client-page`), or add an owner-only policy once `clinic_members`
carries a role that distinguishes owner from staff.

**Do not change the policy before that decision** — it would break the current single-account device.

## A signed image URL keeps serving after the file is deleted

**Found:** Dec 29, deploy-agent probe on a QA clinic, while adding visit images.

The viewer asks Storage for a signed URL valid for one hour. Once a URL has been handed out (and
cached at the CDN edge), deleting the object does not make that URL stop working: the image can stay
viewable for up to the remaining lifetime of the link, even though the record no longer references it.

Acceptable for now: the link is only ever handed to the browser that opened the page, it dies within
the hour, and a deleted image is not an access-control problem, only a "it was still visible for a
few minutes" one.

**If it ever matters:** shorten the signed URL lifetime (5 minutes and refresh on open), or route
reads through the Edge Function so every open is a fresh authorisation check.
