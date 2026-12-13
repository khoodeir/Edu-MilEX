
(function(){
  // نافذة التثبيت بتاعة المتصفح: بنمسكها أول ما تجهز ونفتحها على طول لما يضغط "تثبيت البرنامج"
  var deferred = null, waiters = [];

  window.addEventListener('beforeinstallprompt', function(e){
    e.preventDefault();
    deferred = e;
    var w = waiters; waiters = [];
    w.forEach(function(fn){ fn(e); });
    toggleButtons();
  });
  window.addEventListener('appinstalled', function(){
    deferred = null;
    try{ localStorage.setItem('milexInstalled','1'); }catch(e){}
    toggleButtons();
    toast(t('تم تثبيت البرنامج ✓', 'App installed ✓'));
  });

  // تسجيل الـ Service Worker فورًا (مش بعد load) عشان المتصفح يجهّز التثبيت بدري
  if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')){
    navigator.serviceWorker.register('./sw.js').catch(function(){});
  }

  function lang(){ return (document.documentElement.getAttribute('lang') || 'ar').indexOf('en') === 0 ? 'en' : 'ar'; }
  function t(ar, en){ return lang() === 'en' ? en : ar; }
  function standalone(){
    return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function isIOS(){
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  // لو البرنامج شغّال كتطبيق مثبّت: نخفي زرار التثبيت
  function toggleButtons(){
    var hide = standalone();
    document.querySelectorAll('[data-install]').forEach(function(b){ b.style.display = hide ? 'none' : ''; });
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', toggleButtons); else toggleButtons();

  function toast(msg){
    var old = document.getElementById('milexInstallToast'); if(old) old.remove();
    var d = document.createElement('div'); d.id = 'milexInstallToast'; d.textContent = msg;
    d.setAttribute('dir', lang() === 'en' ? 'ltr' : 'rtl');
    d.style.cssText = 'position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:10000;max-width:90vw;background:#0B3A87;color:#fff;padding:12px 20px;border-radius:12px;font:700 14px Cairo,Inter,sans-serif;box-shadow:0 10px 30px rgba(6,31,85,.35);text-align:center;line-height:1.7';
    document.body.appendChild(d);
    setTimeout(function(){ d.remove(); }, 4500);
  }

  // لو المتصفح لسه مجهّزش نافذة التثبيت، نستنى شوية بدل ما نطلع رسالة
  function waitForPrompt(ms){
    if(deferred) return Promise.resolve(deferred);
    return new Promise(function(res){
      var done = false;
      waiters.push(function(e){ if(!done){ done = true; res(e); } });
      setTimeout(function(){ if(!done){ done = true; res(null); } }, ms);
    });
  }

  function fire(p){
    deferred = null;
    try{
      p.prompt();
      if(p.userChoice) p.userChoice.then(function(c){
        if(c && c.outcome === 'accepted') try{ localStorage.setItem('milexInstalled','1'); }catch(e){}
      }).catch(function(){});
    }catch(e){}
  }

  window.MILEX_INSTALL = {
    start: function(role, btn){
      try{ if(role) localStorage.setItem('milexInstallRole', role); }catch(e){}
      if(standalone()){ toast(t('البرنامج متثبّت وشغّال دلوقتي', 'The app is already installed')); return; }

      if(deferred){ fire(deferred); return; }

      // آيفون/آيباد: أبل مش بتسمح لأي موقع يثبّت نفسه بزرار — لازم من زرار المشاركة في Safari
      if(isIOS()){ toast(t('على الأيفون: زرار المشاركة ⬆ ← «إضافة إلى الشاشة الرئيسية»', 'On iPhone: Share ⬆ → "Add to Home Screen"')); return; }

      btn = btn || (document.activeElement && document.activeElement.hasAttribute && document.activeElement.hasAttribute('data-install') ? document.activeElement : null);
      var oldText = btn ? btn.textContent : '';
      if(btn){ btn.disabled = true; btn.textContent = t('جاري التجهيز...', 'Preparing...'); }
      waitForPrompt(5000).then(function(p){
        if(btn){ btn.disabled = false; btn.textContent = oldText; }
        if(p){ fire(p); return; }
        try{ if(localStorage.getItem('milexInstalled') === '1'){ toast(t('البرنامج متثبّت بالفعل على الجهاز ده — افتحه من الشاشة الرئيسية', 'Already installed on this device — open it from your home screen')); return; } }catch(e){}
        toast(t('المتصفح ده مش بيدعم التثبيت المباشر — افتح الموقع من Chrome أو Edge', 'This browser can\'t install directly — open the site in Chrome or Edge'));
      });
    }
  };
})();
