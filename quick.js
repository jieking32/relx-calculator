/* Relx 快捷版：把少量输入映射到完整版的表单（其余用默认值），再用同一个 engine.js 计算。 */
(function (root) {
  "use strict";
  var R = root.Relx;

  // q: { mode: "single"|"joint", dependants, inc1, inc2, loans, cards, rate }
  function toForm(q) {
    var f = R.defaultForm();
    f.mode = q.mode === "joint" ? "joint" : "single";
    f.dependants = q.dependants == null || q.dependants === "" ? "0" : String(q.dependants);
    f.apps[0].base = q.inc1 == null ? "" : String(q.inc1);
    f.apps[1].base = f.mode === "joint" && q.inc2 != null ? String(q.inc2) : "";
    f.otherRepay = q.loans == null ? "" : String(q.loans); // 现有贷款月供合计
    f.cardLimit = q.cards == null ? "" : String(q.cards);
    if (q.rate != null && String(q.rate).trim() !== "") f.rate = String(q.rate);
    return f;
  }

  function quickCompute(q) { return R.compute(toForm(q)); }

  root.RelxQuick = { toForm: toForm, compute: quickCompute };
  if (typeof module !== "undefined" && module.exports) module.exports = root.RelxQuick;

  if (typeof document === "undefined" || !document.getElementById("qMax")) return;

  var KEY = "relx.quick.v1";
  var st = { mode: "single", dependants: "0", inc1: "", inc2: "", loans: "", cards: "", rate: "" };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && typeof saved === "object") Object.keys(st).forEach(function (k) { if (typeof saved[k] === "string") st[k] = saved[k]; });
  } catch (e) {}

  var ids = { dependants: "qDep", inc1: "qInc1", inc2: "qInc2", loans: "qLoans", cards: "qCards", rate: "qRate" };
  function $(id) { return document.getElementById(id); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }

  function fmt(n, cents) {
    var sign = n < 0 ? "-" : "", a = Math.abs(n);
    var s = cents ? (Math.round(a * 100) / 100).toFixed(2) : String(Math.round(a));
    var p = s.split(".");
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return sign + "$" + p.join(".");
  }
  function pct(n) { return n.toFixed(2) + "%"; }

  function sync() {
    Object.keys(ids).forEach(function (k) { var el = $(ids[k]); if (document.activeElement !== el) el.value = st[k]; });
    document.querySelectorAll("[data-mode]").forEach(function (b) {
      var on = b.getAttribute("data-mode") === st.mode;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var joint = st.mode === "joint";
    $("qInc2Wrap").hidden = !joint;
    $("qInc1Lbl").textContent = joint ? "申请人 1 年收入（税前）" : "年收入（税前）";
  }

  function render() {
    var c = quickCompute(st);
    var hasIncome = c.householdGross > 0;
    $("qAssess").textContent = pct(c.assessRate * 100) + "（实际 " + pct(c.actualRate * 100) + " + 缓冲 " + pct(c.buffer * 100) + "）";
    $("qMax").textContent = fmt(c.maxLoan);
    $("qMaxD").textContent = c.surplus <= 0
      ? (hasIncome ? "按当前输入，评估利率下没有可贷结余。" : "填写年收入后即时显示。")
      : c.term + " 年本息 P&I，评估利率 " + pct(c.assessRate * 100);
    $("qPmt").textContent = fmt(c.pmtActual, true);
    $("qPmtD").textContent = pct(c.actualRate * 100);
    var dtiEl = $("qDti"), dtiD = $("qDtiD");
    dtiEl.parentNode.classList.remove("neg");
    if (hasIncome) {
      dtiEl.textContent = c.dti.toFixed(2) + " 倍";
      if (c.dti > c.dtiLimit) { dtiD.textContent = "高于 " + c.dtiLimit + " 倍"; dtiEl.parentNode.classList.add("neg"); }
      else dtiD.textContent = "不超过 " + c.dtiLimit + " 倍";
    } else { dtiEl.textContent = "—"; dtiD.textContent = ""; }
  }

  Object.keys(ids).forEach(function (k) {
    $(ids[k]).addEventListener("input", function (e) { st[k] = e.target.value; save(); render(); });
  });
  document.querySelectorAll("[data-mode]").forEach(function (b) {
    b.addEventListener("click", function () { st.mode = b.getAttribute("data-mode"); sync(); save(); render(); });
  });

  sync();
  render();
})(typeof window !== "undefined" ? window : globalThis);
