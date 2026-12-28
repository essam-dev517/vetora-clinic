/* منطق شاشة العملاء النقي: ربط الزيارة بالحيوان، ترتيب الزيارات، التطعيم الجاي، الأطباء،
   والبحث. مفيش أي حساب فلوس هنا — المجاميع المالية فضلت في مكانها في index.html.
   الهدف تنظيمي بحت: نفس السلوك بالحرف، الكود في ملفه. */
(function () {
  try {
    function str(v) { return String(v == null ? "" : v).trim() }
    /* زيارة بتنتمي لحيوان: بالـpetId لو موجود، وإلا باسم الحيوان (السلوك القديم نفسه) */
    function visitsOfPet(client, pet) {
      var nm = str(pet && pet.name);
      return ((client && client.visits) || []).filter(function (v) {
        var pid = v && v.petId ? String(v.petId) : "";
        return pid ? pid === String((pet && pet.id) || "") : str(v && v.petName) === nm;
      });
    }
    /* الأحدث الأول: تاريخ + وقت، من غير ما نعدّل المصفوفة الأصلية */
    function sortVisitsDesc(visits) {
      return (visits || []).slice().sort(function (x, y) {
        return (str(y && y.date) + str(y && y.time)).localeCompare(str(x && x.date) + str(x && x.time));
      });
    }
    /* آخر تطعيم جاي مسجّل في الزيارات (أكبر تاريخ، والفاضي بيتجاهل) */
    function nextVaccineOf(visits) {
      return (visits || [])
        .map(function (v) { return str(v && v.nextVaccineDate) })
        .filter(Boolean)
        .sort()
        .slice(-1)[0] || "";
    }
    /* الأطباء اللي ظهروا في الزيارات، مرة واحدة، من غير فراغات */
    function doctorsOf(visits) {
      return Array.from(new Set((visits || []).map(function (v) { return str(v && v.doctor) }).filter(Boolean)));
    }
    /* ترتيب صفوف الحيوانات: آخر زيارة أحدث الأول */
    function byLastVisit(x, y) {
      return str(y && y.last && y.last.date).localeCompare(str(x && x.last && x.last.date));
    }
    /* البحث: اسم الحيوان، اسم العميل، التليفون، أو اسم دكتور */
    function matchesQuery(row, query) {
      var q = str(query);
      if (!q) return true;
      if (!row) return false;
      if (str(row.nm).indexOf(q) >= 0) return true;
      if (str(row.c && row.c.name).indexOf(q) >= 0) return true;
      if (str(row.c && row.c.phone).indexOf(q) >= 0) return true;
      return (row.docs || []).some(function (d) { return str(d).indexOf(q) >= 0 });
    }
    window.__vetoraClientsCore = {
      visitsOfPet: visitsOfPet,
      sortVisitsDesc: sortVisitsDesc,
      nextVaccineOf: nextVaccineOf,
      doctorsOf: doctorsOf,
      byLastVisit: byLastVisit,
      matchesQuery: matchesQuery,
    };
  } catch (e) {}
})();
