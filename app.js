/* =========================================================================
   مرجع الكهرباء — منطق التطبيق
   ========================================================================= */
(function () {
  'use strict';
  var D = window.DATA;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- الحالة ---------- */
  var S = {
    loadUnit: 'A', loadType: 'light', phases: '1', voltage: '220',
    cableType: 'multi', insulation: 'pvc', material: 'cu',
    vdrop: '3',
    tIns: 'pvc', tLoad: '3', tMat: 'cu',
    pCat: 'all', pBrand: 'all'
  };

  var STD_BREAKERS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 500, 630];

  var METHOD_LABEL = {
    A1: 'A1', A2: 'A2', B1: 'B1', B2: 'B2', C: 'C',
    D1: 'D1', D2: 'D2', E: 'E', F: 'F', G: 'G'
  };

  /* ---------- أدوات ---------- */
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function fmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    d = (d === undefined) ? 1 : d;
    return Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function fmtInt(n) { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 }); }

  // رقم + وحدة بشكل آمن مع الاتجاه (الرقم يمين، الوحدة شماله)
  function vu(numText, unit) {
    return '<span class="vu"><bdi dir="ltr">' + numText + '</bdi>' +
      (unit ? '<span class="un">' + unit + '</span>' : '') + '</span>';
  }
  function bdi(t) { return '<bdi dir="ltr">' + t + '</bdi>'; }

  /* ---------- التبويبات ---------- */
  $$('.tabbar button').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('.tabbar button').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      $$('.tab-panel').forEach(function (p) { p.classList.remove('active'); });
      var el = document.getElementById('tab-' + b.dataset.tab);
      if (el) el.classList.add('active');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  /* ---------- أزرار المجموعات ---------- */
  $$('.seg[data-group]').forEach(function (seg) {
    var g = seg.dataset.group;
    $$('button', seg).forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('button', seg).forEach(function (x) { x.classList.remove('on'); });
        btn.classList.add('on');
        S[g] = btn.dataset.v;
        onSegChange(g);
      });
    });
  });

  function onSegChange(g) {
    if (g === 'loadType') updateLoadHint();
    if (g === 'tIns' || g === 'tLoad' || g === 'tMat') renderAmpTable();
    if (g === 'pCat' || g === 'pBrand') renderPrices();
  }

  function updateLoadHint() {
    var f = designFactor();
    var names = { light: 'إضاءة', motor: 'محرك', board: 'لوحة/مخارج' };
    var why = { light: 'حمل مقاوم مستمر', motor: 'تعويض تيار البدء', board: 'حمل مخارج متنوع' };
    $('#loadTypeHint').textContent = names[S.loadType] + ': معامل تصميم ' + f.toFixed(2) + ' — ' + why[S.loadType];
  }

  function designFactor() {
    if (S.loadType === 'motor') return 1.25;
    return 1.0;
  }

  /* ---------- طريقة التركيب الفعلية ---------- */
  function actualMethod() {
    var m = $('#install').value;
    if (S.cableType === 'single') {
      var map = { A2: 'A1', B2: 'B1', C: 'C', D1: 'D1', D2: 'D2', E: 'F' };
      return map[m] || m;
    }
    return m;
  }

  /* ---------- الحساب ---------- */
  function designCurrent() {
    var v = num($('#loadValue').value);
    var V = num(S.voltage);
    var pf = Math.min(1, Math.max(0.5, num($('#pf').value) || 0.9));
    var I;
    if (S.loadUnit === 'A') I = v;
    else if (S.loadUnit === 'kW') I = (S.phases === '3') ? (v * 1000) / (Math.sqrt(3) * V * pf) : (v * 1000) / (V * pf);
    else I = (S.phases === '3') ? (v * 1000) / (Math.sqrt(3) * V) : (v * 1000) / V;
    return { I: I, pf: pf };
  }

  var RHO = { cu: 0.017241, al: 0.028264 };   // Ω·mm²/m عند 20°م (IEC 60228)
  var ALPHA = { cu: 0.00393, al: 0.00403 };   // 1/K
  var X_PER_M = 0.00008;                       // Ω/م — تفاعل تقريبي للكابلات

  function voltageDrop(size, I, L, pf) {
    var T = (S.insulation === 'xlpe') ? 90 : 70;
    var rho = RHO[S.material] * (1 + ALPHA[S.material] * (T - 20));
    var R = rho / size;
    var sinp = Math.sqrt(Math.max(0, 1 - pf * pf));
    var k = (S.phases === '3') ? Math.sqrt(3) : 2;
    var dU = k * I * L * (R * pf + X_PER_M * sinp);
    var V = num(S.voltage);
    return { volts: dU, pct: (dU / V) * 100, R: R };
  }

  function compute() {
    var dc = designCurrent();
    var Ib = dc.I * designFactor();
    var L = num($('#length').value) || 1;
    var amb = num($('#ambient').value);
    var circuits = Math.max(1, Math.min(9, num($('#circuits').value) || 1));
    var arr = $('#arrangement').value;
    var method = actualMethod();
    var loaded = (S.phases === '3') ? '3' : '2';

    var out = { Ib: dc.I, IbDesign: Ib, pf: dc.pf, L: L, method: method, loaded: loaded, warnings: [] };

    var kt = D.tempFactor(S.insulation, amb);
    if (kt === null) {
      out.error = 'درجة حرارة الجو ' + amb + '°م خارج نطاق الجدول B.52.14. خد المعامل من الكود مباشرة.';
      return out;
    }
    var kg = 1, kgNote = null;
    var buried = (method === 'D1' || method === 'D2');
    if (buried) {
      if (circuits > 1) kgNote = 'الكابل مدفون وأكتر من دائرة في نفس المسار: معامل التجميع بيتاخد من B.52.18/B.52.20 وليس مدرج هنا — الحساب دلوقتي على معامل 1.00.';
      kg = 1;
    } else {
      kg = D.groupFactor(parseInt(arr, 10), circuits);
    }
    out.kt = kt; out.kg = kg; out.k = kt * kg; out.kgNote = kgNote; out.circuits = circuits;

    var sizes = D.sizesFor(S.insulation, loaded, S.material, method);
    if (!sizes.length) {
      out.error = 'مفيش جدول لهذه الحالة في المرجع (المقطع غير مدرج لطريقة التركيب دي).';
      return out;
    }

    var limit = num(S.vdrop) || 3;
    var chosen = null, tried = [];
    for (var i = 0; i < sizes.length; i++) {
      var size = sizes[i];
      var itab = D.ampacity(S.insulation, loaded, S.material, method, size);
      if (itab === null) continue;
      var Iz = itab * out.k;
      var In = null;
      for (var j = 0; j < STD_BREAKERS.length; j++) { if (STD_BREAKERS[j] >= Ib) { In = STD_BREAKERS[j]; break; } }
      if (In === null) { out.error = 'تيار التصميم أكبر من أكبر قاطع في القائمة (' + STD_BREAKERS[STD_BREAKERS.length - 1] + ' أمبير).'; return out; }
      var vd = voltageDrop(size, Ib, L, dc.pf);
      var reason = (Iz < In) ? 'amp' : (vd.pct > limit ? 'vd' : null);
      tried.push({ size: size, Iz: Iz, In: In, vd: vd, reason: reason });
      if (!reason) { chosen = { size: size, itab: itab, Iz: Iz, In: In, vd: vd }; break; }
    }

    if (!chosen) {
      var last = tried[tried.length - 1];
      out.error = 'أكبر مقطع في الجدول (' + last.size + ' مم²) مش كافي للشروط: تيار التصميم ' +
        fmt(Ib, 0) + ' أمبير أو هبوط الجهد أعلى من ' + limit + '%. راجع طريقة التركيب أو قسّم الحمل.';
      out.tried = tried;
      return out;
    }
    out.chosen = chosen;
    out.tried = tried;
    return out;
  }

  /* ---------- عرض النتيجة ---------- */
  function renderResult() {
    var r = compute();
    var box = $('#result');
    box.hidden = false;

    if (r.error) {
      box.innerHTML = '<div class="res-top"><p class="k">النتيجة</p><p class="res-big" style="font-size:17px;color:var(--err)">مش قادر أحدد مقطع</p></div>' +
        '<div class="res-body"><span class="pill err">تحتاج مراجعة</span><ul><li>' + r.error + '</li></ul></div>';
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    var c = r.chosen;
    var limit = num(S.vdrop) || 3;
    var vdOK = c.vd.pct <= limit;
    var insulationAr = S.insulation === 'xlpe' ? 'XLPE' : 'PVC';
    var matAr = S.material === 'al' ? 'ألومنيوم' : 'نحاس';
    var construction = S.cableType === 'single' ? 'أسلاك مفردة' : 'كابل متعدد';

    var head =
      '<div class="res-top">' +
        '<p class="k">مقطع الكابل المناسب</p>' +
        '<p class="res-big">' + vu(c.size, 'مم²') + '</p>' +
        '<p class="res-sub">' + construction + ' ' + matAr + ' — عزل ' + bdi(insulationAr) + ' — طريقة ' + bdi(r.method) + '</p>' +
      '</div>' +
      '<div class="grid2">' +
        '<div><p class="k">تيار التصميم</p><p class="v">' + vu(fmt(r.IbDesign, 0), 'أمبير') + '</p></div>' +
        '<div><p class="k">أمبيرية الكابل بعد التصحيح</p><p class="v">' + vu(fmt(c.Iz, 0), 'أمبير') + '</p></div>' +
        '<div><p class="k">القاطع المقترح</p><p class="v">' + vu(c.In, 'أمبير') + '</p></div>' +
        '<div><p class="k">هبوط الجهد</p><p class="v" style="color:' + (vdOK ? 'var(--ok)' : 'var(--err)') + '">' + vu(fmt(c.vd.pct, 2), '%') + '</p></div>' +
        '<div><p class="k">الفقد بالفولت</p><p class="v">' + vu(fmt(c.vd.volts, 1), 'فولت') + '</p></div>' +
        '<div><p class="k">معامل التصحيح الكلي</p><p class="v">' + vu(fmt(r.k, 2), '') + '</p></div>' +
      '</div>';

    var notes = [];
    var cores = (S.phases === '3') ? 4 : 3;
    var designation = (S.cableType === 'single')
      ? (S.phases === '3' ? '3 أسلاك ' + c.size + ' مم² + أرضي' : 'سلكان ' + c.size + ' مم² + أرضي')
      : (cores + '×' + c.size + ' مم²' + (S.phases === '3' ? ' (3 فاز + نيوترال)' : ' (فاز + نيوترال)') + ' + أرضي');
    notes.push('الشكل العملي للطلب: ' + designation + '.');
    var pe = (c.size <= 16) ? c.size : (c.size <= 35 ? 16 : c.size / 2);
    notes.push('مقطع الأرضي حسب IEC 60364-5-54 (جدول 54.2): ' + vu(pe, 'مم²') + ' — نفس المقطع حتى 16، و16 للمقاطع 16–35، ونصف المقطع فوق 35.');
    notes.push('أمبيرية الجدول للمقطع ' + c.size + ' مم² = ' + c.itab + ' أمبير × معامل ' + fmt(r.k, 2) + ' = ' + fmt(c.Iz, 1) + ' أمبير.');
    notes.push('الشرط: تيار التصميم (' + fmt(r.IbDesign, 1) + 'A) ≤ القاطع (' + c.In + 'A) ≤ أمبيرية الكابل (' + fmt(c.Iz, 1) + 'A).');
    if (S.loadType === 'motor') notes.push('محرك: تيار التصميم = التيار × 1.25 لتعويض تيار البدء. استخدم منحنى C أو D حسب طبيعة البدء.');
    if (r.kt !== 1) notes.push('معامل الحرارة عند ' + num($('#ambient').value) + '°م = ' + fmt(r.kt, 2) + '.');
    if (r.kg !== 1) notes.push('معامل التجميع لـ ' + r.circuits + ' دوائر = ' + fmt(r.kg, 2) + '.');
    if (r.kgNote) notes.push(r.kgNote);
    if (r.method === 'F') notes.push('أسلاك مفردة في الهواء: الجدول المستخدم عمود F (ثلاثة أسلاك متلامسة / ضفيرة). لو مسافة بين الأسلاك استخدم عمود G.');
    if (S.material === 'al') notes.push('ألومنيوم: تأكد من أطراف التوصيل المناسبة للألومنيوم ومن عزم الربط.');
    if (S.cableType === 'single' && (r.method === 'D1' || r.method === 'D2')) {
      notes.push('تنبيه: قيم D1 و D2 في الجدول المدرج لكابل متعدد الأوجه. للأسلاك المفردة المدفونة القيم مختلفة — خدها من الكود مباشرة.');
    }
    notes.push('هبوط الجهد محسوب بمقاومة الموصل عند ' + ((S.insulation === 'xlpe') ? 90 : 70) + '°م ومعامل قدرة ' + fmt(r.pf, 2) + '.');

    var prev = r.tried.length > 1 ? r.tried[r.tried.length - 2] : null;
    if (prev && prev.reason === 'amp') {
      notes.push('المقطع ' + vu(prev.size, 'مم²') + ' استُبعد لأن أمبيريته بعد التصحيح ' + fmt(prev.Iz, 1) +
        ' أمبير أقل من القاطع ' + prev.In + ' أمبير — عشان كده اترقّى للمقطع اللي فوقه.');
    } else if (prev && prev.reason === 'vd') {
      notes.push('المقطع ' + vu(prev.size, 'مم²') + ' كان أمبيريته كافية (' + fmt(prev.Iz, 1) +
        ' أمبير) لكن هبوط الجهد كان ' + fmt(prev.vd.pct, 2) + '% أعلى من الحد ' + limit + '% — عشان كده اترقّى.');
    }

    var body = '<div class="res-body"><span class="pill ' + (vdOK ? 'ok' : 'warn') + '">' +
      (vdOK ? 'داخل الحد المسموح' : 'هبوط الجهد أعلى من الحد') + '</span><ul>' +
      notes.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul></div>';

    var strip = priceStrip(c.size, r);
    box.innerHTML = head + body + strip;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- تقدير السعر ---------- */
  function findPrice(size, isSingle, cores) {
    var target = (isSingle ? '1×' : '×') + size;
    var best = null;
    D.prices.forEach(function (p) {
      if (p.cat !== 'cable' || p.price === null) return;
      var n = p.name.replace(/\s+/g, '');
      if (isSingle) {
        if (n.indexOf('1×' + size + 'مم') > -1) best = best || p;
      } else {
        if (n.indexOf(cores + '×' + size + 'مم') > -1) best = best || p;
      }
    });
    return best;
  }

  function priceStrip(size, r) {
    var isSingle = S.cableType === 'single';
    var cores = (S.phases === '3') ? 4 : 3;
    var p = findPrice(size, isSingle, cores);
    if (!p) {
      return '<div class="price-strip"><div><b>السعر</b> <span>مفيش سعر مسجّل للمقطع ده — شوف تبويب الأسعار أو اطلب عرض سعر.</span></div></div>';
    }
    var total = p.price * r.L;
    return '<div class="price-strip"><div><b>' + fmt(p.price, 2) + ' ج.م/' + p.unit + '</b><br>' +
      '<span>' + p.name + ' — تقدير ' + fmtInt(r.L) + ' م = ' + fmtInt(total) + ' ج.م · مصدر ' + p.source + ' · ' + p.date + '</span></div></div>';
  }

  /* ---------- الجداول ---------- */
  function renderAmpTable() {
    var ins = S.tIns, load = S.tLoad, mat = S.tMat;
    var methods = ['A1', 'A2', 'B1', 'B2', 'C', 'D1', 'D2', 'E', 'F', 'G'];
    var rows = D.rows[ins + '-' + load + '-' + mat] || [];
    var used = methods.filter(function (m) {
      return rows.some(function (r) {
        var i = methods.indexOf(m) + 1;
        return typeof r[i] === 'number';
      });
    });
    var html = '<thead><tr><th>مم<sup>2</sup></th>' + used.map(function (m) { return '<th>' + METHOD_LABEL[m] + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      html += '<tr><td>' + r[0] + '</td>' + used.map(function (m) {
        var v = r[methods.indexOf(m) + 1];
        return '<td>' + (typeof v === 'number' ? v : '—') + '</td>';
      }).join('') + '</tr>';
    });
    html += '</tbody>';
    $('#ampTable').innerHTML = html;

    var base = { pvc: { '2': 'B.52.2', '3': 'B.52.4' }, xlpe: { '2': 'B.52.3', '3': 'B.52.5' } };
    var air = { pvc: { cu: 'B.52.10', al: 'B.52.11' }, xlpe: { cu: 'B.52.12', al: 'B.52.13' } };
    var loadAr = load === '3' ? 'ثلاثة موصلات محمّلة' : 'موصلان محمّلان';
    $('#tableRef').innerHTML = 'الجدول ' + bdi(base[ins][load]) + ' — عزل ' + bdi(ins === 'pvc' ? 'PVC' : 'XLPE') + '، ' + loadAr + '، ' +
      (mat === 'cu' ? 'نحاس' : 'ألومنيوم') + '. أعمدة ' + bdi('E/F/G') + ' من الجدول ' + bdi(air[ins][mat]) +
      '. المصدر: ' + bdi('IEC 60364-5-52') + ' الملحق B.';
  }

  function renderFactors() {
    var temps = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80];
    var t = '<thead><tr><th>مئوية</th><th>' + bdi('PVC') + '</th><th>' + bdi('XLPE') + '</th></tr></thead><tbody>';
    temps.forEach(function (c) {
      function f(arr) { for (var i = 0; i < arr.length; i++) if (arr[i][0] === c) return arr[i][1].toFixed(2); return '—'; }
      t += '<tr><td>' + c + '</td><td>' + f(D.tempAir.pvc) + '</td><td>' + f(D.tempAir.xlpe) + '</td></tr>';
    });
    $('#tempTable').innerHTML = t + '</tbody>';

    var names = { 2: 'حائط/صينية مصمتة', 3: 'سقف خشبي', 4: 'صينية مثقبة', 5: 'سلم/كلابات' };
    var g = '<thead><tr><th>عدد الدوائر</th>' + D.groupCounts.map(function (n) { return '<th>' + n + '</th>'; }).join('') + '</tr></thead><tbody>';
    [2, 3, 4, 5].forEach(function (k) {
      g += '<tr><td>' + names[k] + '</td>' + D.groupAir[k].map(function (v) { return '<td>' + v.toFixed(2) + '</td>'; }).join('') + '</tr>';
    });
    $('#groupTable').innerHTML = g + '</tbody>';
  }

  /* ---------- الأسعار ---------- */
  function renderBrandChips() {
    var brands = [];
    D.prices.forEach(function (p) { if (brands.indexOf(p.brand) < 0) brands.push(p.brand); });
    var box = $('#brandChips');
    box.innerHTML = '<button type="button" class="chip on" data-b="all">كل البراندات</button>' +
      brands.map(function (b) { return '<button type="button" class="chip" data-b="' + b + '">' + b + '</button>'; }).join('');
    $$('.chip', box).forEach(function (c) {
      c.addEventListener('click', function () {
        $$('.chip', box).forEach(function (x) { x.classList.remove('on'); });
        c.classList.add('on');
        S.pBrand = c.dataset.b;
        renderPrices();
      });
    });
  }

  function renderPrices() {
    var list = D.prices.filter(function (p) {
      if (S.pCat !== 'all' && p.cat !== S.pCat) return false;
      if (S.pBrand !== 'all' && p.brand !== S.pBrand) return false;
      return true;
    });
    if (!list.length) { $('#priceList').innerHTML = '<div class="card note">مفيش أسعار مطابقة للفلتر ده.</div>'; return; }
    $('#priceList').innerHTML = list.map(function (p) {
      var na = (p.price === null);
      var priceHtml = na
        ? '<div class="pr">' + p.basis + '</div>'
        : '<div class="pr">' + vu(fmt(p.price, 2), 'ج.م/' + p.unit) + '</div>';
      return '<div class="p-row' + (na ? ' na' : '') + '">' +
        '<div class="top"><div><span class="br">' + p.brand + '</span><div class="nm">' + p.name + '</div></div>' + priceHtml + '</div>' +
        '<div class="meta">' +
          (p.basis && !na ? p.basis + '<br>' : '') +
          'المصدر: ' + (p.url ? '<a href="' + p.url + '" target="_blank" rel="noopener">' + p.source + '</a>' : p.source) +
          ' · تاريخ القراءة: ' + bdi(p.date) +
          (p.ref ? ' · ' + p.ref : '') +
        '</div></div>';
    }).join('');
  }

  /* ---------- معلومات ---------- */
  function renderAbout() {
    $('#srcList').innerHTML = D.sources.map(function (s) {
      return '<li><b>' + s.t + '</b><span>' + s.d + '</span>' +
        (s.u ? '<a href="' + s.u + '" target="_blank" rel="noopener">' + s.u + '</a>' : '') + '</li>';
    }).join('');
    $('#ver').textContent = D.version + ' (' + D.built + ')';
  }

  /* ---------- الشبكة / أوفلاين ---------- */
  function netBadge() {
    var b = $('#netBadge');
    if (navigator.onLine) { b.textContent = 'متصل'; b.classList.add('live'); }
    else { b.textContent = 'أوفلاين'; b.classList.remove('live'); }
  }
  window.addEventListener('online', netBadge);
  window.addEventListener('offline', netBadge);

  /* ---------- الإقلاع ---------- */
  function init() {
    $('#calcForm').addEventListener('submit', function (e) { e.preventDefault(); renderResult(); });
    $('#install').addEventListener('change', function () {
      $('#arrField').hidden = (this.value === 'D1' || this.value === 'D2');
    });
    $('#circuits').addEventListener('input', function () {
      $('#arrField').hidden = (num(this.value) <= 1) || ($('#install').value === 'D1' || $('#install').value === 'D2');
    });

    updateLoadHint();
    renderAmpTable();
    renderFactors();
    renderBrandChips();
    renderPrices();
    renderAbout();
    netBadge();

    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
