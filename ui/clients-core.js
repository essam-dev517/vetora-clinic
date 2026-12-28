/* built from src/clients-core/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/clients-core/index.js
  (function() {
    try {
      let str2 = function(v) {
        return String(v == null ? "" : v).trim();
      }, visitsOfPet2 = function(client, pet) {
        var nm = str2(pet && pet.name);
        return (client && client.visits || []).filter(function(v) {
          var pid = v && v.petId ? String(v.petId) : "";
          return pid ? pid === String(pet && pet.id || "") : str2(v && v.petName) === nm;
        });
      }, sortVisitsDesc2 = function(visits) {
        return (visits || []).slice().sort(function(x, y) {
          return (str2(y && y.date) + str2(y && y.time)).localeCompare(str2(x && x.date) + str2(x && x.time));
        });
      }, nextVaccineOf2 = function(visits) {
        return (visits || []).map(function(v) {
          return str2(v && v.nextVaccineDate);
        }).filter(Boolean).sort().slice(-1)[0] || "";
      }, doctorsOf2 = function(visits) {
        return Array.from(new Set((visits || []).map(function(v) {
          return str2(v && v.doctor);
        }).filter(Boolean)));
      }, byLastVisit2 = function(x, y) {
        return str2(y && y.last && y.last.date).localeCompare(str2(x && x.last && x.last.date));
      }, matchesQuery2 = function(row, query) {
        var q = str2(query);
        if (!q) return true;
        if (!row) return false;
        if (str2(row.nm).indexOf(q) >= 0) return true;
        if (str2(row.c && row.c.name).indexOf(q) >= 0) return true;
        if (str2(row.c && row.c.phone).indexOf(q) >= 0) return true;
        return (row.docs || []).some(function(d) {
          return str2(d).indexOf(q) >= 0;
        });
      };
      var str = str2, visitsOfPet = visitsOfPet2, sortVisitsDesc = sortVisitsDesc2, nextVaccineOf = nextVaccineOf2, doctorsOf = doctorsOf2, byLastVisit = byLastVisit2, matchesQuery = matchesQuery2;
      window.__vetoraClientsCore = {
        visitsOfPet: visitsOfPet2,
        sortVisitsDesc: sortVisitsDesc2,
        nextVaccineOf: nextVaccineOf2,
        doctorsOf: doctorsOf2,
        byLastVisit: byLastVisit2,
        matchesQuery: matchesQuery2
      };
    } catch (e) {
    }
  })();
})();
