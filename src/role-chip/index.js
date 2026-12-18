/* The employee-device chip: says plainly that this phone is a staff device.
 *
 * Moved from ui/role-chip.js with no change in behaviour. It renders only on a device whose role
 * is employee, and it is a label, not a control: nothing here changes what the device may do.
 */
const ID = 'role-chip';

function chip() {
  if (document.getElementById(ID)) return;
  if (!(window.__vetoraRole && window.__vetoraRole.isEmployee())) return;
  const b = document.createElement('div');
  b.id = ID;
  b.setAttribute('dir', 'rtl');
  b.style.cssText =
    'position:fixed;bottom:14px;right:14px;z-index:99996;background:#0b2447;color:#fbbf24;' +
    'border:1px solid #b45309;border-radius:10px;padding:7px 11px;font:800 11px system-ui;opacity:.9';
  b.textContent = 'جهاز موظف';
  document.body.appendChild(b);
}

try {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', chip);
  else chip();
} catch (e) {}
