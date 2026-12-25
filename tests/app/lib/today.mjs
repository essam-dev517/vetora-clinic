/* التاريخ المحلي (مش UTC). بين ١٢ بالليل و٢ الصبح في القاهرة، UTC لسه على اليوم اللي فات،
 * فالوردية المزروعة تطلع «بتاعة امبارح» والكاشير يرفض يفتح — سبب فشل حقيقي حصل مرة. */
export function todayLocal(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
