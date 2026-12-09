# Taking the device split off (rollback)

The split keeps each item's stock number in the shared row only. An older client reads
it from the owner row, so before the site goes back the owner row has to carry the
numbers again.

1. On the owner's phone, open the app once with `?vetoraRestoreQty=1` added to the address
   (for example `https://essam-dev517.github.io/vetora-clinic/?vetoraRestoreQty=1`), and wait
   for the green bar: "تم رجوع أرقام المخزن لصف المالك — N صنف". It is safe to run twice.
2. Check the owner row now holds the numbers: in the Supabase table `vetora_state`, the row
   with `branch_id='main'` should have `quantity` on each item in `payload->inventory`.
3. Close the app on his phone before step 4 if you can. The split build strips the stock
   number off his row on every save, so the restored numbers survive only until that phone
   syncs again: restore, then revert at once. If the numbers vanish (step 2 shows no
   `quantity`), run the restore again right before the old build goes back.
4. Put the old build back on the site (revert the deploy to the commit before the split, or
   push the pre-split `index.html`/`offline.js`).
5. On each device, open the app and confirm the stock screen shows the real numbers (sacks
   and kg), not 0 or NaN, and that today's invoices are still in the sales list.
6. If a device still shows 0, it is holding an old copy: pull-to-refresh or reload it once.
7. Leave the `shared` row in place. It is harmless to an old client and keeps the employee
   device's day records; delete it only if the split is never coming back.

What not to do: do not press the wipe, and do not delete the `shared` row before step 1 has
run, because that is where the stock numbers live while the split is on.
