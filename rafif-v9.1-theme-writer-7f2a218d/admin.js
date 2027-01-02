/* ==========================================================
   رفيف · admin.js
   كل كود لوحة الإدارة في ملف واحد: بوابة الباسورد، تحرير القطع،
   المقاسات الافتراضية، النشر على GitHub، والنسخة الاحتياطية.
   مفيش أي مكتبة خارجية، ومفيش أي حاجة بتتبعت لأي سيرفر غير GitHub.
   ========================================================== */

(function () {
  "use strict";










/* ==========================================================
   الثوابت
   مفاتيح التخزين في المتصفح، ومدة الجلسة قبل ما تطلب الباسورد تاني
   ========================================================== */

  var KEYS = {
    pass: "rafif.admin.pass",
    gh: "rafif.admin.gh",
    draft: "rafif.admin.draft",
    snap: "rafif.admin.snapshot",
    session: "rafif.admin.session",
    publish: "rafif.admin.publish"
  };

  var SESSION_HOURS = 12;

  var PBKDF2_ROUNDS = 150000;










/* ==========================================================
   أدوات صغيرة
   البحث عن عنصر، تنظيف النص، قراءة وكتابة في التخزين المحلي،
   نسخ الكائنات، والرسائل القصيرة
   ========================================================== */

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function drop(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (error) {
      /* لو التخزين مقفول في المتصفح، مفيش حاجة نقدر نعملها. */
    }
  }

  function toast(text, kind) {
    var box = $("#toasts");
    if (!box) return;
    var el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("data-kind", kind || "ok");
    el.textContent = text;
    while (box.children.length > 2) box.removeChild(box.firstChild);
    box.appendChild(el);
    window.setTimeout(function () {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      window.setTimeout(function () { el.remove(); }, 260);
    }, 3200);
  }

  function statusLine(el, text, kind) {
    if (!el) return;
    el.textContent = text || "";
    if (kind) el.setAttribute("data-kind", kind);
    else el.removeAttribute("data-kind");
  }

  function money(value) {
    var n = Number(value) || 0;
    return n.toLocaleString("en-US");
  }










/* ==========================================================
   نافذة التأكيد
   بدل نافذة المتصفح، بنافذة من شكل اللوحة. بترجع وعد
   بقرار المستخدم: صح أو غلط
   ========================================================== */

  function askConfirm(text) {
    return new Promise(function (resolve) {
      var modal = $("#a-modal");
      var label = $("#a-modal-text");
      var ok = $("#a-modal-ok");
      var cancel = $("#a-modal-cancel");

      if (!modal || !label || !ok || !cancel) {
        resolve(window.confirm(text));
        return;
      }

      label.textContent = text;
      modal.hidden = false;
      ok.focus();

      function finish(answer) {
        modal.hidden = true;
        ok.removeEventListener("click", onOk);
        cancel.removeEventListener("click", onCancel);
        modal.removeEventListener("click", onBackdrop);
        document.removeEventListener("keydown", onKey);
        resolve(answer);
      }

      function onOk() { finish(true); }
      function onCancel() { finish(false); }
      function onBackdrop(event) { if (event.target === modal) finish(false); }
      function onKey(event) { if (event.key === "Escape") finish(false); }

      ok.addEventListener("click", onOk);
      cancel.addEventListener("click", onCancel);
      modal.addEventListener("click", onBackdrop);
      document.addEventListener("keydown", onKey);
    });
  }










/* ==========================================================
   الكتالوج
   البيانات اللي جاية من data.js، وتنضيفها في الشكل اللي اللوحة
   بتشتغل بيه، ونسخة احتياطية للتعديلات المحلية قبل النشر
   ========================================================== */

  var SOURCE = (window.RAFIF_DATA && typeof window.RAFIF_DATA === "object") ? window.RAFIF_DATA : {};

  function normalize(data) {
    var clean = {
      shop: data.shop && typeof data.shop === "object" ? data.shop : {
        name: "رفيف",
        phone: "201112841647",
        currency: "جنيه",
        city: "الإسكندرية"
      },
      categories: Array.isArray(data.categories) ? data.categories : [],
      defaultSizes: Array.isArray(data.defaultSizes) ? data.defaultSizes : [],
      products: Array.isArray(data.products) ? data.products : [],
      page: data.page && typeof data.page === "object" ? data.page : {},
      theme: data.theme && typeof data.theme === "object" ? data.theme : {}
    };

    clean.products = clean.products.map(function (product, index) {
      return {
        no: String(product.no || (100 + index + 1)),
        name: String(product.name || "قطعة بدون اسم"),
        cat: String(product.cat || (clean.categories[0] ? clean.categories[0].id : "suits")),
        price: Number(product.price) || 0,
        desc: String(product.desc || ""),
        img: String(product.img || ""),
        sizes: Array.isArray(product.sizes) ? product.sizes.map(normalizeSize) : []
      };
    });

    clean.defaultSizes = clean.defaultSizes.map(normalizeSize);

    return clean;
  }

  function normalizeSize(size) {
    return {
      label: String(size.label || ""),
      from: Number(size.from) || 0,
      to: Number(size.to) || 0,
      note: String(size.note || "")
    };
  }

  var DEFAULTS = normalize(clone(SOURCE));

  var CATALOGUE = normalize(clone(SOURCE));

  var editing = null;

  /* آخر نسخة محفوظة على المتصفح. دي المصدر، وبتفضل موجودة بعد النشر كمان،
     فمفيش أي حفظ بيرجع لطبيعته لو النشر اتأخر أو data.js لسه في الكاش. */
  var draft = read(KEYS.draft, null);

  if (draft && draft.data) {
    var draftHasPage = draft.data.page && Object.keys(draft.data.page).length;
    var sourceHasPage = SOURCE.page && Object.keys(SOURCE.page).length;
    /* لو النسخة المحلية قديمة ومفيهاش نصوص الصفحة، و data.js الجديد فيه،
       بنمشي على data.js عشان التحديث ميتلغيش. */
    if (!draftHasPage && sourceHasPage) draft = null;
    else CATALOGUE = normalize(draft.data);
  }

  /* آخر نسخة اتنشرت فعلًا على GitHub. */
  var snap = read(KEYS.snap, null);

  var PUBLISHED = JSON.stringify(snap && snap.data ? normalize(snap.data) : normalize(clone(SOURCE)));

  function isDirty() {
    return JSON.stringify(CATALOGUE) !== PUBLISHED;
  }

  function saveDraft() {
    write(KEYS.draft, { data: CATALOGUE, at: new Date().toISOString() });
  }

  function updateIndicator() {
    var state = $("#a-state");
    var text = $("#a-state-text");
    if (!state || !text) return;
    if (isDirty()) {
      state.setAttribute("data-kind", "dirty");
      text.textContent = "فيه تعديلات مش منشورة";
    } else {
      state.setAttribute("data-kind", "ok");
      text.textContent = "كله محفوظ ومنشور";
    }
  }

  function markDirty() {
    saveDraft();
    updateIndicator();
  }










/* ==========================================================
   بوابة الباسورد
   تخزين الباسورد مشفّرة بـ PBKDF2-SHA256 وملح عشوائي، والتحقق
   منها من غير ما تتخزن نص عادي في أي مكان
   ========================================================== */

  function bytesToBase64(bytes) {
    var binary = "";
    for (var i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return window.btoa(binary);
  }

  function base64ToBytes(text) {
    var binary = window.atob(text);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function derive(pass, saltBytes) {
    var enc = new TextEncoder();
    return window.crypto.subtle
      .importKey("raw", enc.encode(pass), { name: "PBKDF2" }, false, ["deriveBits"])
      .then(function (key) {
        return window.crypto.subtle.deriveBits({
          name: "PBKDF2",
          salt: saltBytes,
          iterations: PBKDF2_ROUNDS,
          hash: "SHA-256"
        }, key, 256);
      })
      .then(function (bits) {
        return bytesToBase64(new Uint8Array(bits));
      });
  }

  function storedPass() {
    return read(KEYS.pass, null);
  }

  function setPass(pass) {
    var salt = new Uint8Array(16);
    window.crypto.getRandomValues(salt);
    return derive(pass, salt).then(function (hash) {
      write(KEYS.pass, { salt: bytesToBase64(salt), hash: hash, at: new Date().toISOString() });
      return true;
    });
  }

  function checkPass(pass) {
    var saved = storedPass();
    if (!saved) return Promise.resolve(false);
    return derive(pass, base64ToBytes(saved.salt)).then(function (hash) {
      return hash === saved.hash;
    });
  }

  function openSession() {
    try {
      window.sessionStorage.setItem(KEYS.session, String(Date.now()));
    } catch (error) {
      /* لو الجلسة مش متاحة، هيطلب الباسورد كل مرة · مش مشكلة. */
    }
  }

  function sessionOpen() {
    try {
      var at = Number(window.sessionStorage.getItem(KEYS.session) || 0);
      if (!at) return false;
      return Date.now() - at < SESSION_HOURS * 60 * 60 * 1000;
    } catch (error) {
      return false;
    }
  }

  function closeSession() {
    try {
      window.sessionStorage.removeItem(KEYS.session);
    } catch (error) {
      /* مش مشكلة. */
    }
  }

  function showGate() {
    var gate = $("#gate");
    var app = $("#app");
    if (gate) gate.hidden = false;
    if (app) app.hidden = true;
    var input = $("#gate-pass");
    if (input) {
      input.value = "";
      input.focus();
    }
  }

  function showApp() {
    var gate = $("#gate");
    var app = $("#app");
    if (gate) gate.hidden = true;
    if (app) app.hidden = false;
    renderAll();
    loadGithubSettings();
    updatePassAge();
    markDirty();
    showDraftBanner();
  }

/* ==========================================================
   المظهر
   كل لون وخط في الموقع، مقسوم على أجزاء. التعديل بيتحفظ
   مع البيانات، وبيتطبق على الموقع وعلى اللوحة نفسها.
   ========================================================== */

  var THEME_SCHEMA = [
    { id: "page", title: "الصفحة", rows: [
      { key: "page-bg", label: "خلفية الصفحة", type: "color" },
      { key: "page-text", label: "نص الصفحة الأساسي", type: "color" },
      { key: "body", label: "لون النص العادي", type: "color" },
      { key: "body-size", label: "حجم النص", type: "size" },
      { key: "font-body", label: "خط النص", type: "font" }
    ]},
    { id: "nav", title: "الشريط العلوي", rows: [
      { key: "nav-bg", label: "خلفية الشريط", type: "color" },
      { key: "nav-link", label: "لون اللينكات", type: "color" },
      { key: "nav-active-bg", label: "خلفية اللينك النشط", type: "color" },
      { key: "nav-active-text", label: "نص اللينك النشط", type: "color" },
      { key: "brand", label: "الكلمة اللي جنب اللوجو", type: "color" }
    ]},
    { id: "hero", title: "أول الصفحة", rows: [
      { key: "hero-badge-bg", label: "خلفية الشارة", type: "color" },
      { key: "hero-badge-text", label: "نص الشارة", type: "color" },
      { key: "hero-title", label: "العنوان الكبير", type: "color" },
      { key: "hero-accent", label: "السطر التاني", type: "color" },
      { key: "hero-lede", label: "الفقرة", type: "color" },
      { key: "hero-size", label: "حجم العنوان", type: "size" },
      { key: "hero-weight", label: "وزن العنوان", type: "weight" },
      { key: "font-display", label: "خط العناوين", type: "font" }
    ]},
    { id: "buttons", title: "الأزرار", rows: [
      { key: "btn-primary-bg", label: "خلفية الزرار الأساسي", type: "color" },
      { key: "btn-primary-text", label: "نص الزرار الأساسي", type: "color" },
      { key: "btn-secondary-text", label: "نص الزرار التاني", type: "color" },
      { key: "btn-secondary-border", label: "حدود الزرار التاني", type: "color" }
    ]},
    { id: "headings", title: "العناوين والشرائط الصغيرة", rows: [
      { key: "heading", label: "لون العناوين", type: "color" },
      { key: "h2-size", label: "حجم العناوين", type: "size" },
      { key: "h2-weight", label: "وزن العناوين", type: "weight" },
      { key: "eyebrow", label: "الشرايط الصغيرة", type: "color" }
    ]},
    { id: "cards", title: "كروت الأقسام", rows: [
      { key: "card-bg", label: "الخلفية", type: "color" },
      { key: "card-border", label: "الحدود", type: "color" },
      { key: "card-title", label: "عنوان الكارت", type: "color" },
      { key: "card-text", label: "نص الكارت", type: "color" }
    ]},
    { id: "features", title: "بلاطات المميزات", rows: [
      { key: "feature-bg", label: "الخلفية", type: "color" },
      { key: "feature-text", label: "النص", type: "color" }
    ]},
    { id: "steps", title: "كروت الخطوات", rows: [
      { key: "step-bg", label: "الخلفية", type: "color" },
      { key: "step-text", label: "النص", type: "color" }
    ]},
    { id: "cta", title: "شريط الدعوة", rows: [
      { key: "cta-bg", label: "خلفية الشريط", type: "color" },
      { key: "cta-text", label: "نص الشريط", type: "color" },
      { key: "cta-btn-bg", label: "خلفية زرار الشريط", type: "color" },
      { key: "cta-btn-text", label: "نص زرار الشريط", type: "color" }
    ]},
    { id: "bar", title: "شريط الطلب السفلي", rows: [
      { key: "bar-bg", label: "خلفية الشريط", type: "color" },
      { key: "bar-text", label: "نص الشريط", type: "color" },
      { key: "bar-btn-bg", label: "خلفية الأزرار", type: "color" },
      { key: "bar-btn-text", label: "نص الأزرار", type: "color" }
    ]},
    { id: "contact", title: "التواصل", rows: [
      { key: "contact-bg", label: "خلفية كارت التواصل", type: "color" },
      { key: "contact-text", label: "نص كارت التواصل", type: "color" },
      { key: "info-bg", label: "خلفية كروت المعلومات", type: "color" },
      { key: "info-text", label: "نص كروت المعلومات", type: "color" }
    ]},
    { id: "footer", title: "الفوتر", rows: [
      { key: "footer-bg", label: "الخلفية", type: "color" },
      { key: "footer-text", label: "النص واللينكات", type: "color" }
    ]},
    { id: "admin", title: "لوحة الإدارة", rows: [
      { key: "admin-bg", label: "خلفية اللوحة", type: "color" },
      { key: "admin-panel", label: "خلفية الكروت", type: "color" },
      { key: "admin-text", label: "النص", type: "color" },
      { key: "admin-accent", label: "لون التمييز", type: "color" }
    ]}
  ];

  var THEME_FONTS = ["Cairo", "Ruqaa", "Tahoma", "Arial", "Georgia", "Times New Roman", "system-ui"];
  var THEME_WEIGHTS = ["400", "600", "700", "800", "900"];

  function themeValue(key) {
    var theme = CATALOGUE.theme || {};
    return typeof theme[key] === "string" ? theme[key] : "";
  }

  function themeSet(key, value) {
    if (!CATALOGUE.theme) CATALOGUE.theme = {};
    CATALOGUE.theme[key] = value;
    applyAdminTheme();
    markDirty();
  }

  function hexToRgb(hex) {
    var value = String(hex || "").replace("#", "").trim();
    if (value.length === 3) {
      value = value.charAt(0) + value.charAt(0) + value.charAt(1) + value.charAt(1) + value.charAt(2) + value.charAt(2);
    }
    if (!/^[0-9a-fA-F]{6}$/.test(value)) return "";
    return parseInt(value.slice(0, 2), 16) + "," + parseInt(value.slice(2, 4), 16) + "," + parseInt(value.slice(4, 6), 16);
  }

  /* بيطبق المظهر على اللوحة نفسها، عشان المعاينة واللوحة يبقوا بنفس الألوان. */
  function applyAdminTheme() {
    var root = document.documentElement;
    var theme = CATALOGUE.theme || {};
    Object.keys(theme).forEach(function (key) {
      var value = theme[key];
      if (typeof value !== "string" || !value.trim()) return;
      root.style.setProperty("--t-" + key, value.trim());
    });
    var accent = hexToRgb(theme["page-text"]);
    if (accent) root.style.setProperty("--t-accent-rgb", accent);
    var base = hexToRgb(theme["page-bg"]);
    if (base) root.style.setProperty("--t-base-rgb", base);
  }

  function themeRow(row) {
    var value = themeValue(row.key);

    if (row.type === "color") {
      var swatch = /^#[0-9a-fA-F]{3,8}$/.test(value) ? value : "#000000";
      return '' +
        '<div class="theme-row">' +
          '<span class="theme-label">' + esc(row.label) + '</span>' +
          '<input class="theme-swatch" type="color" value="' + swatch + '" data-theme-color="' + row.key + '" aria-label="' + esc(row.label) + '">' +
          '<input class="input theme-hex" type="text" dir="ltr" value="' + esc(value) + '" data-theme-hex="' + row.key + '" placeholder="#1A2A3A">' +
        '</div>';
    }

    if (row.type === "font") {
      return '' +
        '<div class="theme-row">' +
          '<span class="theme-label">' + esc(row.label) + '</span>' +
          '<select class="input theme-select" data-theme-select="' + row.key + '">' +
            THEME_FONTS.map(function (font) {
              return '<option value="' + esc(font) + '"' + (font === value ? " selected" : "") + '>' + esc(font) + '</option>';
            }).join("") +
          '</select>' +
        '</div>';
    }

    if (row.type === "weight") {
      return '' +
        '<div class="theme-row">' +
          '<span class="theme-label">' + esc(row.label) + '</span>' +
          '<select class="input theme-select" data-theme-select="' + row.key + '">' +
            THEME_WEIGHTS.map(function (weight) {
              return '<option value="' + weight + '"' + (weight === value ? " selected" : "") + '>' + weight + '</option>';
            }).join("") +
          '</select>' +
        '</div>';
    }

    return '' +
      '<div class="theme-row">' +
        '<span class="theme-label">' + esc(row.label) + '</span>' +
        '<input class="input theme-size" type="text" dir="ltr" value="' + esc(value) + '" data-theme-size="' + row.key + '" placeholder="3.6rem">' +
      '</div>';
  }

  function renderThemeEditor() {
    var box = $("#theme-editor");
    if (!box) return;

    box.innerHTML = THEME_SCHEMA.map(function (group) {
      return '' +
        '<div class="form-card theme-card">' +
          '<h2><span class="n">◐</span> ' + esc(group.title) +
            '<button class="btn btn-line theme-reset" type="button" data-theme-reset="' + group.id + '">رجّع الافتراضي</button>' +
          '</h2>' +
          '<div class="theme-rows">' + group.rows.map(themeRow).join("") + '</div>' +
        '</div>';
    }).join("");
  }

  function renderThemePreview() {
    var box = $("#theme-preview");
    if (!box) return;

    box.innerHTML = '' +
      '<div class="tp-bar"><span class="tp-link">الرئيسية</span><span class="tp-link tp-on">القطع</span><span class="tp-link">تواصل</span></div>' +
      '<div class="tp-hero">' +
        '<span class="tp-badge">بيت تفصيل</span>' +
        '<b class="tp-title">مرحبًا بكم في رفيف</b>' +
        '<span class="tp-accent">حيث تُفصَّل على مقاسك</span>' +
        '<p class="tp-lede">المعاينة دي بتتغير مع كل لون تختاره.</p>' +
        '<div class="tp-btns"><span class="tp-btn">اختاري قطعتك</span><span class="tp-btn2">اعرفي مقاسك</span></div>' +
      '</div>' +
      '<div class="tp-grid">' +
        '<div class="tp-card"><b>فساتين</b><span>سواريه ويومي</span></div>' +
        '<div class="tp-feature"><b>مقاسك بالوزن</b><span>مدى واضح</span></div>' +
        '<div class="tp-step"><b>1</b><span>اختاري القطعة</span></div>' +
      '</div>' +
      '<div class="tp-cta"><span>نبدأ إمتى؟</span><i>اختاري قطعتك</i></div>' +
      '<div class="tp-footer">رفيف · كل الحقوق محفوظة</div>';
  }

  function defaultTheme() {
    var theme = {};
    THEME_SCHEMA.forEach(function (group) {
      group.rows.forEach(function (row) { theme[row.key] = DEFAULTS.theme[row.key] || ""; });
    });
    return theme;
  }

  function initTheme() {
    var msg = $("#theme-msg");
    var resetAll = $("#theme-reset-all");

    document.addEventListener("input", function (event) {
      var color = event.target.getAttribute && event.target.getAttribute("data-theme-color");
      var hex = event.target.getAttribute && event.target.getAttribute("data-theme-hex");
      var size = event.target.getAttribute && event.target.getAttribute("data-theme-size");

      if (color) {
        themeSet(color, event.target.value);
        var twin = document.querySelector('[data-theme-hex="' + color + '"]');
        if (twin) twin.value = event.target.value;
      }
      if (hex) {
        var value = event.target.value.trim();
        if (/^#[0-9a-fA-F]{6}$/.test(value)) {
          themeSet(hex, value);
          var swatch = document.querySelector('[data-theme-color="' + hex + '"]');
          if (swatch) swatch.value = value;
        }
      }
      if (size) themeSet(size, event.target.value.trim());
    });

    document.addEventListener("change", function (event) {
      var select = event.target.getAttribute && event.target.getAttribute("data-theme-select");
      if (select) themeSet(select, event.target.value);
    });

    document.addEventListener("click", function (event) {
      var reset = event.target.closest && event.target.closest("[data-theme-reset]");
      if (!reset) return;
      var group = THEME_SCHEMA.filter(function (item) { return item.id === reset.getAttribute("data-theme-reset"); })[0];
      if (!group) return;
      group.rows.forEach(function (row) {
        if (DEFAULTS.theme[row.key] !== undefined) CATALOGUE.theme[row.key] = DEFAULTS.theme[row.key];
      });
      renderThemeEditor();
      applyAdminTheme();
      markDirty();
      if (msg) statusLine(msg, "رجّعنا «" + group.title + "» للافتراضي.", "ok");
    });

    if (resetAll) {
      resetAll.addEventListener("click", function () {
        CATALOGUE.theme = defaultTheme();
        renderThemeEditor();
        applyAdminTheme();
        markDirty();
        if (msg) statusLine(msg, "رجّعنا كل الألوان والخطوط للافتراضي.", "ok");
      });
    }
  }

  function renderTheme() {
    renderThemeEditor();
    renderThemePreview();
    applyAdminTheme();
  }

/* ==========================================================
   الأقسام
   إضافة قسم، تعديل اسمه ووصفه وأيقونته، ومسحه
   ========================================================== */

  var CAT_ICONS = ["dress", "hanger", "shirt", "thread", "scissors", "bag", "box"];

  function renderCategories() {
    var box = $("#cat-editor");
    if (!box) return;

    box.innerHTML = CATALOGUE.categories.map(function (cat, index) {
      var count = CATALOGUE.products.filter(function (product) { return product.cat === cat.id; }).length;
      return '' +
        '<div class="cat-row" data-cat-index="' + index + '">' +
          '<div class="cat-row-main">' +
            '<div class="field">' +
              '<label>اسم القسم</label>' +
              '<input class="input" data-cat-name="' + index + '" type="text" value="' + esc(cat.name) + '">' +
            '</div>' +
            '<div class="field">' +
              '<label>الوصف</label>' +
              '<input class="input" data-cat-desc="' + index + '" type="text" value="' + esc(cat.desc || "") + '">' +
            '</div>' +
            '<div class="field">' +
              '<label>الأيقونة</label>' +
              '<select class="input" data-cat-icon="' + index + '">' + CAT_ICONS.map(function (icon) {
                return '<option value="' + icon + '"' + (icon === cat.icon ? " selected" : "") + '>' + icon + '</option>';
              }).join("") + '</select>' +
            '</div>' +
          '</div>' +
          '<div class="cat-row-side">' +
            '<span class="cat-count">' + count + ' قطعة</span>' +
            '<button class="btn btn-line" data-cat-del="' + index + '" type="button">امسح القسم</button>' +
          '</div>' +
        '</div>';
    }).join("");
  }

  function initCategories() {
    var add = $("#cat-add");
    var msg = $("#cat-msg");

    if (add) {
      add.addEventListener("click", function () {
        var id = "cat" + Date.now();
        CATALOGUE.categories.push({ id: id, name: "قسم جديد", icon: "hanger", desc: "" });
        renderCategories();
        markDirty();
        if (msg) statusLine(msg, "اتضاف قسم جديد · عدّل اسمه ووصفه.", "ok");
        var first = document.querySelector('[data-cat-name="' + (CATALOGUE.categories.length - 1) + '"]');
        if (first) { first.focus(); first.select(); }
      });
    }

    document.addEventListener("input", function (event) {
      var name = event.target.getAttribute && event.target.getAttribute("data-cat-name");
      var desc = event.target.getAttribute && event.target.getAttribute("data-cat-desc");
      if (name !== null && name !== undefined) {
        CATALOGUE.categories[Number(name)].name = event.target.value;
        markDirty();
      }
      if (desc !== null && desc !== undefined) {
        CATALOGUE.categories[Number(desc)].desc = event.target.value;
        markDirty();
      }
    });

    document.addEventListener("change", function (event) {
      var icon = event.target.getAttribute && event.target.getAttribute("data-cat-icon");
      if (icon !== null && icon !== undefined) {
        CATALOGUE.categories[Number(icon)].icon = event.target.value;
        markDirty();
      }
    });

    document.addEventListener("click", function (event) {
      var del = event.target.closest && event.target.closest("[data-cat-del]");
      if (!del) return;
      var index = Number(del.getAttribute("data-cat-del"));
      var cat = CATALOGUE.categories[index];
      if (!cat) return;

      var used = CATALOGUE.products.filter(function (product) { return product.cat === cat.id; }).length;
      if (used) {
        if (msg) statusLine(msg, "القسم فيه " + used + " قطعة. انقل القطع لقسم تاني أو امسحها الأول، وبعدين امسح القسم.", "err");
        return;
      }

      askConfirm("هتمسح قسم \"" + cat.name + "\" من الموقع. تحب تكمل؟").then(function (yes) {
        if (!yes) return;
        CATALOGUE.categories.splice(index, 1);
        renderCategories();
        markDirty();
        if (msg) statusLine(msg, "القسم اتمسح · لسه محتاج تنشر.", "ok");
      });
    });
  }










/* ==========================================================
   نصوص الصفحة
   بترسم كل خانة في data.page، وأي تعديل بيتحفظ مع باقي البيانات
   ========================================================== */

  var PAGE_LABELS = {
    "meta.title": "عنوان الصفحة في التاب",
    "meta.description": "وصف الصفحة لمحركات البحث",
    "brand.sub": "الكلمة اللي جنب اللوجو",
    "hero.badge": "شارة أول الصفحة",
    "hero.title": "عنوان الرئيسية",
    "hero.accent": "السطر التحتاني من العنوان",
    "hero.lede": "الفقرة تحت العنوان",
    "hero.cta1": "الزرار الأول",
    "hero.cta2": "الزرار التاني",
    "cats.eyebrow": "عنوان صغير · الأقسام",
    "cats.title": "عنوان الأقسام",
    "cats.lede": "وصف الأقسام",
    "steps.eyebrow": "عنوان صغير · الطريقة",
    "steps.title": "عنوان الطريقة",
    "steps.lede": "وصف الطريقة",
    "cta.title": "عنوان شريط الدعوة",
    "cta.lede": "وصف شريط الدعوة",
    "cta.button": "زرار شريط الدعوة",
    "products.eyebrow": "عنوان صغير · القطع",
    "products.title": "عنوان صفحة القطع",
    "products.lede": "وصف صفحة القطع",
    "sizes.eyebrow": "عنوان صغير · المقاسات",
    "sizes.title": "عنوان صفحة المقاسات",
    "sizes.lede": "وصف صفحة المقاسات",
    "sizes.micro": "السطر الصغير تحت أداة الوزن",
    "contact.eyebrow": "عنوان صغير · التواصل",
    "contact.title": "عنوان صفحة التواصل",
    "contact.lede": "وصف صفحة التواصل",
    "contact.cardTitle": "عنوان كارت التواصل",
    "contact.cardText": "نص كارت التواصل",
    "contact.place": "المكان",
    "contact.hours": "المواعيد",
    "contact.pay": "الدفع",
    "social.title": "عنوان السوشيال",
    "footer.about": "نص الفوتر",
    "footer.note": "سطر الأسعار في الفوتر",
    "footer.rights": "سطر الحقوق في الفوتر"
  };

  function pageSet(path, value) {
    var parts = path.split(".");
    var node = CATALOGUE.page;
    for (var i = 0; i < parts.length - 1; i += 1) {
      if (!node[parts[i]] || typeof node[parts[i]] !== "object") node[parts[i]] = {};
      node = node[parts[i]];
    }
    node[parts[parts.length - 1]] = value;
  }

  function pageVal(path) {
    var parts = path.split(".");
    var node = CATALOGUE.page || {};
    for (var i = 0; i < parts.length; i += 1) {
      if (!node || typeof node !== "object") return "";
      node = node[parts[i]];
    }
    return typeof node === "string" ? node : "";
  }

  function pageField(path, label, big) {
    var value = pageVal(path);
    return '' +
      '<div class="field' + (big ? " span-2" : "") + '">' +
        '<label>' + esc(label) + '</label>' +
        (big
          ? '<textarea class="input" rows="2" data-page="' + path + '">' + esc(value) + '</textarea>'
          : '<input class="input" type="text" data-page="' + path + '" value="' + esc(value) + '">') +
      '</div>';
  }

  function pageGroup(title, inner) {
    return '<div class="form-card page-card"><h2><span class="n">¶</span> ' + esc(title) + '</h2>' +
      '<div class="form-grid">' + inner + '</div></div>';
  }

  function renderPageEditor() {
    var box = $("#page-editor");
    if (!box) return;

    var page = CATALOGUE.page || {};
    var html = "";

    html += pageGroup("الصفحة نفسها",
      pageField("meta.title", PAGE_LABELS["meta.title"]) +
      pageField("meta.description", PAGE_LABELS["meta.description"], true) +
      pageField("brand.sub", PAGE_LABELS["brand.sub"]));

    html += pageGroup("أول الصفحة",
      pageField("hero.badge", PAGE_LABELS["hero.badge"]) +
      pageField("hero.title", PAGE_LABELS["hero.title"]) +
      pageField("hero.accent", PAGE_LABELS["hero.accent"]) +
      pageField("hero.lede", PAGE_LABELS["hero.lede"], true) +
      pageField("hero.cta1", PAGE_LABELS["hero.cta1"]) +
      pageField("hero.cta2", PAGE_LABELS["hero.cta2"]));

    var trust = (page.hero && page.hero.trust) || [];
    html += pageGroup("السطر اللي تحت الزراير",
      trust.map(function (line, index) {
        return '<div class="field"><label>سطر ' + (index + 1) + '</label>' +
          '<input class="input" type="text" data-page="hero.trust.' + index + '" value="' + esc(line) + '"></div>';
      }).join(""));

    var features = page.features || [];
    html += pageGroup("المميزات الأربعة",
      features.map(function (item, index) {
        return '<div class="field"><label>ميزة ' + (index + 1) + ' · العنوان</label>' +
            '<input class="input" type="text" data-page="features.' + index + '.title" value="' + esc(item.title || "") + '"></div>' +
          '<div class="field"><label>ميزة ' + (index + 1) + ' · السطر</label>' +
            '<input class="input" type="text" data-page="features.' + index + '.sub" value="' + esc(item.sub || "") + '"></div>';
      }).join(""));

    html += pageGroup("الأقسام · العنوان والوصف",
      pageField("cats.eyebrow", PAGE_LABELS["cats.eyebrow"]) +
      pageField("cats.title", PAGE_LABELS["cats.title"]) +
      pageField("cats.lede", PAGE_LABELS["cats.lede"], true));

    var steps = (page.steps && page.steps.items) || [];
    html += pageGroup("خطوات الشغل",
      pageField("steps.eyebrow", PAGE_LABELS["steps.eyebrow"]) +
      pageField("steps.title", PAGE_LABELS["steps.title"]) +
      pageField("steps.lede", PAGE_LABELS["steps.lede"], true) +
      steps.map(function (item, index) {
        return '<div class="field"><label>خطوة ' + (index + 1) + ' · العنوان</label>' +
            '<input class="input" type="text" data-page="steps.items.' + index + '.title" value="' + esc(item.title || "") + '"></div>' +
          '<div class="field"><label>خطوة ' + (index + 1) + ' · النص</label>' +
            '<input class="input" type="text" data-page="steps.items.' + index + '.text" value="' + esc(item.text || "") + '"></div>';
      }).join(""));

    html += pageGroup("شريط الدعوة",
      pageField("cta.title", PAGE_LABELS["cta.title"]) +
      pageField("cta.lede", PAGE_LABELS["cta.lede"]) +
      pageField("cta.button", PAGE_LABELS["cta.button"]));

    html += pageGroup("صفحة القطع",
      pageField("products.eyebrow", PAGE_LABELS["products.eyebrow"]) +
      pageField("products.title", PAGE_LABELS["products.title"]) +
      pageField("products.lede", PAGE_LABELS["products.lede"], true));

    var notes = (page.sizes && page.sizes.notes) || [];
    html += pageGroup("صفحة المقاسات",
      pageField("sizes.eyebrow", PAGE_LABELS["sizes.eyebrow"]) +
      pageField("sizes.title", PAGE_LABELS["sizes.title"]) +
      pageField("sizes.lede", PAGE_LABELS["sizes.lede"], true) +
      pageField("sizes.micro", PAGE_LABELS["sizes.micro"], true) +
      notes.map(function (item, index) {
        return '<div class="field"><label>كارت ' + (index + 1) + ' · العنوان</label>' +
            '<input class="input" type="text" data-page="sizes.notes.' + index + '.title" value="' + esc(item.title || "") + '"></div>' +
          '<div class="field"><label>كارت ' + (index + 1) + ' · النص</label>' +
            '<input class="input" type="text" data-page="sizes.notes.' + index + '.text" value="' + esc(item.text || "") + '"></div>';
      }).join(""));

    html += pageGroup("صفحة التواصل",
      pageField("contact.eyebrow", PAGE_LABELS["contact.eyebrow"]) +
      pageField("contact.title", PAGE_LABELS["contact.title"]) +
      pageField("contact.lede", PAGE_LABELS["contact.lede"], true) +
      pageField("contact.cardTitle", PAGE_LABELS["contact.cardTitle"]) +
      pageField("contact.cardText", PAGE_LABELS["contact.cardText"], true) +
      pageField("contact.place", PAGE_LABELS["contact.place"]) +
      pageField("contact.hours", PAGE_LABELS["contact.hours"]) +
      pageField("contact.pay", PAGE_LABELS["contact.pay"], true) +
      pageField("social.title", PAGE_LABELS["social.title"]));

    html += pageGroup("الفوتر",
      pageField("footer.about", PAGE_LABELS["footer.about"], true) +
      pageField("footer.note", PAGE_LABELS["footer.note"], true) +
      pageField("footer.rights", PAGE_LABELS["footer.rights"]));

    box.innerHTML = html;
  }

  function initPageEditor() {
    var save = $("#page-save");
    var msg = $("#page-msg");

    document.addEventListener("input", function (event) {
      var path = event.target.getAttribute && event.target.getAttribute("data-page");
      if (!path) return;
      pageSet(path, event.target.value);
      markDirty();
    });

    if (save) {
      save.addEventListener("click", function () {
        markDirty();
        if (msg) statusLine(msg, "النصوص اتحفظت · لسه محتاجة تنشر عشان تظهر على الموقع.", "ok");
        toast("نصوص الصفحة اتحفظت", "ok");
      });
    }
  }

  function renderAll() {
    renderProducts();
    renderDefaults();
    renderCategories();
    renderPageEditor();
    renderTheme();
    renderStats();
  }










  function initGate() {
    var form = $("#gate-form");
    var msg = $("#gate-msg");
    var confirmField = $("#gate-confirm-field");
    var confirmInput = $("#gate-confirm");
    var title = $("#gate-title");
    var sub = $("#gate-sub");
    var label = $("#gate-pass-label");
    var submit = $("#gate-submit");

    var has = !!storedPass();

    if (has) {
      if (title) title.textContent = "لوحة الإدارة";
      if (sub) sub.textContent = "اكتب الباسورد اللي عملتها عشان تدخل.";
      if (label) label.textContent = "الباسورد";
      if (submit) submit.textContent = "افتح اللوحة";
    } else {
      if (title) title.textContent = "أول مرة · اعمل باسورد";
      if (sub) sub.textContent = "مفيش باسورد متخزنة على المتصفح ده. اختار باسورد طويلة وسهل تفتكرها.";
      if (label) label.textContent = "الباسورد الجديدة";
      if (submit) submit.textContent = "احفظ الباسورد وافتح";
      if (confirmField) confirmField.hidden = false;
      if (confirmInput) confirmInput.setAttribute("autocomplete", "new-password");
    }

    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var value = $("#gate-pass").value;

        if (!value || value.length < 4) {
          msg.textContent = "الباسورد قصيرة · أربع حروف على الأقل.";
          return;
        }

        if (!storedPass()) {
          var again = confirmInput ? confirmInput.value : "";
          if (value !== again) {
            msg.textContent = "الشيفرتين مش زي بعض.";
            return;
          }
          msg.textContent = "بجهز الباسورد…";
          setPass(value).then(function () {
            openSession();
            msg.textContent = "";
            showApp();
            toast("الباسورد اتحفظت على المتصفح ده", "ok");
          });
          return;
        }

        msg.textContent = "بتأكد…";
        checkPass(value).then(function (ok) {
          if (!ok) {
            msg.textContent = "الباسورد غلط.";
            return;
          }
          openSession();
          msg.textContent = "";
          showApp();
        });
      });
    }

    var reset = $("#gate-reset");
    if (reset) {
      reset.addEventListener("click", function () {
        askConfirm("هتمسح الباسورد من المتصفح ده وتقدر تحط واحدة جديدة. تحب تكمل؟").then(function (yes) {
          if (!yes) return;
          drop(KEYS.pass);
          closeSession();
          window.location.reload();
        });
      });
    }

    var lock = $("#a-lock");
    if (lock) {
      lock.addEventListener("click", function () {
        closeSession();
        showGate();
        toast("اللوحة اتقفلت", "ok");
      });
    }

    if (storedPass() && sessionOpen()) {
      showApp();
    } else {
      showGate();
    }
  }










/* ==========================================================
   تبويبات اللوحة
   كل تاب بيفتح قسمه ويقفل الباقي، والحالة بتتحفظ في العنوان
   ========================================================== */

  var TABS = [
    { tab: "tab-pieces", panel: "panel-pieces" },
    { tab: "tab-cats", panel: "panel-cats" },
    { tab: "tab-sizes", panel: "panel-sizes" },
    { tab: "tab-page", panel: "panel-page" },
    { tab: "tab-theme", panel: "panel-theme" },
    { tab: "tab-publish", panel: "panel-publish" },
    { tab: "tab-help", panel: "panel-help" }
  ];

  function openTab(which) {
    TABS.forEach(function (item) {
      var tab = document.getElementById(item.tab);
      var panel = document.getElementById(item.panel);
      var on = item.tab === which;
      if (tab) tab.setAttribute("aria-selected", on ? "true" : "false");
      if (panel) panel.hidden = !on;
    });
  }

  function initTabs() {
    TABS.forEach(function (item) {
      var tab = document.getElementById(item.tab);
      if (!tab) return;
      tab.addEventListener("click", function () {
        openTab(item.tab);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
  }










/* ==========================================================
   قائمة القطع
   عرض كل قطعة بسطر، وأزرار التعديل والمسح والترتيب
   ========================================================== */

  function showDraftBanner() {
    var banner = $("#draft-banner");
    var text = $("#draft-text");
    if (!banner || !text) return;
    if (draft && isDirty()) {
      banner.hidden = false;
      text.textContent = "فيه تعديلات محفوظة على المتصفح ده من مرة سابقة، لسه مش منشورة على GitHub.";
    } else {
      banner.hidden = true;
    }
  }

  var productFilter = "";

  function renderProducts() {
    var box = $("#product-list");
    if (!box) return;

    renderStats();

    if (!CATALOGUE.products.length) {
      box.innerHTML = '<p class="p-empty">مفيش قطع لسه. اضغط "+ قطعة جديدة" وابدأ.</p>';
      updateCount(0);
      return;
    }

    var q = productFilter.trim().toLowerCase();
    var rows = CATALOGUE.products.map(function (product, index) {
      return { product: product, index: index };
    }).filter(function (row) {
      if (!q) return true;
      return (row.product.name + " " + row.product.no).toLowerCase().indexOf(q) >= 0;
    });

    updateCount(rows.length);

    if (!rows.length) {
      box.innerHTML = '<p class="p-empty">مفيش قطعة بالاسم أو الرقم ده.</p>';
      return;
    }

    box.innerHTML = rows.map(function (row) {
      var product = row.product;
      var index = row.index;
      var range = sizeRange(product.sizes);
      return '' +
        '<div class="p-item" data-index="' + index + '">' +
          '<span class="p-no">' + esc(product.no) + '</span>' +
          '<div class="p-main">' +
            '<b>' + esc(product.name) + '</b>' +
            '<span>' + esc(categoryName(product.cat)) + ' · ' + money(product.price) + ' ' + esc(CATALOGUE.shop.currency) +
              ' · ' + product.sizes.length + ' مقاسات' + (range ? ' · ' + range : '') + '</span>' +
          '</div>' +
          '<div class="p-actions">' +
            '<button class="btn btn-line btn-move" type="button" data-move="-1" data-index="' + index + '" aria-label="طلّع القطعة">▲</button>' +
            '<button class="btn btn-line btn-move" type="button" data-move="1" data-index="' + index + '" aria-label="نزّل القطعة">▼</button>' +
            '<button class="btn btn-accent" type="button" data-edit="' + index + '">تعديل</button>' +
            '<button class="btn btn-line" type="button" data-dup="' + index + '">نسخة</button>' +
            '<button class="btn btn-line" type="button" data-del="' + index + '">مسح</button>' +
          '</div>' +
        '</div>';
    }).join("");
  }










/* ==========================================================
   عدد القطع والإحصائيات
   سطر بيقولك كام قطعة معروضة من الإجمالي، وأربع أرقام فوق
   ========================================================== */

  function updateCount(shown) {
    var el = $("#p-count");
    if (!el) return;
    var total = CATALOGUE.products.length;
    el.textContent = shown === total ? total + " قطعة" : shown + " من " + total + " قطعة";
  }

  function renderStats() {
    var box = $("#a-stats");
    if (!box) return;

    var last = read(KEYS.publish, null);
    var lastText = "—";
    if (last && last.at) {
      var at = new Date(last.at);
      if (!isNaN(at.getTime())) {
        lastText = at.toLocaleDateString("ar-EG", { day: "numeric", month: "short" });
      }
    }

    var stats = [
      { value: String(CATALOGUE.products.length), label: "قطعة في الكتالوج" },
      { value: String(CATALOGUE.categories.length), label: "أقسام" },
      { value: String(CATALOGUE.defaultSizes.length), label: "مقاس افتراضي" },
      { value: lastText, label: lastText === "—" ? "آخر نشر · لسه" : "آخر نشر" }
    ];

    box.innerHTML = stats.map(function (item) {
      return '<div class="a-stat"><b>' + esc(item.value) + '</b><span>' + esc(item.label) + '</span></div>';
    }).join("");
  }










  function categoryName(id) {
    var found = CATALOGUE.categories.filter(function (cat) { return cat.id === id; })[0];
    return found ? found.name : id;
  }

  function sizeRange(sizes) {
    if (!sizes || !sizes.length) return "";
    var from = Math.min.apply(null, sizes.map(function (s) { return Number(s.from) || 0; }));
    var to = Math.max.apply(null, sizes.map(function (s) { return Number(s.to) || 0; }));
    return from + "–" + to + " كجم";
  }










/* ==========================================================
   محرر القطعة
   فورم إضافة وتعديل: الرقم والاسم والقسم والسعر والوصف والصورة
   والمقاسات، وكل مقاس ليه مدى وزن وملاحظة
   ========================================================== */

  function blankProduct() {
    var next = 101;
    CATALOGUE.products.forEach(function (product) {
      var n = parseInt(product.no, 10);
      if (!isNaN(n) && n >= next) next = n + 1;
    });

    return {
      no: String(next),
      name: "",
      cat: CATALOGUE.categories[0] ? CATALOGUE.categories[0].id : "suits",
      price: 0,
      desc: "",
      img: "",
      sizes: CATALOGUE.defaultSizes.map(function (size) { return normalizeSize(size); })
    };
  }

  function paintPreview() {
    var box = $("#f-preview");
    if (!box) return;

    var name = $("#f-name") ? $("#f-name").value.trim() : "";
    var cat = $("#f-cat") ? $("#f-cat").value : "";
    var price = $("#f-price") ? Number($("#f-price").value) : 0;
    var desc = $("#f-desc") ? $("#f-desc").value.trim() : "";
    var img = $("#f-img") ? $("#f-img").value.trim() : "";
    var no = $("#f-no") ? $("#f-no").value.trim() : "";

    var media = img
      ? '<img src="' + esc(img) + '" alt="">'
      : esc(no || "—");

    box.innerHTML = '' +
      '<div class="a-preview-media">' + media + '</div>' +
      '<div class="a-preview-body">' +
        '<span class="pv-cat">' + esc(categoryName(cat)) + '</span>' +
        '<b>' + esc(name || "اسم القطعة") + '</b>' +
        '<span class="pv-desc">' + esc(desc || "الوصف هيظهر هنا زي ما بيتكتب في الكارت.") + '</span>' +
        '<span class="pv-price">' + money(isNaN(price) ? 0 : price) + ' ' + esc(CATALOGUE.shop.currency) + '</span>' +
      '</div>';
  }

/* ==========================================================
   صورة القطعة
   طريقتين: رابط جاهز من النت، أو صورة من جهازك.
   الصورة من الجهاز بتتصغر في المتصفح، وبعدين بتترفع
   للمستودع على GitHub في assets/uploads، والبيانات
   بتشاور على المسار ده. يعني مفيش صور مدمجة في data.js.
   ========================================================== */

  var IMG_MAX_SIDE = 1400;
  var IMG_QUALITY = 0.86;
  var IMG_FOLDER = "assets/uploads/";

  function initImagePicker() {
    var input = $("#f-img");
    var file = $("#f-img-file");
    var pick = $("#f-img-pick");
    var clear = $("#f-img-clear");
    var hint = $("#f-img-hint");
    if (!input || !file || !pick || !clear) return;

    pick.addEventListener("click", function () {
      var settings = ghSettings();
      if (!ghReady(settings)) {
        if (hint) hint.textContent = "عشان ترفع صورة من جهازك، ظبط إعدادات النشر (المستودع والتوكن) الأول. أو الصق رابط صورة جاهز من النت.";
        return;
      }
      file.click();
    });

    clear.addEventListener("click", function () {
      input.value = "";
      if (hint) hint.textContent = "اتشالت. القطعة هتظهر بأيقونة القسم ورقمها.";
      paintPreview();
    });

    file.addEventListener("change", function () {
      var picked = file.files && file.files[0];
      if (!picked) return;

      if (!/^image\//.test(picked.type)) {
        if (hint) hint.textContent = "الملف ده مش صورة. اختار صورة JPG أو PNG أو WebP.";
        return;
      }

      var settings = ghSettings();
      if (!ghReady(settings)) {
        if (hint) hint.textContent = "ظبط إعدادات النشر الأول (المستودع والتوكن) عشان نقدر نرفع الصورة.";
        return;
      }

      pick.disabled = true;
      if (hint) hint.textContent = "بنجهز الصورة ونرفعها…";

      var no = String(($("#f-no") || {}).value || "").trim();

      shrinkImage(picked).then(function (out) {
        var name = IMG_FOLDER + (no ? no + "-" : "") + Date.now() + ".jpg";
        return ghPut(settings, name, out.b64, "صورة القطعة " + (no || "") + " من لوحة رفيف")
          .then(function () {
            input.value = name;
            if (hint) {
              hint.textContent = "اترفعت على المستودع: " + name + " (" + out.kb + " كيلوبايت، " +
                out.w + "×" + out.h + "). هتظهر على الموقع بعد ما تنشر البيانات.";
            }
            paintPreview();
          });
      }).catch(function (error) {
        if (hint) hint.textContent = (error && error.message) || "مقدرناش نرفع الصورة. جرّب تاني.";
      }).then(function () {
        pick.disabled = false;
        file.value = "";
      });
    });
  }

  function shrinkImage(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("مقدرناش نقرا الملف.")); };
      reader.onload = function () {
        var image = new Image();
        image.onerror = function () { reject(new Error("الملف مش صورة مقروءة.")); };
        image.onload = function () {
          var w = image.naturalWidth || image.width;
          var h = image.naturalHeight || image.height;
          var scale = Math.min(1, IMG_MAX_SIDE / Math.max(w, h));
          var outW = Math.max(1, Math.round(w * scale));
          var outH = Math.max(1, Math.round(h * scale));

          var canvas = document.createElement("canvas");
          canvas.width = outW;
          canvas.height = outH;
          var ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(image, 0, 0, outW, outH);

          var dataUrl = canvas.toDataURL("image/jpeg", IMG_QUALITY);
          var b64 = String(dataUrl).split(",")[1] || "";
          resolve({ b64: b64, w: outW, h: outH, kb: Math.round(b64.length * 0.75 / 1024) });
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function openForm(index) {
    editing = typeof index === "number" ? index : null;
    var product = editing === null ? blankProduct() : clone(CATALOGUE.products[editing]);
    var box = $("#product-form");
    if (!box) return;

    box.hidden = false;
    box.innerHTML = '' +
      '<div class="form-card">' +
        '<h2><span class="n">' + (editing === null ? "+" : "✎") + '</span>' +
          (editing === null ? "قطعة جديدة" : "تعديل: " + esc(product.name || "بدون اسم")) + '</h2>' +

        '<div class="form-grid">' +
          '<div class="field">' +
            '<label for="f-no">رقم القطعة</label>' +
            '<input class="input" id="f-no" type="text" inputmode="numeric" value="' + esc(product.no) + '">' +
          '</div>' +
          '<div class="field">' +
            '<label for="f-name">اسم القطعة</label>' +
            '<input class="input" id="f-name" type="text" value="' + esc(product.name) + '" placeholder="مثال: البدلة الكاملة">' +
          '</div>' +
          '<div class="field">' +
            '<label for="f-cat">القسم</label>' +
            '<select class="input" id="f-cat">' + CATALOGUE.categories.map(function (cat) {
              return '<option value="' + esc(cat.id) + '"' + (cat.id === product.cat ? " selected" : "") + '>' + esc(cat.name) + '</option>';
            }).join("") + '</select>' +
          '</div>' +
          '<div class="field">' +
            '<label for="f-price">السعر (' + esc(CATALOGUE.shop.currency) + ')</label>' +
            '<input class="input" id="f-price" type="number" min="0" step="50" value="' + esc(product.price) + '">' +
          '</div>' +
          '<div class="field span-2">' +
            '<label for="f-desc">الوصف</label>' +
            '<textarea class="input" id="f-desc" rows="3" placeholder="سطرين عن القطعة والقماش والمقاس">' + esc(product.desc) + '</textarea>' +
          '</div>' +
          '<div class="field span-2">' +
            '<label for="f-img">صورة القطعة (اختياري)</label>' +
            '<div class="img-row">' +
              '<input class="input" id="f-img" type="text" dir="ltr" value="' + esc(product.img) + '" placeholder="https://example.com/dress.jpg أو assets/pieces/101.jpg">' +
              '<button class="btn btn-line on-light" id="f-img-pick" type="button">ارفع من جهازك</button>' +
              '<button class="btn btn-line on-light" id="f-img-clear" type="button">امسح</button>' +
            '</div>' +
            '<input type="file" id="f-img-file" accept="image/*" hidden>' +
            
          '</div>' +
        '</div>' +

        '<div class="a-preview" id="f-preview"></div>' +

        '<h2 style="margin-top:22px"><span class="n">≡</span> المقاسات ومدى الوزن</h2>' +
        '<div class="size-head"><span>المقاس</span><span>من (كجم)</span><span>إلى (كجم)</span><span class="h-note">ملاحظة</span><span></span></div>' +
        '<div class="sizes-editor" id="f-sizes"></div>' +

        '<div class="tool-row">' +
          '<button class="btn btn-line on-light" id="f-add-size" type="button">+ مقاس</button>' +
          '<button class="btn btn-line on-light" id="f-default-sizes" type="button">استخدم المقاسات الافتراضية</button>' +
        '</div>' +

        '<div class="tool-row" style="margin-top:22px">' +
          '<button class="btn btn-accent" id="f-save" type="button">حفظ القطعة</button>' +
          '<button class="btn btn-line on-light" id="f-cancel" type="button">إلغاء</button>' +
        '</div>' +
        '<p class="status-line" id="f-msg" aria-live="polite"></p>' +
      '</div>';

    renderSizeRows($("#f-sizes"), product.sizes);
    paintPreview();

    ["f-no", "f-name", "f-cat", "f-price", "f-desc", "f-img"].forEach(function (id) {
      var field = document.getElementById(id);
      if (!field) return;
      field.addEventListener("input", paintPreview);
      field.addEventListener("change", paintPreview);
    });

    initImagePicker();

    var formBox = $("#product-form");
    if (formBox) {
      formBox.addEventListener("keydown", function (event) {
        if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === "s") {
          event.preventDefault();
          saveProduct(product);
          return;
        }
        if (event.key === "Escape") {
          box.hidden = true;
          box.innerHTML = "";
          editing = null;
        }
      });
    }

    var save = $("#f-save");
    if (save) {
      save.addEventListener("click", function () { saveProduct(product); });
    }

    var cancel = $("#f-cancel");
    if (cancel) {
      cancel.addEventListener("click", function () {
        box.hidden = true;
        box.innerHTML = "";
        editing = null;
      });
    }

    var add = $("#f-add-size");
    if (add) {
      add.addEventListener("click", function () {
        var row = { label: "", from: 0, to: 0, note: "" };
        product.sizes.push(row);
        renderSizeRows($("#f-sizes"), product.sizes);
      });
    }

    var useDefaults = $("#f-default-sizes");
    if (useDefaults) {
      useDefaults.addEventListener("click", function () {
        product.sizes = CATALOGUE.defaultSizes.map(function (size) { return normalizeSize(size); });
        renderSizeRows($("#f-sizes"), product.sizes);
        toast("المقاسات الافتراضية اتحطت · لسه محتاج تحفظ", "ok");
      });
    }

    box.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderSizeRows(box, sizes) {
    if (!box) return;

    if (!sizes.length) {
      box.innerHTML = '<p class="field-hint">مفيش مقاسات · زود مقاس أو استخدم الافتراضي.</p>';
      return;
    }

    box.innerHTML = sizes.map(function (size, index) {
      return '' +
        '<div class="size-row" data-size="' + index + '">' +
          '<input class="input" data-key="label" type="text" value="' + esc(size.label) + '" placeholder="ميديام">' +
          '<input class="input" data-key="from" type="number" min="0" max="300" value="' + esc(size.from) + '">' +
          '<input class="input" data-key="to" type="number" min="0" max="300" value="' + esc(size.to) + '">' +
          '<input class="input s-note" data-key="note" type="text" value="' + esc(size.note) + '" placeholder="اختياري">' +
          '<button class="s-del" type="button" data-size-del="' + index + '" aria-label="امسح المقاس">×</button>' +
        '</div>';
    }).join("");

    $$("[data-key]", box).forEach(function (input) {
      input.addEventListener("input", function () {
        var row = input.closest(".size-row");
        var index = Number(row.getAttribute("data-size"));
        var key = input.getAttribute("data-key");
        if (!sizes[index]) return;
        sizes[index][key] = key === "from" || key === "to" ? Number(input.value) : input.value;
      });
    });

    $$("[data-size-del]", box).forEach(function (button) {
      button.addEventListener("click", function () {
        var index = Number(button.getAttribute("data-size-del"));
        sizes.splice(index, 1);
        renderSizeRows(box, sizes);
      });
    });
  }

  function saveProduct(product) {
    var msg = $("#f-msg");
    var no = String($("#f-no").value || "").trim();
    var name = String($("#f-name").value || "").trim();
    var cat = $("#f-cat").value;
    var price = Number($("#f-price").value);
    var desc = String($("#f-desc").value || "").trim();
    var img = String($("#f-img").value || "").trim();

    if (!no) { statusLine(msg, "اكتب رقم القطعة.", "err"); return; }

    var duplicate = CATALOGUE.products.some(function (item, index) {
      return item.no === no && index !== editing;
    });

    if (duplicate) { statusLine(msg, "الرقم ده مستخدم في قطعة تانية.", "err"); return; }

    if (!name) { statusLine(msg, "اكتب اسم القطعة.", "err"); return; }

    if (isNaN(price) || price < 0) { statusLine(msg, "السعر لازم يكون رقم.", "err"); return; }

    if (!product.sizes.length) { statusLine(msg, "القطعة محتاجة مقاس واحد على الأقل.", "err"); return; }

    var badSize = product.sizes.filter(function (size) {
      return !size.label || isNaN(Number(size.from)) || isNaN(Number(size.to)) || Number(size.from) >= Number(size.to);
    })[0];

    if (badSize) {
      statusLine(msg, "كل مقاس محتاج اسم، و\"من\" أصغر من \"إلى\".", "err");
      return;
    }

    var sorted = product.sizes.map(normalizeSize).sort(function (a, b) {
      return Number(a.from) - Number(b.from);
    });

    for (var i = 1; i < sorted.length; i += 1) {
      if (Number(sorted[i].from) < Number(sorted[i - 1].to)) {
        statusLine(msg, "المدى بتاع \"" + sorted[i - 1].label + "\" و\"" + sorted[i].label +
          "\" متداخل. خلي \"من\" كل مقاس أكبر من أو يساوي \"إلى\" اللي قبله.", "err");
        return;
      }
    }

    var record = {
      no: no,
      name: name,
      cat: cat,
      price: price,
      desc: desc,
      img: img,
      sizes: sorted
    };

    if (editing === null) CATALOGUE.products.push(record);
    else CATALOGUE.products[editing] = record;

    editing = null;
    var box = $("#product-form");
    if (box) { box.hidden = true; box.innerHTML = ""; }

    renderProducts();
    markDirty();
    toast("القطعة اتحفظت · لسه محتاجة تنشر", "ok");
  }










/* ==========================================================
   أحداث قائمة القطع
   تعديل، مسح، وترتيب القطع فوق وتحت
   ========================================================== */

  function initProductEvents() {
    var add = $("#a-add-product");
    if (add) {
      add.addEventListener("click", function () { openForm(null); });
    }

    document.addEventListener("click", function (event) {
      var edit = event.target.closest("[data-edit]");
      if (edit) {
        openForm(Number(edit.getAttribute("data-edit")));
        return;
      }

      var dup = event.target.closest("[data-dup]");
      if (dup) {
        var dupIndex = Number(dup.getAttribute("data-dup"));
        var original = CATALOGUE.products[dupIndex];
        if (!original) return;
        var copy = clone(original);
        var nextNo = 101;
        CATALOGUE.products.forEach(function (item) {
          var n = parseInt(item.no, 10);
          if (!isNaN(n) && n >= nextNo) nextNo = n + 1;
        });
        copy.no = String(nextNo);
        copy.name = original.name + " (نسخة)";
        CATALOGUE.products.splice(dupIndex + 1, 0, copy);
        renderProducts();
        markDirty();
        toast("اتعملت نسخة · غيّر الاسم والرقم وبعدين انشر", "ok");
        return;
      }

      var del = event.target.closest("[data-del]");
      if (del) {
        var index = Number(del.getAttribute("data-del"));
        var product = CATALOGUE.products[index];
        if (!product) return;
        askConfirm("هتمسح \"" + product.name + "\" من الكتالوج. تحب تكمل؟").then(function (yes) {
          if (!yes) return;
          CATALOGUE.products.splice(index, 1);
          renderProducts();
          markDirty();
          toast("القطعة اتمسحت · لسه محتاجة تنشر", "ok");
        });
        return;
      }

      var move = event.target.closest("[data-move]");
      if (move) {
        var from = Number(move.getAttribute("data-index"));
        var step = Number(move.getAttribute("data-move"));
        var to = from + step;
        if (to < 0 || to >= CATALOGUE.products.length) return;
        var moved = CATALOGUE.products.splice(from, 1)[0];
        CATALOGUE.products.splice(to, 0, moved);
        renderProducts();
        markDirty();
      }
    });

    var restore = $("#draft-restore");
    if (restore) {
      restore.addEventListener("click", function () {
        $("#draft-banner").hidden = true;
      });
    }

    var dropDraft = $("#draft-drop");
    if (dropDraft) {
      dropDraft.addEventListener("click", function () {
        drop(KEYS.draft);
        draft = null;
        CATALOGUE = normalize(JSON.parse(PUBLISHED));
        renderProducts();
        renderDefaults();
        updateIndicator();
        showDraftBanner();
        toast("رجعنا لآخر نسخة منشورة", "ok");
      });
    }
  }










/* ==========================================================
   المقاسات الافتراضية
   تحرير المجموعة اللي بتتنسخ لأي قطعة جديدة
   ========================================================== */

  function renderDefaults() {
    renderSizeRows($("#default-sizes-editor"), CATALOGUE.defaultSizes);
  }

  function initDefaults() {
    var add = $("#a-add-default");
    if (add) {
      add.addEventListener("click", function () {
        CATALOGUE.defaultSizes.push({ label: "", from: 0, to: 0, note: "" });
        renderDefaults();
      });
    }

    var save = $("#a-save-defaults");
    if (save) {
      save.addEventListener("click", function () {
        var msg = $("#defaults-msg");
        var bad = CATALOGUE.defaultSizes.filter(function (size) {
          return !size.label || Number(size.from) >= Number(size.to);
        })[0];

        if (bad) {
          statusLine(msg, "كل مقاس محتاج اسم، و\"من\" أصغر من \"إلى\".", "err");
          return;
        }

        markDirty();
        statusLine(msg, "اتحفظت · لسه محتاجة تنشر", "ok");
        toast("المقاسات الافتراضية اتحفظت", "ok");
      });
    }
  }










/* ==========================================================
   النشر على GitHub
   قراءة الملف من المستودع وكتابته عن طريق Contents API
   بالتوكن اللي في المتصفح بس
   ========================================================== */

  function ghSettings() {
    return read(KEYS.gh, { owner: "", repo: "", branch: "main", path: "data.js", token: "" });
  }

  function loadGithubSettings() {
    var saved = ghSettings();
    if ($("#gh-owner")) $("#gh-owner").value = saved.owner || "";
    if ($("#gh-repo")) $("#gh-repo").value = saved.repo || "";
    if ($("#gh-branch")) $("#gh-branch").value = saved.branch || "main";
    if ($("#gh-path")) $("#gh-path").value = saved.path || "data.js";
    if ($("#gh-token")) $("#gh-token").value = saved.token || "";
  }

  function readGithubForm() {
    return {
      owner: String($("#gh-owner").value || "").trim(),
      repo: String($("#gh-repo").value || "").trim(),
      branch: String($("#gh-branch").value || "main").trim(),
      path: String($("#gh-path").value || "data.js").trim(),
      token: String($("#gh-token").value || "").trim()
    };
  }

  function ghReady(settings) {
    return settings.owner && settings.repo && settings.path && settings.token;
  }

  function ghUrl(settings, path) {
    return "https://api.github.com/repos/" + settings.owner + "/" + settings.repo +
      "/contents/" + (path || settings.path) + "?ref=" + encodeURIComponent(settings.branch || "main");
  }

  function ghPut(settings, path, base64, message) {
    return fetch(ghUrl(settings, path), {
      method: "PUT",
      headers: ghHeaders(settings),
      body: JSON.stringify({
        message: message || "رفع صورة من لوحة رفيف",
        content: base64,
        branch: settings.branch || "main"
      })
    }).then(function (response) {
      if (response.status === 422) {
        throw new Error("الملف موجود بالفعل على المستودع · جرّب ترفع الصورة تاني.");
      }
      if (!response.ok) throw new Error(ghError(response));
      return response.json();
    });
  }

  function ghHeaders(settings) {
    return {
      "Authorization": "Bearer " + settings.token,
      "Accept": "application/vnd.github+json",
      "Content-Type": "application/json"
    };
  }

  function utf8ToBase64(text) {
    var bytes = new TextEncoder().encode(text);
    var binary = "";
    for (var i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return window.btoa(binary);
  }

  function base64ToUtf8(text) {
    var binary = window.atob(String(text || "").replace(/\s/g, ""));
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function ghError(response) {
    if (response.status === 401) return "التوكن غلط أو منتهي.";
    if (response.status === 403) return "التوكن مش معاه صلاحية كتابة على المستودع.";
    if (response.status === 404) return "المستودع أو المسار مش موجود · راجع اسم المستودع والمسار.";
    if (response.status === 409) return "الملف اتغير من مكان تاني · اقرا من GitHub الأول وبعدين انشر.";
    if (response.status === 422) return "GitHub رفض الطلب · راجع الفرع والمسار.";
    return "GitHub رجّع خطأ رقم " + response.status + ".";
  }

  function ghRead(settings) {
    return fetch(ghUrl(settings), { headers: ghHeaders(settings), cache: "no-store" })
      .then(function (response) {
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(ghError(response));
        return response.json();
      });
  }

  function ghWrite(settings, text, sha, message) {
    var body = {
      message: message || "تحديث بيانات الموقع من لوحة رفيف",
      content: utf8ToBase64(text),
      branch: settings.branch || "main"
    };

    if (sha) body.sha = sha;

    return fetch(ghUrl(settings), {
      method: "PUT",
      headers: ghHeaders(settings),
      body: JSON.stringify(body)
    }).then(function (response) {
      if (!response.ok) throw new Error(ghError(response));
      return response.json();
    });
  }










/* ==========================================================
   تحويل البيانات لملف data.js
   نفس شكل الملف اللي الموقع بيقراه، وبيرجع يتقرا تاني
   ========================================================== */

  var DATA_HEADER = [
    "/* ==========================================================",
    "   [1] مقدمة الملف",
    "   ----------------------------------------------------------",
    "   إيه ده: بيانات الموقع كاملة: المحل، الأقسام، المقاسات الافتراضية، والقطع.",
    "   window.RAFIF_DATA هو الاسم اللي script.js بيدور عليه عشان يقرا البيانات دي.",
    "   الملف ده بيتكتب من لوحة الإدارة (admin.html) لما تدوس (حفظ ونشر).",
    "   يعني أي تعديل تعمله هنا بإيدك، النشر الجاي من اللوحة هيكتب فوقه.",
    "   لو الملف مش موجود، الموقع بيمشي بالبيانات المكتوبة جوه script.js.",
    "   التعليقات اللي فوق كل قسم بتتشال قبل القراءة، فهي للشرح بس ومش بتأثر على البيانات.",
    "   ========================================================== */",
    ""
  ].join("\n");

  var DATA_GAP = "\n\n\n\n\n\n\n\n\n\n";

  function dataPad(text, spaces) {
    var pad = "";
    for (var i = 0; i < spaces; i += 1) pad += " ";
    return String(text).split("\n").map(function (line, index) {
      return index === 0 ? line : pad + line;
    }).join("\n");
  }

  function indentAll(text, spaces) {
    var pad = "";
    for (var i = 0; i < spaces; i += 1) pad += " ";
    return String(text).split("\n").map(function (line) {
      return line ? pad + line : line;
    }).join("\n");
  }

  function dataBanner(number, title, body) {
    var bar = "==========================================================";
    var line = "----------------------------------------------------------";
    var out = ["/* " + bar, "   [" + number + "] " + title, "   " + line];
    body.forEach(function (item) { out.push("   " + item); });
    out.push("   " + bar + " */");
    return out.join("\n");
  }

  var DATA_BODY = {
    shop: [
      "إيه ده: بيانات المحل اللي بتظهر في الموقع وفي رسالة الواتساب.",
      "name: الاسم الظاهر. phone: رقم الواتساب بصيغة دولية من غير + ومن غير مسافات.",
      "currency: العملة اللي بتتكتب جنب كل سعر. city: المدينة اللي بتظهر في التواصل.",
      "لو غيّرت الرقم هنا، كل أزرار الواتساب في الموقع هتفتح على الرقم الجديد."
    ],
    categories: [
      "إيه ده: أقسام الموقع، وكل قسم فيه أربع حاجات.",
      "id: الاسم بالإنجليزي، وهو اللي القطع بتشاور عليه في خانة cat.",
      "name: الاسم اللي الزائر بيشوفه. icon: اسم الأيقونة من أيقونات script.js.",
      "desc: سطر صغير تحت اسم القسم في كارت القسم.",
      "خد بالك: لو غيّرت id قسم، لازم تغيّره في كل قطعة تابعة له، وإلا القطعة مش هتظهر تحته."
    ],
    defaultSizes: [
      "إيه ده: المقاسات الافتراضية اللي بتتنسخ لأي قطعة جديدة.",
      "label: اسم المقاس. from: بداية المدى بالكيلو. to: نهاية المدى (النهاية مش داخلة).",
      "note: ملاحظة اختيارية بتظهر جنب المقاس، سيبها فاضية لو مفيش.",
      "تعديل القسم ده مش بيغيّر مقاسات القطع الموجودة، هو للقطع الجديدة بس."
    ],
    page: [
      "إيه ده: كل الكلام المكتوب على صفحات الموقع: العناوين والوصف والزرار والتواصل والفوتر.",
      "كل خانة ليها مكانها في الصفحة. لو الخانة اتشالت أو فضيت، الموقع بيرجع للنص الأصلي.",
      "features: بلاطات المميزات. steps.items: خطوات الشغل. sizes.notes: الكروت اللي تحت جدول المقاسات."
    ],
    theme: [
      "إيه ده: ألوان وخطوط الموقع. كل مفتاح هنا بيغذّي متغير CSS بنفس الاسم (page-bg = --t-page-bg).",
      "الألوان بصيغة #RRGGBB. المقاسات زي 3.6rem أو 34px. الأوزان 400 أو 600 أو 700 أو 800 أو 900.",
      "لو المفتاح اتشال، الجزء بيرجع للون الافتراضي اللي في style.css."
    ]
  };

  function dataProductBody(product) {
    return [
      "إيه ده: قطعة واحدة في الكتالوج: " + (product.name || "بدون اسم") + ".",
      "no: رقم القطعة، ولازم يبقى مختلف عن كل القطع التانية.",
      "cat: القسم اللي القطعة تابعة له، ولازم يطابق id قسم موجود فوق.",
      "price: السعر بالجنيه، رقم صحيح من غير فواصل ولا علامات.",
      "desc: الوصف اللي بيظهر في الكارت وفي صفحة القطعة.",
      "img: مسار صورة القطعة (اختياري). لو فاضي بتظهر أيقونة القسم ورقم القطعة.",
      "sizes: مقاسات القطعة. كل مقاس: label و from و to و note. لو مسحتها، القطعة بتاخد المقاسات الافتراضية."
    ];
  }

  function toDataFile(data) {
    var number = 2;
    var parts = [];

    parts.push(DATA_HEADER);

    parts.push([
      indentAll(dataBanner(number++, "بيانات المحل", DATA_BODY.shop), 2),
      '  "shop": ' + dataPad(JSON.stringify(data.shop, null, 2), 2) + ","
    ].join("\n"));

    parts.push([
      indentAll(dataBanner(number++, "نصوص الصفحة", DATA_BODY.page), 2),
      '  "page": ' + dataPad(JSON.stringify(data.page || {}, null, 2), 2) + ","
    ].join("\n"));

    parts.push([
      indentAll(dataBanner(number++, "المظهر", DATA_BODY.theme), 2),
      '  "theme": ' + dataPad(JSON.stringify(data.theme || {}, null, 2), 2) + ","
    ].join("\n"));

    parts.push([
      indentAll(dataBanner(number++, "الأقسام", DATA_BODY.categories), 2),
      '  "categories": ' + dataPad(JSON.stringify(data.categories, null, 2), 2) + ","
    ].join("\n"));

    parts.push([
      indentAll(dataBanner(number++, "المقاسات الافتراضية", DATA_BODY.defaultSizes), 2),
      '  "defaultSizes": ' + dataPad(JSON.stringify(data.defaultSizes, null, 2), 2) + ","
    ].join("\n"));

    parts.push([
      indentAll(dataBanner(number++, "القطع", [
        "إيه ده: الكتالوج كله. كل قطعة ليها قسم لوحدها تحت، وكل قسم بيشرح حقوله.",
        "الترتيب اللي القطع مكتوبة بيه هو الترتيب اللي بيظهر بيه في صفحة القطع.",
        "لو مسحت مقاسات قطعة، بتاخد المقاسات الافتراضية اللي فوق."
      ]), 2),
      '  "products": ['
    ].join("\n"));

    data.products.forEach(function (product, index) {
      var body = dataProductBody(product);
      var last = index === data.products.length - 1;
      var chunk = [
        indentAll(dataBanner(number++, "القطعة رقم " + product.no + " · " + (product.name || "بدون اسم"), body), 4),
        indentAll(JSON.stringify(product, null, 2), 4) + (last ? "" : ",")
      ].join("\n");
      if (last) chunk += "\n  ]";
      parts.push(chunk);
    });

    return DATA_HEADER + "\nwindow.RAFIF_DATA = {\n\n" + parts.slice(1).join(DATA_GAP + "\n") + "\n\n};\n";
  }

  function stripComments(text) {
    var out = "";
    var inString = false;
    for (var i = 0; i < text.length; i += 1) {
      var c = text.charAt(i);
      if (inString) {
        out += c;
        if (c === "\\") { out += text.charAt(i + 1); i += 1; }
        else if (c === '"') { inString = false; }
        continue;
      }
      if (c === '"') { inString = true; out += c; continue; }
      if (c === "/" && text.charAt(i + 1) === "*") {
        var end = text.indexOf("*/", i + 2);
        i = end < 0 ? text.length : end + 1;
        continue;
      }
      out += c;
    }
    return out;
  }

  function fromDataFile(text) {
    var start = text.indexOf("window.RAFIF_DATA");
    if (start < 0) throw new Error("الملف مش بصيغة data.js المتوقعة.");
    var brace = text.indexOf("{", start);
    var end = text.lastIndexOf("}");
    if (brace < 0 || end < 0) throw new Error("مش لاقي البيانات جوه الملف.");
    return JSON.parse(stripComments(text.slice(brace, end + 1)));
  }

/* ==========================================================
   أزرار النشر
   حفظ الإعدادات، القراءة من GitHub، النشر، والنسخة الاحتياطية
   ========================================================== */

  function initPublish() {
    var msg = $("#gh-msg");

    var saveSettings = $("#gh-save");
    if (saveSettings) {
      saveSettings.addEventListener("click", function () {
        var settings = readGithubForm();
        if (!settings.owner || !settings.repo) {
          statusLine(msg, "اكتب اسم المستخدم واسم المستودع الأول.", "err");
          return;
        }
        write(KEYS.gh, settings);
        statusLine(msg, "الإعدادات اتحفظت على المتصفح ده.", "ok");
        toast("إعدادات GitHub اتحفظت", "ok");
      });
    }

    var readBtn = $("#gh-test");
    if (readBtn) {
      readBtn.addEventListener("click", function () {
        var settings = readGithubForm();
        if (!ghReady(settings)) {
          statusLine(msg, "الإعدادات ناقصة · اسم المستخدم والمستودع والتوكن.", "err");
          return;
        }
        write(KEYS.gh, settings);
        statusLine(msg, "بقرا من GitHub…");
        ghRead(settings).then(function (file) {
          if (!file) {
            statusLine(msg, "مفيش ملف بالمسار ده على GitHub · أول نشر هيعمله.", "err");
            return;
          }
          var data = fromDataFile(base64ToUtf8(file.content));
          CATALOGUE = normalize(data);
          PUBLISHED = JSON.stringify(CATALOGUE);
          write(KEYS.snap, { data: CATALOGUE, at: new Date().toISOString() });
          saveDraft();
          renderAll();
          updateIndicator();
          showDraftBanner();
          statusLine(msg, "اتقرا من GitHub · اللوحة دلوقتي على آخر نسخة منشورة.", "ok");
          toast("البيانات اتقرأت من GitHub", "ok");
        }).catch(function (error) {
          statusLine(msg, error.message, "err");
        });
      });
    }

    var publish = $("#gh-publish");
    if (publish) {
      publish.addEventListener("click", function () {
        publishNow(msg);
      });
    }

    var exportBtn = $("#backup-export");
    if (exportBtn) {
      exportBtn.addEventListener("click", function () {
        var blob = new Blob([JSON.stringify(CATALOGUE, null, 2)], { type: "application/json" });
        var url = URL.createObjectURL(blob);
        var link = document.createElement("a");
        link.href = url;
        link.download = "rafif-data-" + new Date().toISOString().slice(0, 10) + ".json";
        link.click();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        statusLine($("#backup-msg"), "النسخة اتنزلت.", "ok");
      });
    }

    var importInput = $("#backup-file");
    if (importInput) {
      importInput.addEventListener("change", function () {
        var file = importInput.files && importInput.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var data = JSON.parse(String(reader.result));
            CATALOGUE = normalize(data);
            renderProducts();
            renderDefaults();
            markDirty();
            statusLine($("#backup-msg"), "الملف اتقرا · راجع وبعدين انشر.", "ok");
            toast("النسخة اتحمّلت", "ok");
          } catch (error) {
            statusLine($("#backup-msg"), "الملف مش JSON صالح.", "err");
          }
        };
        reader.readAsText(file);
      });
    }
  }

  function publishNow(msg) {
    var settings = readGithubForm();

    if (!ghReady(settings)) {
      statusLine(msg, "الإعدادات ناقصة · اسم المستخدم والمستودع والتوكن. كمّلها واضغط \"احفظ الإعدادات\".", "err");
      return;
    }

    write(KEYS.gh, settings);
    statusLine(msg, "بنشر…");

    var text = toDataFile(CATALOGUE);

    ghRead(settings).then(function (file) {
      return ghWrite(settings, text, file ? file.sha : null, "تحديث بيانات رفيف من اللوحة");
    }).then(function () {
      PUBLISHED = JSON.stringify(CATALOGUE);
      write(KEYS.snap, { data: CATALOGUE, at: new Date().toISOString() });
      saveDraft();
      write(KEYS.publish, { at: new Date().toISOString() });
      updateIndicator();
      showDraftBanner();
      renderStats();
      statusLine(msg, "اتنشر على GitHub · الموقع هياخد التعديل في ثواني.", "ok");
      toast("اتنشر على GitHub", "ok");
    }).catch(function (error) {
      statusLine(msg, error.message + " التعديلات لسه محفوظة على المتصفح.", "err");
    });
  }










/* ==========================================================
   الباسورد والأمان
   تغيير الباسورد من جوه اللوحة، وذكر عمر الباسورد الحالية
   ========================================================== */

  function updatePassAge() {
    var el = $("#pass-age");
    var saved = storedPass();
    if (!el) return;
    if (!saved) {
      el.textContent = "مفيش باسورد متخزنة على المتصفح ده.";
      return;
    }
    var at = saved.at ? new Date(saved.at) : null;
    if (!at || isNaN(at.getTime())) {
      el.textContent = "الباسورد متخزنة على المتصفح ده.";
      return;
    }
    var days = Math.max(0, Math.round((Date.now() - at.getTime()) / 86400000));
    el.textContent = "الباسورد متخزنة على المتصفح ده من " + days + " يوم · مشفّرة، مش نص عادي.";
  }

  function initSecurity() {
    var change = $("#pass-change");
    var box = $("#pass-change-box");

    if (change && box) {
      change.addEventListener("click", function () {
        box.hidden = !box.hidden;
      });
    }

    var save = $("#pass-save");
    if (save) {
      save.addEventListener("click", function () {
        var msg = $("#pass-msg");
        var next = $("#pass-new").value;
        var again = $("#pass-confirm").value;

        if (!next || next.length < 4) {
          statusLine(msg, "الباسورد قصيرة · أربع حروف على الأقل.", "err");
          return;
        }

        if (next !== again) {
          statusLine(msg, "الشيفرتين مش زي بعض.", "err");
          return;
        }

        setPass(next).then(function () {
          openSession();
          $("#pass-new").value = "";
          $("#pass-confirm").value = "";
          box.hidden = true;
          updatePassAge();
          statusLine(msg, "الباسورد اتغيرت.", "ok");
          toast("الباسورد اتغيرت", "ok");
        });
      });
    }

    var lock = $("#pass-lock");
    if (lock) {
      lock.addEventListener("click", function () {
        closeSession();
        showGate();
        toast("اللوحة اتقفلت", "ok");
      });
    }
  }










/* ==========================================================
   بدء التشغيل
   تشغيل كل الأجزاء بالترتيب، وربط التابات والأحداث
   ========================================================== */

  function initSearch() {
    var input = $("#p-search");
    if (!input) return;
    input.addEventListener("input", function () {
      productFilter = input.value;
      renderProducts();
    });
  }

  function initGuard() {
    window.addEventListener("beforeunload", function (event) {
      if (!isDirty()) return;
      event.preventDefault();
      event.returnValue = "";
    });
  }

  function init() {
    initTabs();
    initGate();
    initProductEvents();
    initCategories();
    initDefaults();
    initPageEditor();
    initTheme();
    initPublish();
    initSecurity();
    initSearch();
    initGuard();

    if (!window.RAFIF_DATA) {
      toast("مفيش ملف data.js · اللوحة بتبدأ من بيانات فاضية", "err");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
