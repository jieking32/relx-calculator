/* Relx 借款能力计算器 - 计算引擎（与 Canvas 版逻辑一致）。纯函数，浏览器与 Node 均可用。 */
(function (root) {
  "use strict";

  var HEM_LABELS = [
    "单身，0 名受抚养人", "单身，1 名受抚养人", "单身，2 名受抚养人", "单身，3 名及以上",
    "两人，0 名受抚养人", "两人，1 名受抚养人", "两人，2 名受抚养人", "两人，3 名受抚养人", "两人，4 名及以上"
  ];
  var HEM_BANDS = ["低于 $70k", "$70–100k", "$100–150k", "$150–200k", "$200k 及以上"];
  var DEFAULT_HEM = [
    [1750, 2000, 2150, 2400, 2700],
    [2350, 2600, 2800, 3050, 3350],
    [2850, 3100, 3300, 3550, 3850],
    [3300, 3550, 3750, 4000, 4300],
    [2550, 2900, 3150, 3500, 3950],
    [3150, 3500, 3750, 4100, 4550],
    [3650, 4000, 4250, 4600, 5050],
    [4100, 4450, 4700, 5050, 5500],
    [4500, 4850, 5100, 5450, 5900]
  ];

  function freshApplicant() {
    return { base: "", overtime: "", rental: "", other: "", selfEmployed: false, y1: "", y2: "", seMethod: "lower",
      hecs: false, hecsManual: false, hecsMonthly: "", hecsBalance: "" };
  }

  function defaultForm() {
    return {
      mode: "single",
      apps: [freshApplicant(), freshApplicant()],
      dependants: "0", declaredExp: "", hemOverride: "", postcode: "",
      homeRepay: "", homeBal: "", personalRepay: "", personalBal: "", cardLimit: "", otherRepay: "",
      rate: "6.0", buffer: "3.0", useFloor: false, floor: "5.75", term: "30", repayType: "pi", ioAssessPi: true,
      price: "", deposit: "",
      otShade: "80", rentShade: "80", otherShade: "100", cardPct: "3.8", dtiLimit: "6", lmiLvr: "80",
      hem: DEFAULT_HEM.map(function (r) { return r.map(String); }),
      taxFree: "18200", band2: "45000", rate2: "16", band3: "135000", rate3: "30", band4: "190000", rate4: "37", rate5: "45",
      medicarePct: "2", medSingleLow: "28011", medSingleHigh: "35013", medFamLow: "47238", medFamHigh: "59047",
      medDepLow: "4338", medDepHigh: "5423",
      hecsH1: "67000", hecsH2: "125000", hecsH3: "179285", hecsP1: "15", hecsP2: "17", hecsTop: "10"
    };
  }

  function parseNum(s) {
    var n = Number(String(s == null ? "" : s).replace(/[,$\u00a0\s%]/g, ""));
    return isFinite(n) ? n : 0;
  }

  function incomeTax(taxable, f) {
    var t = Math.max(0, taxable);
    var t1 = parseNum(f.taxFree), t2 = parseNum(f.band2), t3 = parseNum(f.band3), t4 = parseNum(f.band4);
    var r2 = parseNum(f.rate2) / 100, r3 = parseNum(f.rate3) / 100, r4 = parseNum(f.rate4) / 100, r5 = parseNum(f.rate5) / 100;
    if (t <= t1) return 0;
    if (t <= t2) return (t - t1) * r2;
    if (t <= t3) return (t2 - t1) * r2 + (t - t2) * r3;
    if (t <= t4) return (t2 - t1) * r2 + (t3 - t2) * r3 + (t - t3) * r4;
    return (t2 - t1) * r2 + (t3 - t2) * r3 + (t4 - t3) * r4 + (t - t4) * r5;
  }

  function levyShade(income, lower, upper, fullPct) {
    if (income <= lower) return 0;
    if (income <= upper) return (income - lower) * 0.1;
    return income * fullPct;
  }

  function hecsAnnual(income, f) {
    var h1 = parseNum(f.hecsH1), h2 = parseNum(f.hecsH2), h3 = parseNum(f.hecsH3);
    var p1 = parseNum(f.hecsP1) / 100, p2 = parseNum(f.hecsP2) / 100, top = parseNum(f.hecsTop) / 100;
    if (income <= h1) return 0;
    if (income <= h2) return (income - h1) * p1;
    var base = (h2 - h1) * p1;
    if (income <= h3) return base + (income - h2) * p2;
    return income * top;
  }

  function selfEmployedBase(app) {
    var y1 = parseNum(app.y1), y2 = parseNum(app.y2);
    if (app.seMethod === "average") {
      var n = (y1 > 0 ? 1 : 0) + (y2 > 0 ? 1 : 0);
      return n === 0 ? 0 : (y1 + y2) / n;
    }
    if (y1 > 0 && y2 > 0) return Math.min(y1, y2);
    return Math.max(y1, y2);
  }

  function applicantIncome(app, otShade, rentShade, otherShade) {
    var overtime = parseNum(app.overtime), rental = parseNum(app.rental), other = parseNum(app.other);
    var base = app.selfEmployed ? selfEmployedBase(app) : parseNum(app.base);
    var taxable = base + overtime + rental + other;
    var assessedRent = rental > 0 ? rental * rentShade : 0;
    var assessed = base + overtime * otShade + assessedRent + other * otherShade;
    return { taxable: taxable, assessed: assessed };
  }

  function pmtFactor(annualRate, years, io) {
    if (io) return annualRate / 12;
    var r = annualRate / 12, n = Math.max(1, years * 12);
    if (r <= 0) return 1 / n;
    var p = Math.pow(1 + r, n);
    return (r * p) / (p - 1);
  }

  function maxLoanFromSurplus(surplus, annualRate, years, io) {
    if (surplus <= 0) return 0;
    var f = pmtFactor(annualRate, years, io);
    return f <= 0 ? 0 : surplus / f;
  }

  function hemRowIndex(joint, dep) {
    return joint ? 4 + Math.min(4, Math.max(0, dep)) : Math.min(3, Math.max(0, dep));
  }
  function hemBandIndex(income) {
    if (income < 70000) return 0;
    if (income < 100000) return 1;
    if (income < 150000) return 2;
    if (income < 200000) return 3;
    return 4;
  }
  function lookupHem(form, joint, dep, gross) {
    var row = hemRowIndex(joint, dep), col = hemBandIndex(gross);
    var t = form.hem;
    if (!t[row] || t[row][col] === undefined) return 0;
    return parseNum(t[row][col]);
  }

  function medicareForHousehold(taxables, joint, dep, f) {
    var full = parseNum(f.medicarePct) / 100;
    var sLow = parseNum(f.medSingleLow), sHigh = parseNum(f.medSingleHigh);
    var individual = taxables.map(function (t) { return levyShade(t, sLow, sHigh, full); });
    if (!joint && dep === 0) return individual;
    var fam = taxables.reduce(function (a, b) { return a + b; }, 0);
    var lower = parseNum(f.medFamLow) + parseNum(f.medDepLow) * dep;
    var upper = parseNum(f.medFamHigh) + parseNum(f.medDepHigh) * dep;
    if (fam <= lower) return taxables.map(function () { return 0; });
    if (fam <= upper) {
      var total = (fam - lower) * 0.1;
      return taxables.map(function (t) { return fam > 0 ? (total * t) / fam : 0; });
    }
    return individual;
  }

  function compute(form) {
    var joint = form.mode === "joint";
    var count = joint ? 2 : 1;
    var dep = Math.max(0, Math.round(parseNum(form.dependants)));
    var otShade = parseNum(form.otShade) / 100, rentShade = parseNum(form.rentShade) / 100, otherShade = parseNum(form.otherShade) / 100;
    var incomes = [];
    for (var i = 0; i < count; i++) incomes.push(applicantIncome(form.apps[i], otShade, rentShade, otherShade));
    var taxables = incomes.map(function (x) { return x.taxable; });
    var levies = medicareForHousehold(taxables, joint, dep, form);
    var apps = incomes.map(function (inc, i) {
      var app = form.apps[i];
      var tax = incomeTax(inc.taxable, form), medicare = levies[i], hy = 0, hm = 0;
      if (app.hecs) {
        if (app.hecsManual) { hm = parseNum(app.hecsMonthly); hy = hm * 12; }
        else { hy = hecsAnnual(inc.taxable, form); hm = hy / 12; }
      }
      return { taxable: inc.taxable, assessed: inc.assessed, tax: tax, medicare: medicare, hecsAnnual: hy, hecsMonthly: hm,
        netMonthlyAssessed: (inc.assessed - tax - medicare - hy) / 12 };
    });
    var sum = function (k) { return apps.reduce(function (s, a) { return s + a[k]; }, 0); };
    var householdGross = sum("taxable");
    var netMonthly = sum("netMonthlyAssessed");
    var hemLookup = lookupHem(form, joint, dep, householdGross);
    var hemUsed = String(form.hemOverride).trim() === "" ? hemLookup : parseNum(form.hemOverride);
    var declared = parseNum(form.declaredExp);
    var living = Math.max(declared, hemUsed);
    var homeRepay = parseNum(form.homeRepay), personalRepay = parseNum(form.personalRepay);
    var cardRepay = parseNum(form.cardLimit) * (parseNum(form.cardPct) / 100);
    var otherRepay = parseNum(form.otherRepay), hecsRepay = sum("hecsMonthly");
    var existing = homeRepay + personalRepay + cardRepay + otherRepay + hecsRepay;
    var surplus = netMonthly - living - existing;

    var actualRate = Math.max(0, parseNum(form.rate) / 100);
    var buffer = Math.max(0, parseNum(form.buffer) / 100);
    var floorRate = form.useFloor ? Math.max(0, parseNum(form.floor) / 100) : 0;
    var assessRate = Math.max(actualRate + buffer, floorRate);
    var floorBinds = !!form.useFloor && floorRate > actualRate + buffer;
    var term = Math.max(1, parseNum(form.term) || 30);
    var assessIo = form.repayType === "io" && !form.ioAssessPi;
    var actualIo = form.repayType === "io";
    var maxLoan = Math.round(maxLoanFromSurplus(surplus, assessRate, term, assessIo));
    var pmtActual = maxLoan * pmtFactor(actualRate, term, actualIo);
    var pmtAssess = maxLoan * pmtFactor(assessRate, term, assessIo);
    var surplusActual = surplus - pmtActual;
    var outgo = living + existing + pmtActual;
    var nsrActual = outgo > 0 ? netMonthly / outgo : 0;

    var totalDebts = maxLoan + parseNum(form.homeBal) + parseNum(form.personalBal) + parseNum(form.cardLimit) +
      parseNum(form.apps[0].hecsBalance) + (joint ? parseNum(form.apps[1].hecsBalance) : 0);
    var dti = householdGross > 0 ? totalDebts / householdGross : 0;
    var dtiLimit = parseNum(form.dtiLimit) || 6;

    var price = parseNum(form.price), deposit = parseNum(form.deposit);
    var hasProperty = price > 0;
    var proposed = hasProperty ? Math.max(0, price - deposit) : 0;
    var lvr = hasProperty ? proposed / price : 0;
    var lmiLvr = (parseNum(form.lmiLvr) || 80) / 100;

    var sensitivity = [4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5].map(function (pct) {
      var ar = Math.max(pct / 100 + buffer, floorRate);
      var loan = Math.round(maxLoanFromSurplus(surplus, ar, term, assessIo));
      return { rate: pct, assessRate: ar, loan: loan, pmtAssess: loan * pmtFactor(ar, term, assessIo) };
    });

    return { apps: apps, householdGross: householdGross, netMonthly: netMonthly, hemLookup: hemLookup, hemUsed: hemUsed,
      declared: declared, living: living, usedHem: living === hemUsed && hemUsed >= declared, homeRepay: homeRepay,
      personalRepay: personalRepay, cardRepay: cardRepay, otherRepay: otherRepay, hecsRepay: hecsRepay, existing: existing,
      surplus: surplus, actualRate: actualRate, buffer: buffer, floorRate: floorRate, assessRate: assessRate,
      floorBinds: floorBinds, term: term, assessIo: assessIo, maxLoan: maxLoan, pmtActual: pmtActual, pmtAssess: pmtAssess,
      surplusActual: surplusActual, nsrActual: nsrActual, totalDebts: totalDebts, dti: dti, dtiLimit: dtiLimit, price: price,
      deposit: deposit, proposed: proposed, lvr: lvr, lmiLvr: lmiLvr, hasProperty: hasProperty, sensitivity: sensitivity };
  }

  root.Relx = { HEM_LABELS: HEM_LABELS, HEM_BANDS: HEM_BANDS, defaultForm: defaultForm, compute: compute, parseNum: parseNum };
  if (typeof module !== "undefined" && module.exports) module.exports = root.Relx;
})(typeof window !== "undefined" ? window : globalThis);
