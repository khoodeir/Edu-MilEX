/* MilEX — تذكّر الدخول على الجهاز + رجوع آمن
   - لازم يتحمّل أول سكريبت في <head> (قبل أي فحص للجلسة).
   - جلسة المدرس/المساعد كانت بتتخزّن في sessionStorage (بتضيع مع كل تاب/إغلاق).
     هنا بنحتفظ بنسخة منها في localStorage ونرجّعها تلقائي، فالدخول بيبقى مرة واحدة لكل جهاز.
   - الخروج الفعلي (تسجيل الخروج) بيمسح النسخة دي، فتتطلب بيانات الدخول من جديد. */
(function(){
  if(window.__mxSession) return;
  window.__mxSession = true;

  var ss, ls;
  try{ ss = window.sessionStorage; ls = window.localStorage; }catch(e){ return; }

  var PREFIX   = 'mxp:';
  var KEYS     = ['milexTeacherSession','milexAssistantSession','milexStaff','milexActiveRole'];
  var EXP_KEYS = ['milexTeacherSession','milexAssistantSession'];
  var LIFETIME = 365 * 24 * 60 * 60 * 1000;            // سنة (بيتجدّد مع كل دخول)
  var SB_KEY   = 'sb-evbjulsahncllewwvlxp-auth-token'; // جلسة Supabase الدائمة

  function isKey(k){ return KEYS.indexOf(k) >= 0; }
  function hasExp(k){ return EXP_KEYS.indexOf(k) >= 0; }

  function extend(raw){
    try{
      var d = JSON.parse(raw) || {};
      d.exp = Date.now() + LIFETIME;
      return JSON.stringify(d);
    }catch(e){ return raw; }
  }

  /* 1) رجّع الجلسة المحفوظة (لو لسه جلسة Supabase موجودة على الجهاز) */
  try{
    var signedIn = !!ls.getItem(SB_KEY);
    KEYS.forEach(function(k){
      if(ss.getItem(k) != null) return;
      var raw = ls.getItem(PREFIX + k);
      if(raw == null) return;
      if(!signedIn){ ls.removeItem(PREFIX + k); return; }
      if(hasExp(k)){
        var d = JSON.parse(raw);
        if(!d || !d.exp || Date.now() >= d.exp){ ls.removeItem(PREFIX + k); return; }
      }
      ss.setItem(k, raw);
    });
  }catch(e){}

  /* 2) أي كتابة/مسح للمفاتيح دي في sessionStorage بتتنسخ في localStorage */
  try{
    var P = Object.getPrototypeOf(ss);
    var _set = P.setItem, _rem = P.removeItem, _clr = P.clear;

    P.setItem = function(k, v){
      if(this === ss && isKey(k)){
        if(hasExp(k)) v = extend(v);
        try{ ls.setItem(PREFIX + k, String(v)); }catch(e){}
      }
      return _set.call(this, k, v);
    };
    P.removeItem = function(k){
      if(this === ss && isKey(k)){ try{ ls.removeItem(PREFIX + k); }catch(e){} }
      return _rem.call(this, k);
    };
    P.clear = function(){
      if(this === ss){ KEYS.forEach(function(k){ try{ ls.removeItem(PREFIX + k); }catch(e){} }); }
      return _clr.call(this);
    };
  }catch(e){}

  /* 3) رجوع للصفحة اللي قبلها فقط (ولو مفيش صفحة قبلها من التطبيق → الصفحة الرئيسية) */
  window.milexBack = function(fallback){
    fallback = fallback || 'index.html';
    var same = false;
    try{ same = !!document.referrer && new URL(document.referrer).origin === location.origin; }catch(e){}
    if(same && history.length > 1){ history.back(); }
    else{ location.href = fallback; }
  };
})();

/* MilEX — جلب كل الصفوف مهما كان عددها
   Supabase بيرجّع 1000 صف بالكتير في الطلب الواحد، فلما عدد الطلاب أو الدرجات يعدّي 1000
   القوايم كانت هتتقطع من غير ما حد ياخد باله. هنا أي طلب قراءة لجدول (من غير limit/range)
   بيتجاب على صفحات ويتجمع تلقائي — من غير ما نغيّر أي كود في الصفحات. */
(function(){
  if(window.__mxPager || !window.fetch) return;
  window.__mxPager = true;
  var PAGE = 1000, MAX_PAGES = 200;
  var _fetch = window.fetch.bind(window);

  function hdrGet(h, k){
    if(!h) return null;
    if(typeof Headers !== 'undefined' && h instanceof Headers) return h.get(k);
    if(Array.isArray(h)){ for(var i=0;i<h.length;i++) if(String(h[i][0]).toLowerCase()===k) return h[i][1]; return null; }
    for(var key in h) if(key.toLowerCase()===k) return h[key];
    return null;
  }
  function eligible(url, opts){
    if(typeof url !== 'string' || url.indexOf('/rest/v1/') < 0 || url.indexOf('/rest/v1/rpc/') >= 0) return false;
    var m = String((opts && opts.method) || 'GET').toUpperCase();
    if(m !== 'GET') return false;
    var q = url.split('?')[1] || '';
    if(/(^|&)(limit|offset)=/.test(q)) return false;
    var h = opts && opts.headers;
    if(hdrGet(h,'range')) return false;
    if(/vnd\.pgrst\.object/.test(hdrGet(h,'accept') || '')) return false;
    return true;
  }
  function withRange(opts, a, b){
    var o = Object.assign({}, opts || {});
    var h = new Headers((opts && opts.headers) || {});
    h.set('Range-Unit', 'items'); h.set('Range', a + '-' + b);
    o.headers = h; return o;
  }

  window.fetch = async function(input, opts){
    var url = typeof input === 'string' ? input : (input && input.url);
    if(typeof input !== 'string' || !eligible(url, opts)) return _fetch(input, opts);
    var first = await _fetch(input, withRange(opts, 0, PAGE - 1));
    if(!first.ok) return first;
    var rows;
    try{ rows = await first.clone().json(); }catch(e){ return first; }
    if(!Array.isArray(rows) || rows.length < PAGE) return first;
    for(var p = 1; p < MAX_PAGES; p++){
      var r = await _fetch(input, withRange(opts, p * PAGE, (p + 1) * PAGE - 1));
      if(!r.ok) break;
      var more; try{ more = await r.json(); }catch(e){ break; }
      if(!Array.isArray(more) || !more.length) break;
      rows = rows.concat(more);
      if(more.length < PAGE) break;
    }
    var headers = new Headers(first.headers);
    var cr = headers.get('content-range');
    if(cr){ var tot = cr.split('/')[1] || '*'; headers.set('content-range', '0-' + (rows.length - 1) + '/' + tot); }
    return new Response(JSON.stringify(rows), { status: 200, statusText: 'OK', headers: headers });
  };
})();
