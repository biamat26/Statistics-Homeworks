/* Bivariate datasets. Each dataset is a list of raw records (x, f); the contingency table is built
   from the records by counting, never typed in by hand. */

(function (root) {
  "use strict";

  // expand a table of counts into raw records [x, f, extra...]
  function expand(rows) {
    const out = [];
    for (const [x, f, n, ...extra] of rows) for (let i = 0; i < n; i++) out.push([x, f, ...extra]);
    return out;
  }

  // Titanic (R datasets::Titanic, 2201 people aboard), summed over sex and age
  const titanic = expand([
    ["1st", "Survived", 203], ["1st", "Died", 122],
    ["2nd", "Survived", 118], ["2nd", "Died", 167],
    ["3rd", "Survived", 178], ["3rd", "Died", 528],
    ["Crew", "Survived", 212], ["Crew", "Died", 673],
  ]);

  // UC Berkeley graduate admissions, fall 1973, six largest departments (R datasets::UCBAdmissions)
  const berkeley = expand([
    ["Male", "Admitted", 512, "A"], ["Male", "Rejected", 313, "A"], ["Female", "Admitted", 89, "A"], ["Female", "Rejected", 19, "A"],
    ["Male", "Admitted", 353, "B"], ["Male", "Rejected", 207, "B"], ["Female", "Admitted", 17, "B"], ["Female", "Rejected", 8, "B"],
    ["Male", "Admitted", 120, "C"], ["Male", "Rejected", 205, "C"], ["Female", "Admitted", 202, "C"], ["Female", "Rejected", 391, "C"],
    ["Male", "Admitted", 138, "D"], ["Male", "Rejected", 279, "D"], ["Female", "Admitted", 131, "D"], ["Female", "Rejected", 244, "D"],
    ["Male", "Admitted", 53, "E"], ["Male", "Rejected", 138, "E"], ["Female", "Admitted", 94, "E"], ["Female", "Rejected", 299, "E"],
    ["Male", "Admitted", 22, "F"], ["Male", "Rejected", 351, "F"], ["Female", "Admitted", 24, "F"], ["Female", "Rejected", 317, "F"],
  ]);

  /* Synthetic security log: n alerts, each with the server that raised it (X) and its severity (F).
     strength = 0: severity drawn from the same distribution for every server (independent variables);
     strength = 1: each server has its own, very different severity profile. */
  function synthetic(n, strength) {
    const servers = ["web", "mail", "db", "vpn"], sev = ["Low", "Medium", "High"];
    const base = [0.6, 0.3, 0.1];
    const own = { web: [0.2, 0.4, 0.4], mail: [0.85, 0.12, 0.03], db: [0.4, 0.3, 0.3], vpn: [0.75, 0.2, 0.05] };
    const pServer = [0.4, 0.3, 0.2, 0.1];
    const pick = (p) => { const u = Math.random(); let c = 0; for (let i = 0; i < p.length; i++) { c += p[i]; if (u < c) return i; } return p.length - 1; };
    const out = [];
    for (let i = 0; i < n; i++) {
      const s = servers[pick(pServer)];
      const p = base.map((b, j) => (1 - strength) * b + strength * own[s][j]);
      out.push([s, sev[pick(p)]]);
    }
    return out;
  }

  root.DATA = {
    titanic: { name: "Titanic: class × survival", X: "Class", F: "Outcome", records: titanic,
      source: "R dataset <code>Titanic</code> (British Board of Trade inquiry, 1912): 2201 people aboard the Titanic, by travel class and survival." },
    berkeley: { name: "UC Berkeley 1973: gender × admission", X: "Gender", F: "Decision", records: berkeley,
      source: "R dataset <code>UCBAdmissions</code>: 4526 applications to the six largest graduate departments of UC Berkeley in 1973 (Bickel, Hammel &amp; O'Connell, <em>Science</em>, 1975)." },
    synthetic,
  };
})(window);
