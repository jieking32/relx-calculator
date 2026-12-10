(function () {
  "use strict";
  var R = window.Relx, KEY = "relx.form.v1";
  var form = load();

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function load() {
    var d = R.defaultForm();
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && typeof s === "object") {
        Object.keys(d).forEach(function (k) {
          if (k === "apps" && Array.isArray(s.apps)) { for (var i = 0; i < 2; i++) if (s.apps[i]) d.apps[i] = Object.assign(d.apps[i], s.apps[i]); }
          else if (k === "hem" && Array.isArray(s.hem) && s.hem.length === d.hem.length) d.hem = s.hem;
          else if (s[k] !== undefined && k !== "apps" && k !== "hem") d[k] = s[k];
        });
      }
    } catch (e) {}
    return d;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(form)); } catch (e) {} }

  function getP(path) { return path.split(".").reduce(function (o, k) { return o == null ? o : o[k]; }, form); }
  function setP(path, v) {
    var ks = path.split("."), o = form;
    for (var i = 0; i < ks.length - 1; i++) o = o[ks[i]];
    o[ks[ks.length - 1]] = v;
  }

  function fmt(n, cents) {
    var sign = n < 0 ? "-" : "", a = Math.abs(n);
    var s = cents ? (Math.round(a * 100) / 100).toFixed(2) : String(Math.round(a));
    var parts = s.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return sign + "$" + parts.join(".");
  }
  function pct(n, d) { return n.toFixed(d == null ? 2 : d) + "%"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // ---- build dynamic form parts ----
  function applicantHtml(i) {
    var p = "apps." + i + ".";
    function inp(label, key, ph) {
      return '<label class="fld"><span>' + label + '</span><input data-path="' + p + key + '" inputmode="decimal" placeholder="' + (ph || "0") + '"></label>';
    }
    return '<div data-applicant="' + i + '"' + (i === 1 ? ' data-if="mode=joint"' : "") + '>' +
      '<div class="sec-h">' + (i === 0 ? "申请人 1" : "申请人 2") + '</div>' +
      '<label class="chk"><input type="checkbox" data-path="' + p + 'selfEmployed"><span>自雇</span></label>' +
      '<div data-if="' + p + 'selfEmployed">' +
        '<div class="grid2">' + inp("第一年应税净收入（年）", "y1") + inp("第二年应税净收入（年）", "y2") + '</div>' +
        '<label class="fld"><span>自雇收入取数</span><select data-path="' + p + 'seMethod"><option value="lower">两年较低值（偏保守）</option><option value="average">两年平均</option></select></label>' +
      '</div>' +
      '<div data-ifnot="' + p + 'selfEmployed">' + inp("年薪（税前）", "base") + '</div>' +
      '<div class="grid2">' + inp("加班 / 奖金 / 提成（年，税前）", "overtime") + inp("租金收入（年）", "rental") + inp("其他收入（年）", "other") + '</div>' +
      '<label class="chk"><input type="checkbox" data-path="' + p + 'hecs"><span>含 HECS/HELP 还款</span></label>' +
      '<div data-if="' + p + 'hecs">' +
        '<label class="chk"><input type="checkbox" data-path="' + p + 'hecsManual"><span>手动输入月还款</span></label>' +
        '<div data-if="' + p + 'hecsManual">' + inp("HECS/HELP 月还款", "hecsMonthly") + '</div>' +
        '<dl class="props" data-ifnot="' + p + 'hecsManual"><dt>按 2025–26 门槛测算月还款</dt><dd data-out="hecsAuto' + i + '"></dd></dl>' +
        inp("HECS/HELP 余额（可选，用于 DTI）", "hecsBalance") +
      '</div></div>';
  }
  document.getElementById("applicants").innerHTML = applicantHtml(0) + applicantHtml(1);

  var hem = '<thead><tr><th>家庭类型</th>' + R.HEM_BANDS.map(function (b) { return "<th>" + b + "</th>"; }).join("") + "</tr></thead><tbody>";
  R.HEM_LABELS.forEach(function (lab, r) {
    hem += "<tr><td>" + lab + "</td>";
    for (var c = 0; c < 5; c++) hem += '<td><input data-path="hem.' + r + "." + c + '" inputmode="decimal"></td>';
    hem += "</tr>";
  });
  document.getElementById("hemTable").innerHTML = hem + "</tbody>";

  var tf = [
    ["免税额（$）", "taxFree"], ["第二档上限（$）", "band2"], ["第二档税率（%）", "rate2"], ["第三档上限（$）", "band3"],
    ["第三档税率（%）", "rate3"], ["第四档上限（$）", "band4"], ["第四档税率（%）", "rate4"], ["最高档税率（%）", "rate5"],
    ["Medicare levy（%）", "medicarePct"], ["单身 Medicare 下限（$）", "medSingleLow"], ["单身 Medicare 上限（$）", "medSingleHigh"],
    ["家庭 Medicare 下限（$）", "medFamLow"], ["家庭 Medicare 上限（$）", "medFamHigh"],
    ["每名受抚养人增加下限（$）", "medDepLow"], ["每名受抚养人增加上限（$）", "medDepHigh"],
    ["HECS 起征点（$）", "hecsH1"], ["HECS 第二档上限（$）", "hecsH2"], ["HECS 第三档上限（$）", "hecsH3"],
    ["HECS 第一档边际税率（%）", "hecsP1"], ["HECS 第二档边际税率（%）", "hecsP2"], ["HECS 最高档（占总收入 %）", "hecsTop"]
  ];
  document.getElementById("taxFields").innerHTML = tf.map(function (x) {
    return '<label class="fld"><span>' + x[0] + '</span><input data-path="' + x[1] + '" inputmode="decimal"></label>';
  }).join("");

  // ---- sync inputs <-> form ----
  function syncInputs() {
    document.querySelectorAll("[data-path]").forEach(function (el) {
      var v = getP(el.getAttribute("data-path"));
      if (el.type === "checkbox") el.checked = !!v; else if (document.activeElement !== el) el.value = v == null ? "" : v;
    });
  }
  function truthy(path) { return !!getP(path); }
  function updateVisibility() {
    document.querySelectorAll("[data-if]").forEach(function (el) {
      var c = el.getAttribute("data-if"), ok;
      if (c.indexOf("=") > -1) { var a = c.split("="); ok = String(getP(a[0])) === a[1]; } else ok = truthy(c);
      el.hidden = !ok;
    });
    document.querySelectorAll("[data-ifnot]").forEach(function (el) { el.hidden = truthy(el.getAttribute("data-ifnot")); });
  }

  function onChange(e) {
    var el = e.target, path = el.getAttribute && el.getAttribute("data-path");
    if (!path) return;
    setP(path, el.type === "checkbox" ? el.checked : el.value);
    save(); render();
  }
  document.addEventListener("input", onChange);
  document.addEventListener("change", onChange);

  document.getElementById("resetAll").addEventListener("click", function () {
    if (!confirm("确定重置全部输入和假设为默认值吗？")) return;
    form = R.defaultForm(); save(); syncInputs(); render();
  });
  document.getElementById("resetAssump").addEventListener("click", function () {
    var d = R.defaultForm();
    ["otShade","rentShade","otherShade","cardPct","dtiLimit","lmiLvr","ioAssessPi","hem","taxFree","band2","rate2","band3","rate3","band4","rate4","rate5",
     "medicarePct","medSingleLow","medSingleHigh","medFamLow","medFamHigh","medDepLow","medDepHigh","hecsH1","hecsH2","hecsH3","hecsP1","hecsP2","hecsTop"
    ].forEach(function (k) { form[k] = clone(d[k]); });
    save(); syncInputs(); render();
  });

  // ---- render ----
  function out(name, text) { document.querySelectorAll('[data-out="' + name + '"]').forEach(function (el) { el.textContent = text; }); }

  function render() {
    var c = R.compute(form);
    updateVisibility();
    out("hemLookup", fmt(c.hemLookup, true));
    out("living", fmt(c.living, true));
    out("cardRepay", fmt(c.cardRepay, true));
    out("existing", fmt(c.existing, true));
    out("assessRate", pct(c.assessRate * 100));
    out("hecsAuto0", fmt(c.apps[0] ? c.apps[0].hecsMonthly : 0, true));
    out("hecsAuto1", fmt(c.apps[1] ? c.apps[1].hecsMonthly : 0, true));
    document.getElementById("cardLbl").textContent = "信用卡评估月供（额度 × " + pct(R.parseNum(form.cardPct), 1) + " / 月）";
    document.getElementById("hemOverride").placeholder = String(Math.round(c.hemLookup));

    var repayLabel = form.repayType === "io" ? (form.ioAssessPi ? "只还利息，按本息评估" : "只还利息") : "本息 P&I";
    var lead = c.surplus <= 0
      ? "按当前收入、生活费和现有负债，在评估利率下没有可贷结余。请先填写税前收入，或检查生活费与负债是否过高。"
      : "月结余为零时的最大借款额（评估利率 " + pct(c.assessRate * 100) + "）；实际利率下仍有结余缓冲。";

    var h = '<h2>测算结果</h2><p class="lead">' + esc(lead) + "</p>" +
      '<div class="metrics">' +
      metric("最大借款额", fmt(c.maxLoan), c.term + " 年 " + repayLabel + "，评估利率 " + pct(c.assessRate * 100), "big") +
      metric("实际利率月供", fmt(c.pmtActual, true), pct(c.actualRate * 100)) +
      metric("评估利率月供", fmt(c.pmtAssess, true), pct(c.assessRate * 100)) +
      metric("实际利率月结余", fmt(c.surplusActual, true), "评估利率下结余为零", c.surplusActual < 0 ? "neg" : "") +
      "</div><div class=\"rows\">";

    h += row("评估利率", c.floorBinds ? "利率下限 " + pct(c.floorRate * 100) + " 生效" : "实际 " + pct(c.actualRate * 100) + " + 缓冲 " + pct(c.buffer * 100), pct(c.assessRate * 100));
    h += row("采用生活费（月）", c.usedHem ? "取 HEM 估算基准（高于申报额）" : "取申报生活费（高于 HEM）", fmt(c.living, true));
    h += row("可用于新贷款的月结余", "税后评估收入 − 生活费 − 现有负债", fmt(c.surplus, true));
    var dtiPill = c.householdGross > 0 ? (c.dti > c.dtiLimit ? pill("高于 " + c.dtiLimit + " 倍", "warn") : pill("不超过 " + c.dtiLimit + " 倍", "")) : "";
    h += row("DTI", "总负债 / 年收入（税前）；仅计入已填余额、信用卡额度和本次最大借款", c.householdGross > 0 ? c.dti.toFixed(2) + " 倍" : "—", dtiPill);
    h += row("NSR（实际利率）", "税后月收入 /（生活费 + 现有负债 + 实际月供）", c.nsrActual > 0 ? c.nsrActual.toFixed(2) : "—");
    if (c.hasProperty) {
      var within = c.proposed <= c.maxLoan, lmi = c.lvr > c.lmiLvr;
      h += row("拟借额（房价 − 首付）", within ? "在服务能力范围内" : "超过当前最大借款额", fmt(c.proposed), within ? pill("未超服务能力", "ok") : pill("超出服务能力", "warn"));
      h += row("LVR", "首付 " + fmt(c.deposit) + "，占房价 " + pct(c.deposit / c.price * 100), pct(c.lvr * 100), lmi ? pill("LVR 高于 " + pct(c.lmiLvr * 100, 0) + "，可能需要 LMI", "warn") : pill("通常无需 LMI", ""));
    }
    h += "</div>";
    document.getElementById("resultTop").innerHTML = h;

    // breakdown
    var b = [];
    c.apps.forEach(function (a, i) {
      var who = form.mode === "joint" ? "申请人 " + (i + 1) : "申请人";
      b.push([who + " 应税收入（年，未折扣）", fmt(a.taxable, true)], [who + " 评估收入（年，折扣后）", fmt(a.assessed, true)],
        [who + " 所得税", fmt(a.tax, true)], [who + " Medicare levy", fmt(a.medicare, true)]);
      if (a.hecsAnnual > 0) b.push([who + " HECS/HELP（年）", fmt(a.hecsAnnual, true)]);
      b.push([who + " 评估税后月收入", fmt(a.netMonthlyAssessed, true)]);
    });
    b.push(["家庭税后月收入合计", fmt(c.netMonthly, true), 1], ["HEM 基准（月，估算）", fmt(c.hemUsed, true)], ["申报生活费（月）", fmt(c.declared, true)],
      ["采用生活费（月）", fmt(c.living, true), 1], ["其他住房贷款月供", fmt(c.homeRepay, true)], ["车贷 / 个人贷款月供", fmt(c.personalRepay, true)],
      ["信用卡评估月供", fmt(c.cardRepay, true)], ["HECS/HELP 月供合计", fmt(c.hecsRepay, true)], ["其他月供", fmt(c.otherRepay, true)],
      ["现有负债合计（月）", fmt(c.existing, true), 1], ["可用于新贷款的月结余", fmt(c.surplus, true), 2],
      ["最大借款额评估月供", fmt(c.pmtAssess, true)], ["最大借款额实际月供", fmt(c.pmtActual, true)], ["实际利率下月结余", fmt(c.surplusActual, true)]);
    document.getElementById("breakdown").innerHTML = "<table><thead><tr><th>项目</th><th>金额</th></tr></thead><tbody>" +
      b.map(function (r) { return "<tr" + (r[2] === 2 ? ' class="hl"' : r[2] === 1 ? ' class="sum"' : "") + "><td>" + esc(r[0]) + "</td><td>" + r[1] + "</td></tr>"; }).join("") + "</tbody></table>";

    // sensitivity
    var max = Math.max.apply(null, c.sensitivity.map(function (s) { return s.loan; }).concat([1]));
    var cur = R.parseNum(form.rate);
    document.getElementById("sens").innerHTML = '<p class="note">在目前缓冲、期限和还款方式不变时，最大借款额随实际利率的变化。</p><div class="tablewrap"><table><thead><tr><th>实际利率</th><th>评估利率</th><th>最大借款额</th><th></th><th>评估月供</th></tr></thead><tbody>' +
      c.sensitivity.map(function (s) {
        return "<tr" + (Math.abs(s.rate - cur) < 0.001 ? ' class="hl"' : "") + "><td>" + pct(s.rate) + "</td><td>" + pct(s.assessRate * 100) + "</td><td>" + fmt(s.loan) +
          '</td><td class="barcell"><div class="bar" style="width:' + Math.round(s.loan / max * 100) + '%"></div></td><td>' + fmt(s.pmtAssess, true) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function metric(l, v, d, cls) { return '<div class="metric ' + (cls || "") + '"><div class="v">' + esc(v) + '</div><div class="l">' + esc(l) + '</div><div class="d">' + esc(d) + "</div></div>"; }
  function pill(t, cls) { return '<span class="pill ' + cls + '">' + esc(t) + "</span>"; }
  function row(t, d, m, extra) { return '<div class="row"><div><div class="t">' + esc(t) + '</div><div class="dt">' + esc(d) + "</div>" + (extra || "") + '</div><div class="m">' + esc(m) + "</div></div>"; }

  syncInputs();
  render();
})();
