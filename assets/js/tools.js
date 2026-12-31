/* 월급 밖 연구소 — tools.js (계산기 3종 · 의존성 없음, 외부 요청 0)
   · 01 2027년 월급 실수령액 계산기
   · 02 월세 세액공제 예상 환급액 계산기
   · 03 신용·체크카드 황금비율 계산기
   모든 계산은 브라우저 안에서만 이뤄지며 입력값을 서버로 보내지 않습니다. */
(function () {
  "use strict";

  var MATH = window.MLAB_TOOLS = window.MLAB_TOOLS || {};

  /* ---------- 공용 헬퍼 ---------- */
  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }
  function fmtWon(n) { return Math.round(n).toLocaleString("ko-KR") + "원"; }
  function fmtNum(n) { return Math.round(n).toLocaleString("ko-KR"); }
  function parseAmount(str) {
    if (typeof str !== "string") return NaN;
    var digits = str.replace(/[^0-9]/g, "");
    if (!digits) return NaN;
    if (digits.length > 12) digits = digits.slice(0, 12);
    var v = parseInt(digits, 10);
    return isFinite(v) ? v : NaN;
  }
  function syncChips(container, activeValue) {
    if (!container) return;
    var chips = container.querySelectorAll(".chip");
    Array.prototype.forEach.call(chips, function (c) {
      var v = c.getAttribute("data-sal") || c.getAttribute("data-rent");
      c.classList.toggle("is-active", String(v) === String(activeValue));
    });
  }
  function formatOnBlur(el) {
    if (!el) return;
    el.addEventListener("blur", function () {
      var v = parseAmount(el.value);
      if (isFinite(v)) el.value = fmtNum(v);
    });
  }

  /* =====================================================================
     01. 2027년 월급 실수령액 계산기
     요율(2027): 국민연금 5.0%, 건강보험 3.595%, 장기요양 = 건강보험료×13.90%,
     고용보험(실업급여) 1.0% — 실업급여 2.0%(노사 각 1.0%)를 대통령령 제37053호
     (고용산재보험료징수법 시행령 제12조, 2026-12-31 공포·2027-01-01 시행)로 확정.
     보험료는 각각 10원 미만 절사.
     소득세: 근로소득공제 → 국민연금·건강·장기요양 소득공제(고용보험 제외)
     → 기본공제 1인당 150만 원 → 기본세율 → 근로소득세액공제 → 표준세액공제 13만 원
     → 지방소득세 10%. (연말정산 기준 간이 추정, 포스트 실수령액 표와 같은 산식)
     ===================================================================== */

  function laborDeduction(g) {
    if (g <= 5000000) return g * 0.7;
    if (g <= 15000000) return 3500000 + (g - 5000000) * 0.4;
    if (g <= 45000000) return 7500000 + (g - 15000000) * 0.15;
    if (g <= 100000000) return 12000000 + (g - 45000000) * 0.05;
    return 14750000 + (g - 100000000) * 0.02;
  }

  function santaekTax(base) {
    if (base <= 14000000) return base * 0.06;
    if (base <= 50000000) return base * 0.15 - 1260000;
    if (base <= 88000000) return base * 0.24 - 5760000;
    if (base <= 150000000) return base * 0.35 - 15440000;
    if (base <= 300000000) return base * 0.38 - 19940000;
    if (base <= 500000000) return base * 0.40 - 25940000;
    if (base <= 1000000000) return base * 0.42 - 35940000;
    return base * 0.45 - 65940000;
  }

  function calcSalary(monthly, dependents) {
    var m = Math.max(0, Math.round(monthly || 0));
    dependents = Math.max(0, Math.min(6, Math.round(dependents || 0)));

    /* 4대보험 (정수 연산으로 10원 미만 절사) */
    var pension = Math.floor(m * 5 / 1000) * 10;          /* 5.0% */
    var health = Math.floor(m * 3595 / 1000000) * 10;     /* 3.595% */
    var care = Math.floor(health * 139 / 10000) * 10;     /* 건강보험료 × 13.90% */
    var emp = Math.floor(m * 10 / 10000) * 10;            /* 1.0% (실업급여 2.0%의 근로자 몫) */
    var insTotal = pension + health + care + emp;

    /* 간이 소득세 (연말정산 기준) */
    var g = m * 12;
    var labor = laborDeduction(g);
    var insAnnual = (pension + health + care) * 12;
    var basic = 1500000 * (1 + dependents);
    var base = g - labor - insAnnual - basic;
    if (base < 0) base = 0;
    var san = Math.max(0, santaekTax(base));

    var rawCredit = san <= 1300000 ? san * 0.55 : 715000 + (san - 1300000) * 0.3;
    var cap;
    if (g <= 33000000) cap = 740000;
    else if (g <= 70000000) cap = Math.max(660000, 740000 - (g - 33000000) * 0.008);
    else if (g <= 120000000) cap = 500000;
    else cap = 200000;
    var credit = Math.floor(Math.min(rawCredit, cap) / 10) * 10;

    var annualTax = Math.max(0, san - credit - 130000);   /* 표준세액공제 13만 원 */
    var tax = Math.floor(annualTax / 12);                 /* 월 소득세 */
    var local = Math.floor(tax * 0.1);                    /* 지방소득세 10% */
    var taxTotal = tax + local;

    var totalDeduct = insTotal + taxTotal;
    var net = m - totalDeduct;

    return {
      monthly: m,
      pension: pension, health: health, care: care, emp: emp,
      insTotal: insTotal,
      tax: tax, local: local, taxTotal: taxTotal,
      totalDeduct: totalDeduct,
      net: net,
      netAnnual: net * 12,
      netRate: m > 0 ? net / m : 0,
      taxableBase: base, computedTax: san, credit: credit
    };
  }
  MATH.calcSalary = calcSalary;

  var salaryState = { mode: "monthly", monthly: 3000000 };

  function renderSalary() {
    var input = $("salInput");
    var dep = $("salDependents");
    if (!input) return;
    var raw = parseAmount(input.value);
    var monthly = salaryState.mode === "annual" ? Math.round(raw / 12) : raw;
    var dependents = dep ? parseInt(dep.value, 10) || 0 : 0;

    if (!isFinite(monthly) || monthly <= 0) {
      ["salNet", "salNetCell", "salSub", "salPension", "salHealth", "salCare", "salEmp",
        "salInsTotal", "salTax", "salLocal", "salTaxTotal", "salDeduct", "salGross"].forEach(function (id) {
        setText(id, "—");
      });
      return;
    }
    salaryState.monthly = monthly;
    var r = calcSalary(monthly, dependents);

    setText("salNet", fmtWon(r.net));
    setText("salNetCell", fmtWon(r.net));
    var grossLabel = salaryState.mode === "annual"
      ? "세전 연봉 " + fmtWon(r.monthly * 12) + "(월 환산 " + fmtWon(r.monthly) + ")의 "
      : "세전 " + fmtWon(r.monthly) + "의 ";
    setText("salSub", grossLabel + (r.netRate * 100).toFixed(1) + "% · 연 실수령액 " + fmtWon(r.netAnnual));
    setText("salPension", fmtWon(r.pension));
    setText("salHealth", fmtWon(r.health));
    setText("salCare", fmtWon(r.care));
    setText("salEmp", fmtWon(r.emp));
    setText("salInsTotal", fmtWon(r.insTotal));
    setText("salTax", fmtWon(r.tax));
    setText("salLocal", fmtWon(r.local));
    setText("salTaxTotal", fmtWon(r.taxTotal));
    setText("salDeduct", fmtWon(r.totalDeduct));
    setText("salGross", fmtWon(r.monthly));
    syncChips(document.querySelector('[aria-label="월급 빠른 선택"]'), salaryState.mode === "monthly" ? monthly : null);
  }

  function initSalary() {
    var form = $("salaryForm");
    if (!form) return;
    var input = $("salInput");
    var dep = $("salDependents");
    var btnM = $("salModeMonthly"), btnA = $("salModeAnnual");

    function setMode(mode) {
      if (mode === salaryState.mode) return;
      var raw = parseAmount(input.value);
      salaryState.mode = mode;
      if (isFinite(raw) && raw > 0) {
        var converted = mode === "annual" ? raw * 12 : Math.round(raw / 12);
        input.value = fmtNum(converted);
      }
      btnM.classList.toggle("is-active", mode === "monthly");
      btnA.classList.toggle("is-active", mode === "annual");
      btnM.setAttribute("aria-pressed", mode === "monthly" ? "true" : "false");
      btnA.setAttribute("aria-pressed", mode === "annual" ? "true" : "false");
      setText("salInputLabel", mode === "monthly" ? "세전 월급 (원)" : "세전 연봉 (원)");
      renderSalary();
    }

    btnM.addEventListener("click", function () { setMode("monthly"); });
    btnA.addEventListener("click", function () { setMode("annual"); });
    input.addEventListener("input", renderSalary);
    formatOnBlur(input);
    dep.addEventListener("change", renderSalary);
    form.addEventListener("submit", function (e) { e.preventDefault(); });

    Array.prototype.forEach.call(form.parentNode.querySelectorAll(".quick-row .chip"), function (chip) {
      chip.addEventListener("click", function () {
        var v = parseInt(chip.getAttribute("data-sal"), 10);
        input.value = fmtNum(salaryState.mode === "annual" ? v * 12 : v);
        renderSalary();
      });
    });
    renderSalary();
  }

  /* =====================================================================
     02. 월세 세액공제 예상 환급액 계산기
     · 2026년 귀속(2027년 1~2월 연말정산): 한도 1,000만 원, 17%(총급여 5,500만 이하)/15%(~8,000만)
     · 2027년 지급분(2028년 초): 한도 1,400만 원, 청년(만 15~34세)은 17% 특례
     · 총급여 8,000만 원 초과는 대상 아님
     ===================================================================== */

  function calcRent(salary, annualRent, year, isYouth) {
    salary = Math.max(0, Math.round(salary || 0));
    annualRent = Math.max(0, Math.round(annualRent || 0));
    year = year === 2027 ? 2027 : 2026;
    isYouth = !!isYouth;

    var cap = year === 2027 ? 14000000 : 10000000;
    var eligible = salary > 0 && salary <= 80000000;
    var ratePct = 0;
    var bracket = "총급여 8,000만 원 초과 — 대상 아님";
    if (eligible) {
      if (salary <= 55000000) {
        ratePct = 17;
        bracket = "5,500만 원 이하";
      } else if (year === 2027 && isYouth) {
        ratePct = 17;
        bracket = "5,500만 원 초과 ~ 8,000만 원 이하 · 청년 17% 특례";
      } else {
        ratePct = 15;
        bracket = "5,500만 원 초과 ~ 8,000만 원 이하";
      }
    }
    var applied = Math.min(annualRent, cap);
    var excess = Math.max(0, annualRent - cap);
    var refund = ratePct > 0 ? Math.round(applied * ratePct / 100) : 0;

    return {
      salary: salary, annualRent: annualRent, year: year, eligible: eligible,
      cap: cap, ratePct: ratePct, bracket: bracket,
      applied: applied, excess: excess, refund: refund,
      maxRefund: ratePct > 0 ? Math.round(cap * ratePct / 100) : 0
    };
  }
  MATH.calcRent = calcRent;

  var rentState = { year: 2026, youth: false };

  function renderRent() {
    var salEl = $("rentSalary"), rentEl = $("rentAnnual"), youthEl = $("rentYouth");
    if (!salEl) return;
    var salary = parseAmount(salEl.value);
    var rent = parseAmount(rentEl.value);
    var youth = !!(youthEl && youthEl.checked);
    rentState.youth = youth;

    if (!isFinite(salary) || salary <= 0 || !isFinite(rent) || rent <= 0) {
      ["rentRefund", "rentRefundCell", "rentSub", "rentBracket", "rentRate", "rentRent", "rentCap",
        "rentApplied", "rentExcess"].forEach(function (id) { setText(id, "—"); });
      updateRentChecklist();
      return;
    }
    var r = calcRent(salary, rent, rentState.year, youth);

    setText("rentBracket", r.bracket);
    setText("rentRate", r.ratePct > 0 ? r.ratePct + "%" : "대상 아님");
    setText("rentRent", fmtWon(r.annualRent));
    setText("rentCap", fmtWon(r.cap));
    setText("rentCapNote", r.year === 2027 ? "2027년 지급분 한도" : "2026년 귀속 한도");
    setText("rentApplied", fmtWon(r.eligible ? r.applied : 0));
    setText("rentExcess", fmtWon(r.eligible ? r.excess : r.annualRent));
    setText("rentRefund", r.eligible ? fmtWon(r.refund) : "0원");
    setText("rentRefundCell", r.eligible ? fmtWon(r.refund) : "0원");

    if (!r.eligible) {
      setText("rentSub", "총급여 8,000만 원 초과 — 월세 세액공제 대상이 아닙니다.");
    } else {
      var sub = "총급여 " + r.bracket + " · 공제율 " + r.ratePct + "% · 한도 " + fmtNum(r.cap) + "원";
      if (r.ratePct > 0 && r.annualRent > r.cap) sub += " · 한도 초과분 " + fmtWon(r.excess) + " 제외";
      setText("rentSub", sub);
    }
    updateRentChecklist();
  }

  function updateRentChecklist() {
    var checks = document.querySelectorAll(".rent-check");
    if (!checks.length) return;
    var total = checks.length, done = 0;
    Array.prototype.forEach.call(checks, function (c) { if (c.checked) done += 1; });
    var status = $("rentCheckStatus");
    if (!status) return;

    var salary = parseAmount(($("rentSalary") || {}).value || "");
    var eligible = isFinite(salary) && salary > 0 && salary <= 80000000;
    var refundEl = $("rentRefund");
    var refundText = refundEl ? refundEl.textContent : "";

    status.classList.remove("is-ok", "is-warn");
    if (!eligible) {
      status.classList.add("is-warn");
      status.textContent = "총급여 8,000만 원을 넘어 대상이 아닙니다. 총급여 8,000만 원 이하라야 자격 체크리스트를 따져 볼 수 있습니다.";
    } else if (done === total) {
      status.classList.add("is-ok");
      status.textContent = "체크리스트 6가지 모두 충족 — 예상 세액공제 " + refundText + " (결정세액 한도 내에서 환급).";
    } else {
      status.classList.add("is-warn");
      status.textContent = "6가지 중 " + done + "개 확인 · 아직 확인하지 않았거나 충족하지 못한 항목이 " + (total - done) + "개 있습니다. 6가지를 모두 충족해야 받을 수 있습니다.";
    }
  }

  function initRent() {
    var form = $("rentForm");
    if (!form) return;
    var btn26 = $("rentMode2026"), btn27 = $("rentMode2027");
    var youthWrap = $("rentYouthWrap"), youthEl = $("rentYouth");
    var salEl = $("rentSalary"), rentEl = $("rentAnnual");

    function setYear(year) {
      rentState.year = year;
      btn26.classList.toggle("is-active", year === 2026);
      btn27.classList.toggle("is-active", year === 2027);
      btn26.setAttribute("aria-pressed", year === 2026 ? "true" : "false");
      btn27.setAttribute("aria-pressed", year === 2027 ? "true" : "false");
      if (youthWrap) youthWrap.hidden = year !== 2027;
      renderRent();
    }
    btn26.addEventListener("click", function () { setYear(2026); });
    btn27.addEventListener("click", function () { setYear(2027); });
    if (youthEl) youthEl.addEventListener("change", renderRent);
    salEl.addEventListener("input", renderRent);
    rentEl.addEventListener("input", renderRent);
    formatOnBlur(salEl);
    formatOnBlur(rentEl);
    form.addEventListener("submit", function (e) { e.preventDefault(); });

    Array.prototype.forEach.call(form.querySelectorAll(".quick-row .chip"), function (chip) {
      chip.addEventListener("click", function () {
        rentEl.value = fmtNum(parseInt(chip.getAttribute("data-rent"), 10));
        renderRent();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll(".rent-check"), function (c) {
      c.addEventListener("change", updateRentChecklist);
    });
    setYear(2026);
  }

  /* =====================================================================
     03. 신용·체크카드 황금비율 계산기 (2027년 사용분 · 2028년 초 연말정산)
     공제율: 신용 15%, 체크·현금 30%, 전통시장 40%, 문화체육 30%.
     최저사용금액 = 총급여×25%. 차감 순서: 신용 → (체크·현금 + 문화체육) → 전통시장.
     기본한도: 7,000만 이하 300만(자녀 1명 350만·2명+ 400만) / 초과 250만(275만·300만)
     추가공제: 전통시장·문화체육 공제액과 추가한도(200만 / 100만) 중 작은 금액
     ===================================================================== */

  function calcCard(salary, spend, traditional, culture, children) {
    salary = Math.max(0, Math.round(salary || 0));
    spend = Math.max(0, Math.round(spend || 0));
    traditional = Math.max(0, Math.round(traditional || 0));
    culture = Math.max(0, Math.round(culture || 0));
    children = Math.max(0, Math.min(2, Math.round(children || 0)));

    var T = salary * 0.25;
    var baseLimit, extraLimit, limitNote;
    if (salary <= 70000000) {
      baseLimit = children === 0 ? 3000000 : children === 1 ? 3500000 : 4000000;
      extraLimit = 2000000;
    } else {
      baseLimit = children === 0 ? 2500000 : children === 1 ? 2750000 : 3000000;
      extraLimit = 1000000;
    }
    limitNote = salary <= 70000000 ? "총급여 7,000만 원 이하" : "총급여 7,000만 원 초과";

    var P = Math.min(traditional, spend);
    var M = Math.min(culture, Math.max(0, spend - P));
    var R = spend - P - M;

    function deduct(C, D) {
      var sum = 0.15 * C + 0.30 * D + 0.30 * M + 0.40 * P;
      var excl;
      if (T <= C) excl = 0.15 * T;
      else if (T <= C + D + M) excl = 0.15 * C + 0.30 * (T - C);
      else if (T <= C + D + M + P) excl = 0.15 * C + 0.30 * (D + M) + 0.40 * (T - C - D - M);
      else excl = sum;
      var baseDed = Math.max(0, sum - excl);
      var general = Math.min(baseDed, baseLimit);
      var extraTarget = 0.40 * P + 0.30 * M;
      var over = Math.max(0, baseDed - baseLimit);
      var extra = Math.min(over, extraTarget, extraLimit);
      return { sum: sum, excl: excl, baseDed: baseDed, general: general, extra: extra, total: general + extra };
    }

    var below = spend <= T || spend === 0;
    var C, D, best, allCredit;
    if (below) {
      C = 0;
      D = R;
      best = { sum: 0, excl: 0, baseDed: 0, general: 0, extra: 0, total: 0 };
      allCredit = { total: 0 };
    } else {
      C = Math.min(T, R);
      D = R - C;
      best = deduct(C, D);
      allCredit = deduct(R, 0);
    }

    return {
      salary: salary, spend: spend, threshold: T,
      baseLimit: baseLimit, extraLimit: extraLimit, limitNote: limitNote,
      P: P, M: M, R: R,
      allocCredit: C, allocCheck: D, allocTrad: P, allocCulture: M,
      below: below, shortfall: Math.max(0, T - spend),
      sums: best, allCreditTotal: allCredit.total,
      total: best.total, diff: best.total - allCredit.total
    };
  }
  MATH.calcCard = calcCard;

  function renderCard() {
    var salEl = $("cardSalary"), spendEl = $("cardSpend");
    if (!salEl) return;
    var salary = parseAmount(salEl.value);
    var spend = parseAmount(spendEl.value);
    var tra = parseAmount($("cardTraditional").value);
    var cul = parseAmount($("cardCulture").value);
    var children = parseInt($("cardChildren").value, 10) || 0;
    if (!isFinite(tra)) tra = 0;
    if (!isFinite(cul)) cul = 0;

    if (!isFinite(salary) || salary <= 0 || !isFinite(spend) || spend <= 0) {
      ["cardTotal", "cardTotalCell", "cardSub", "cardSalaryOut", "cardThreshold", "cardSpendOut",
        "cardBaseLimit", "cardExtraLimit", "cardBaseDed", "cardGeneral", "cardExtra",
        "cardAllocCredit", "cardAllocCheck", "cardAllocTrad", "cardAllocCulture"].forEach(function (id) {
        setText(id, "—");
      });
      setText("cardCompare", "총급여와 연간 총지출을 입력하면 추천 배분과 전부 신용카드일 때를 비교해 드립니다.");
      var msgEl = $("cardMessage");
      if (msgEl) msgEl.hidden = true;
      return;
    }

    var r = calcCard(salary, spend, tra, cul, children);

    setText("cardTotal", fmtWon(r.total));
    setText("cardTotalCell", fmtWon(r.total));
    setText("cardSalaryOut", fmtWon(r.salary));
    setText("cardThreshold", fmtWon(r.threshold));
    setText("cardSpendOut", fmtWon(r.spend));
    setText("cardBaseLimit", fmtWon(r.baseLimit));
    setText("cardExtraLimit", fmtWon(r.extraLimit));
    var limitRow = $("cardBaseLimit");
    if (limitRow && limitRow.nextElementSibling) {
      limitRow.nextElementSibling.textContent = r.limitNote + " · 자녀 " + (children === 0 ? "없음" : children === 1 ? "1명" : "2명 이상");
    }
    setText("cardBaseDed", fmtWon(r.sums.baseDed));
    setText("cardGeneral", fmtWon(r.sums.general));
    setText("cardExtra", fmtWon(r.sums.extra));
    setText("cardAllocCredit", fmtWon(r.allocCredit));
    setText("cardAllocCheck", fmtWon(r.allocCheck));
    setText("cardAllocTrad", fmtWon(r.allocTrad));
    setText("cardAllocCulture", fmtWon(r.allocCulture));

    var msgEl = $("cardMessage");
    if (r.below) {
      setText("cardSub", "최저사용금액 " + fmtWon(r.threshold) + " 미달 — 아직 공제가 시작되지 않습니다");
      setText("cardCompare",
        "총급여의 25%(" + fmtWon(r.threshold) + ")를 넘어야 공제가 시작됩니다. 지금 " + fmtWon(r.spend) +
        "을 쓰면 " + fmtWon(r.shortfall) + "이 부족합니다. 문턱을 넘긴 지출은 체크카드·현금영수증(30%)으로 쓰는 것이 유리합니다.");
      if (msgEl) {
        msgEl.hidden = false;
        msgEl.textContent = "문턱 미달: 최저사용금액 " + fmtWon(r.threshold) + "까지 " + fmtWon(r.shortfall) + " 부족 (1원 이상 초과해야 공제 시작)";
      }
    } else {
      var sub = "최저사용금액 " + fmtNum(r.threshold) + "원 초과 · 기본한도 " + fmtNum(r.baseLimit) + "원";
      sub += r.sums.extra > 0 ? " + 추가공제 " + fmtNum(r.sums.extra) + "원" : " (추가공제 없음)";
      setText("cardSub", sub);
      if (r.diff > 0) {
        setText("cardCompare", "같은 지출을 전부 신용카드로 썼다면 " + fmtWon(r.allCreditTotal) + " — 추천 배분으로 " + fmtWon(r.diff) + "을 더 돌려받습니다.");
      } else if (r.diff === 0) {
        setText("cardCompare", "전부 신용카드로 써도 " + fmtWon(r.allCreditTotal) + "으로 같습니다(이미 기본한도 상한에 도달).");
      } else {
        setText("cardCompare", "전부 신용카드로 쓴 경우 " + fmtWon(r.allCreditTotal) + " · 추천 배분 " + fmtWon(r.total) + ".");
      }
      if (msgEl) {
        msgEl.hidden = false;
        var tips = [];
        if (r.allocCredit > 0) tips.push("문턱 " + fmtWon(r.threshold) + "까지는 신용카드, 그 뒤 " + fmtWon(r.allocCheck) + "은 체크카드·현금영수증(30%)");
        else tips.push("이미 총지출이 문턱을 넘어 체크카드·현금영수증(30%)이 유리합니다");
        if (r.sums.extra > 0) tips.push("전통시장·문화체육 추가공제 " + fmtWon(r.sums.extra) + " 반영");
        msgEl.textContent = tips.join(" · ");
      }
    }
  }

  function initCard() {
    var form = $("cardForm");
    if (!form) return;
    ["cardSalary", "cardSpend", "cardTraditional", "cardCulture"].forEach(function (id) {
      var el = $(id);
      if (el) {
        el.addEventListener("input", renderCard);
        formatOnBlur(el);
      }
    });
    var ch = $("cardChildren");
    if (ch) ch.addEventListener("change", renderCard);
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    renderCard();
  }

  /* ---------- 부팅 ---------- */
  function boot() {
    initSalary();
    initRent();
    initCard();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
