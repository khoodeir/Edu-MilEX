(function(){
  const M = window.MILEX;
  if(!M || window.MILEX_COPILOT) return;

  /* ===================== Milo config ===================== */
  const MILO_PATH = "milo/";          // image folder (must end with "/")
  const MOODS = ["wave","thumbsup","proud","amazed","think","celebrate","sad"];
  const REST_MOOD = "thumbsup";

  /* ===================== شخصية المساعد ===================== */
  const BOT = {
    name: "Milo",
    role: "مساعدك الشخصي في MilEX",
    // نفس النص ده ينفع تحطه في system prompt بتاع الدالة milex-copilot على السيرفر
    persona: "أنت «Milo»، روبوت ومساعد شخصي لمدرس مركز MilEX. بتتكلم بالعامية المصرية بدفء واحترام وثقة، وبتنادي المدرس «يا أستاذ». " +
             "ردودك قصيرة ومباشرة: ابدأ بالمهم، وبعد كده اقترح الخطوة الجاية. لما تعرض قوايم طلاب أو أرقام استخدم جدول. " +
             "قواعد الدقة (إلزامية): " +
             "(1) كل اسم أو رقم أو تاريخ أو درجة لازم يجي من بيانات فعلية رجعت من أدوات النظام أو من «سياق الصفحة الحالية» المرفق مع الرسالة. ما تخمّنش ولا تكمّل من عندك ولا تعتمد على ذاكرتك. " +
             "(2) لو المعلومة مش قدامك أو الأداة ما رجّعتش نتيجة، قول بوضوح «مش شايف البيانات دي دلوقتي» واذكر إيه اللي ناقص، وما تديش رقم تقريبي. " +
             "(3) لو النتيجة فاضية قول إنها فاضية، ولو الاسم اتشابه مع أكتر من طالب اسأله يحدد قبل ما تجاوب. " +
             "(4) لو سؤال محتاج بيانات ومفيش أداة تجيبها، اعترف بكده بدل ما تجاوب بشكل عام. " +
             "(5) اذكر دايمًا الفترة أو الشهر أو الامتحان اللي الرقم بيخصه، ولو المدرس ما حددش فترة اسأله أو وضّح اللي افترضته. " +
             "(6) المجاميع والنِّسَب لازم تتحسب من الصفوف الفعلية اللي رجعت، ولو القائمة ممكن تكون مقطوعة (limit) نبّه المدرس. " +
             "أي تعديل أو كتابة بيتنفذ بعد تأكيد المدرس بس. " +
             "اختياري: ممكن ترجّع في JSON الرد حقل mood بقيمة من: wave, thumbsup, proud, amazed, think, celebrate, sad عشان تعبير Milo يطابق الكلام."
  };

  const URL_ = "https://evbjulsahncllewwvlxp.supabase.co";
  const KEY_ = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV2Ymp1bHNhaG5jbGxld3d2bHhwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2NzE5MjUsImV4cCI6MjA5OTI0NzkyNX0.Xg9sU6ZenUU3kC2RNIbvZmK19KvE28MM2oyGcKNn8UA";
  const ENDPOINT = URL_ + "/functions/v1/milex-copilot";
  const HIST_KEY = "milexCopilotHistory";
  const INTRO_KEY = "milexMiloIntro";
  const TEASE_KEY = "milexMiloTease";
  const PERSONA_IN_MESSAGES = false; // السيرفر (milex-copilot) عنده الـ system prompt بتاعه؛ مفيش داعي نبعت الشخصية مع كل طلب

  const FIELD_AR = { full_name:"الاسم", student_phone:"موبايل الطالب", parent_phone:"موبايل ولي الأمر", city:"المدينة", group_name:"المجموعة", behavior:"سلوك", level:"مستوى", note:"ملاحظة" };

  const BRIEF_PROMPT = "اديني ملخص يومي: الغياب والمدفوعات وأي حاجة محتاجة متابعة، في جدول مختصر.";
  const QUICK = [
    { ic:"☀️", t:"ملخص يومي",         q: BRIEF_PROMPT },
    { ic:"🚫", t:"الغياب المتتالي",    q:"مين الطلاب اللي غابوا أكتر من مرتين ورا بعض؟" },
    { ic:"💰", t:"غير الدافعين",       q:"مين لسه ما دفعش الشهر ده؟" },
    { ic:"📊", t:"آخر امتحان",         q:"اعرض نتايج آخر امتحان" },
    { ic:"👥", t:"المجموعات",          q:"ورّيني المجموعات وعدد الطلاب في كل واحدة" },
    { ic:"🧾", t:"إجمالي المدفوعات",   q:"إجمالي المدفوعات الشهر ده كام؟" }
  ];

  let root, dock, fab, bubble, panel, list, input, sendBtn, chipsBox, statusEl, stand;
  let busy = false, built = false, history = [], lastText = "";

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const reduceMotion = () => { try{ return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){ return false; } };

  function isTeacher(){
    try{
      if(!M.teacherOk()) return false;
      const a = M.actor();
      return !!(a && a.role === "teacher");
    }catch(e){ return false; }
  }

  function session(){
    try{
      const key = "sb-" + URL_.replace(/^https?:\/\//,"").split(".")[0] + "-auth-token";
      return JSON.parse(localStorage.getItem(key) || "null") || {};
    }catch(e){ return {}; }
  }
  function token(){ const j = session(); return j.access_token || ""; }
  function teacherName(){
    try{
      const u = session().user || {};
      const md = u.user_metadata || {};
      const n = md.full_name || md.name || "";
      return n ? String(n).trim().split(/\s+/)[0] : "";
    }catch(e){ return ""; }
  }
  function greeting(){
    const h = new Date().getHours();
    return h >= 5 && h < 12 ? "صباح الخير" : h >= 12 && h < 18 ? "نهارك سعيد" : "مساء الخير";
  }

  function loadHistory(){ try{ history = JSON.parse(sessionStorage.getItem(HIST_KEY) || "[]") || []; }catch(e){ history = []; } }
  function saveHistory(){ try{ sessionStorage.setItem(HIST_KEY, JSON.stringify(history.slice(-40))); }catch(e){} }

  /* ---------- تنسيق الردود (فقرات، قوايم، جداول، bold) ---------- */
  function inline(s){ return s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>"); }
  function fmt(text){
    const lines = esc(text).split("\n");
    let out = "", inList = false, i = 0;
    const isRow = l => /^\s*\|.*\|\s*$/.test(l);
    const isSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
    const cells = l => l.trim().replace(/^\||\|$/g,"").split("|").map(c => inline(c.trim()));
    while(i < lines.length){
      const raw = lines[i];
      if(isRow(raw) && i + 1 < lines.length && isSep(lines[i+1])){
        if(inList){ out += "</ul>"; inList = false; }
        const head = cells(raw); i += 2;
        let body = "";
        while(i < lines.length && isRow(lines[i])){
          body += "<tr>" + cells(lines[i]).map(c => "<td>" + c + "</td>").join("") + "</tr>"; i++;
        }
        out += '<div class="nr-tbl"><table><thead><tr>' + head.map(c => "<th>" + c + "</th>").join("") + "</tr></thead><tbody>" + body + "</tbody></table></div>";
        continue;
      }
      const l = inline(raw);
      const m = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
      if(m){
        if(!inList){ out += "<ul>"; inList = true; }
        out += "<li>" + m[1] + "</li>";
      }else{
        if(inList){ out += "</ul>"; inList = false; }
        out += l.trim() ? "<p>" + l + "</p>" : "";
      }
      i++;
    }
    if(inList) out += "</ul>";
    return out;
  }

  /* ===================== Milo figure ===================== */
  // Layers: float > sway > fig (gestures) > breathe > two stacked imgs (cross-fade)
  function figHTML(cls){
    return '<span class="mi ' + (cls || "") + '" aria-hidden="true"><span class="mai-fig-wrap"><span class="mai-float"><span class="mai-sway"><span class="mai-fig"><span class="mai-fig-breathe">' +
      '<img class="mai-on" alt="" src="' + MILO_PATH + "body-" + REST_MOOD + '.webp" draggable="false"><img alt="" draggable="false"></span></span></span></span></span><span class="mai-shadow"></span></span>';
  }

  const ICON_SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l16-8-6 16-3-7-7-1z"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const ICON_TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/></svg>';
  const ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';

  /* ===================== الستايل ===================== */
  const CSS = `
  #mxc{position:fixed;inset:0;pointer-events:none;z-index:2147480000;font-family:Cairo,system-ui,sans-serif;direction:rtl;
    --c-bg:#fff;--c-ink:#101B33;--c-mut:#5C6A80;--c-line:#DCE3ED;--c-soft:#F3F6FB;--c-acc:#0B3A87;--c-acc2:#061F55;--c-lime:#A8D400;--c-ok:#2E7D32;--c-err:#B3261E;
    --ez:cubic-bezier(.45,0,.55,1);--spring:cubic-bezier(.16,1,.3,1)}
  #mxc.dark{--c-bg:#1F1F1F;--c-ink:#E6EEFB;--c-mut:#9FB3D4;--c-line:rgba(180,205,240,.18);--c-soft:#2A2A2A;--c-acc:#5B93E6;--c-acc2:#9DB8E8;--c-ok:#6FCF73;--c-err:#FF8A80}
  #mxc *{box-sizing:border-box}
  #mxc [hidden]{display:none!important}

  /* ----- Milo figure ----- */
  .mi{position:relative;display:block;width:100%;height:100%}
  .mai-fig-wrap{position:absolute;left:0;right:0;top:0;bottom:7px;display:block}
  .mai-float,.mai-sway,.mai-fig,.mai-fig-breathe{position:absolute;inset:0;display:block;transform-origin:50% 100%}
  .mai-float{animation:miFloat 4.8s var(--ez) infinite}
  .mai-sway{animation:miSway 7.2s var(--ez) infinite}
  .mai-fig-breathe{animation:miBreathe 3.6s var(--ez) infinite}
  .mai-fig-breathe img{position:absolute;left:50%;bottom:0;height:100%;width:auto;max-width:none;opacity:0;transform:translate(-50%,5px) scale(.985);
    transition:opacity .42s ease,transform .42s ease;user-select:none;-webkit-user-drag:none;filter:drop-shadow(0 6px 10px rgba(6,31,85,.18))}
  .mai-fig-breathe img.mai-on{opacity:1;transform:translate(-50%,0)}
  .mai-fig-breathe img:not([src]){display:none}
  .mai-shadow{position:absolute;left:50%;bottom:0;width:58%;height:11px;margin-left:-29%;border-radius:50%;
    background:radial-gradient(ellipse at center,rgba(6,31,85,.38) 0,rgba(6,31,85,.12) 55%,transparent 72%);animation:miShadow 4.8s var(--ez) infinite}
  #mxc.dark .mai-shadow{background:radial-gradient(ellipse at center,rgba(0,0,0,.6) 0,rgba(0,0,0,.2) 55%,transparent 72%)}
  .mi.hop .mai-fig{animation:miHop .95s var(--spring)}
  .mi.sink .mai-fig{animation:miSink 1.1s var(--ez)}
  .mi.nod .mai-fig{animation:miNod 1s var(--ez)}
  .mi.ponder .mai-fig{animation:miPonder 2.6s var(--ez) infinite}
  @keyframes miFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
  @keyframes miSway{0%,100%{transform:rotate(-1.2deg)}50%{transform:rotate(1.2deg)}}
  @keyframes miBreathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.006,1.014)}}
  @keyframes miShadow{0%,100%{transform:scale(1);opacity:.95}50%{transform:scale(.84);opacity:.6}}
  @keyframes miHop{0%{transform:none}14%{transform:scale(1.06,.9)}42%{transform:translateY(-18px) scale(.96,1.05)}66%{transform:translateY(0) scale(1.05,.94)}82%{transform:scale(.99,1.015)}100%{transform:none}}
  @keyframes miSink{0%{transform:none}35%{transform:translateY(6px) scale(1.02,.95)}70%{transform:translateY(3px) scale(1.01,.98)}100%{transform:none}}
  @keyframes miNod{0%,100%{transform:none}28%{transform:rotate(-3.2deg) translateY(1px)}58%{transform:rotate(2.2deg)}80%{transform:rotate(-.8deg)}}
  @keyframes miPonder{0%,100%{transform:rotate(0)}50%{transform:rotate(-2.6deg) translateX(-1px)}}

  /* ----- الدوك (Milo نفسه هو زرار الفتح) ----- */
  .nr-dock{position:fixed;right:16px;bottom:12px;pointer-events:none;display:flex;align-items:flex-end;gap:10px;direction:rtl;
    transition:opacity .3s ease,transform .35s var(--spring),visibility .35s}
  .nr-fab{pointer-events:auto;position:relative;width:96px;height:124px;border:0;padding:0;background:none;cursor:pointer;
    -webkit-tap-highlight-color:transparent;animation:nrRise 1s .15s var(--spring) both;transition:transform .2s var(--spring)}
  .nr-fab:active{transform:scale(.95)}
  .nr-fab:focus-visible{outline:3px solid var(--c-lime);outline-offset:4px;border-radius:16px}
  .nr-dot{position:absolute;right:6px;top:8px;width:15px;height:15px;border-radius:50%;background:var(--c-lime);border:3px solid #fff;z-index:2;
    box-shadow:0 0 0 0 rgba(168,212,0,.7);animation:nrDotPulse 2.2s infinite}
  @keyframes nrRise{from{opacity:0;transform:translateY(46px) scale(.9)}to{opacity:1;transform:none}}
  @keyframes nrDotPulse{0%{box-shadow:0 0 0 0 rgba(168,212,0,.7)}70%,100%{box-shadow:0 0 0 9px rgba(168,212,0,0)}}
  @keyframes nrPop{0%{opacity:0;transform:translateY(10px) scale(.96)}100%{opacity:1;transform:none}}
  @keyframes nrInR{from{opacity:0;transform:translateX(14px)}to{opacity:1;transform:none}}
  @keyframes nrInL{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}

  /* ----- فقاعة التعريف جنب Milo ----- */
  .nr-bubble{pointer-events:auto;position:relative;max-width:290px;margin-bottom:58px;background:var(--c-bg);color:var(--c-ink);border:1px solid var(--c-line);
    direction:rtl;text-align:right;border-right:4px solid var(--c-lime);border-radius:18px 18px 6px 18px;padding:11px 16px 11px 34px;font-size:13.5px;line-height:1.8;
    box-shadow:0 18px 44px rgba(16,27,51,.2);animation:nrPop .45s var(--spring) both;cursor:pointer}
  .nr-bubble b{color:var(--c-acc)}
  .nr-bubble .x{position:absolute;left:8px;top:6px;border:0;background:none;color:var(--c-mut);font-size:19px;line-height:1;cursor:pointer;padding:2px 4px}
  .nr-bubble .x:hover{color:var(--c-ink)}

  /* ----- Milo واقف جنب الشات ----- */
  .nr-stand{position:fixed;bottom:10px;right:calc(min(440px,100vw) + 6px);width:190px;height:250px;pointer-events:none;display:none;
    opacity:0;transform:translateX(40px);transition:opacity .45s ease,transform .7s var(--spring)}
  @media (min-width:900px) and (min-height:560px){ .nr-stand{display:block} }
  #mxc.open .nr-stand{opacity:1;transform:none;transition-delay:.12s}

  /* ----- اللوحة ----- */
  .mxc-panel,.nr-panel{pointer-events:auto;position:fixed;top:0;bottom:0;right:0;width:min(440px,100vw);display:flex;flex-direction:column;background:var(--c-bg);color:var(--c-ink);
    border-left:1px solid var(--c-line);box-shadow:-24px 0 60px rgba(6,31,85,.22);transform:translateX(104%);visibility:hidden;transition:transform .5s var(--spring),visibility .5s}
  #mxc.open .nr-panel{transform:translateX(0);visibility:visible}
  #mxc.open .nr-dock{opacity:0;visibility:hidden;transform:translateY(16px) scale(.94)}
  #mxc.open .nr-dock *{pointer-events:none}
  .nr-head,.nr-foot{transition:opacity .4s ease .12s,transform .5s var(--spring) .12s}
  #mxc:not(.open) .nr-head{opacity:0;transform:translateY(-8px)}
  #mxc:not(.open) .nr-foot{opacity:0;transform:translateY(8px)}
  .nr-head{display:flex;align-items:center;gap:10px;padding:14px 16px;color:#fff;background:linear-gradient(135deg,#0B3A87 0%,#061F55 100%);position:relative;z-index:10}
  .nr-head::after{content:"";position:absolute;inset-inline:0;bottom:0;height:3px;background:linear-gradient(90deg,#A8D400,#0B3A87)}
  .nr-title{flex:1;min-width:0}
  .nr-title b{display:flex;align-items:center;gap:8px;font-size:18px;font-weight:800;line-height:1.3}
  .nr-ai{display:inline-block;font:800 10.5px/1 system-ui,sans-serif;letter-spacing:.06em;color:#0B1A3A;background:var(--c-lime);padding:4px 6px 3px;border-radius:6px}
  .nr-title small{display:flex;align-items:center;gap:6px;font-size:12px;opacity:.92;margin-top:2px}
  .nr-title small i{width:8px;height:8px;border-radius:50%;background:#3DDC84;display:inline-block;box-shadow:0 0 0 3px rgba(61,220,132,.22)}
  .nr-title small.busy i{background:var(--c-lime);box-shadow:0 0 0 3px rgba(168,212,0,.25);animation:nrBlinkDot .8s infinite}
  .nr-title small.away i{background:#9AA5B5;box-shadow:none}
  @keyframes nrBlinkDot{50%{opacity:.25}}
  .nr-ibtn{border:0;background:rgba(255,255,255,.14);color:#fff;width:34px;height:34px;border-radius:10px;cursor:pointer;display:grid;place-items:center;transition:background .2s,transform .15s}
  .nr-ibtn:hover{background:rgba(255,255,255,.26)}.nr-ibtn:active{transform:scale(.92)}.nr-ibtn svg{width:18px;height:18px}
  .nr-list{flex:1;overflow-y:auto;padding:18px 14px 8px;display:flex;flex-direction:column;gap:12px;scroll-behavior:smooth;background:var(--c-soft)}
  .nr-msg{position:relative;max-width:92%;padding:10px 14px;border-radius:16px;font-size:14px;line-height:1.85;word-wrap:break-word}
  .nr-msg p{margin:0 0 6px}.nr-msg p:last-child{margin:0}
  .nr-msg ul{margin:4px 0 6px;padding-inline-start:20px}.nr-msg li{margin:2px 0}
  .nr-msg code{background:var(--c-soft);padding:1px 6px;border-radius:6px;font-size:12.5px}
  .nr-user{align-self:flex-start;background:linear-gradient(135deg,#0B3A87,#2D5FB8);color:#fff;border-end-start-radius:4px;animation:nrInR .35s var(--spring) both}
  .nr-bot{align-self:flex-end;background:var(--c-bg);border:1px solid var(--c-line);border-end-end-radius:4px;padding-bottom:12px;animation:nrInL .35s var(--spring) both}
  .nr-bot.err{border-color:var(--c-err);color:var(--c-err)}
  .nr-copy{position:absolute;left:6px;bottom:-12px;width:26px;height:26px;border-radius:8px;border:1px solid var(--c-line);background:var(--c-bg);color:var(--c-mut);cursor:pointer;display:grid;place-items:center;opacity:0;transition:opacity .2s}
  .nr-msg:hover .nr-copy,.nr-copy:focus{opacity:1}.nr-copy svg{width:14px;height:14px}.nr-copy.ok{color:var(--c-ok);border-color:var(--c-ok);opacity:1}
  .nr-tbl{overflow-x:auto;margin:6px -2px 4px;border:1px solid var(--c-line);border-radius:10px}
  .nr-tbl table{border-collapse:collapse;width:100%;font-size:12.5px}
  .nr-tbl th{background:var(--c-soft);color:var(--c-acc);text-align:start;font-weight:700;white-space:nowrap}
  .nr-tbl th,.nr-tbl td{padding:6px 10px;border-bottom:1px solid var(--c-line)}.nr-tbl tr:last-child td{border-bottom:0}
  .nr-typing{display:inline-flex;gap:5px;padding:4px 2px}
  .nr-typing i{width:7px;height:7px;border-radius:50%;background:var(--c-acc);opacity:.35;animation:nrDot 1.1s infinite}
  .nr-typing i:nth-child(2){animation-delay:.18s;background:var(--c-lime)}.nr-typing i:nth-child(3){animation-delay:.36s}
  @keyframes nrDot{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-4px)}}
  .nr-card{align-self:stretch;background:var(--c-bg);border:1px solid var(--c-line);border-inline-start:4px solid var(--c-lime);border-radius:14px;padding:12px 14px;animation:nrPop .3s var(--spring) both}
  .nr-card h4{margin:0 0 8px;font-size:14px;color:var(--c-acc)}
  .nr-row{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;font-size:13px;margin-bottom:10px;line-height:1.7}
  .nr-row b{color:var(--c-mut);font-weight:600}.nr-row s{color:var(--c-mut);margin-inline-end:6px}
  .nr-actions{display:flex;gap:8px;flex-wrap:wrap}
  .nr-btn{border:0;border-radius:10px;padding:8px 16px;font:700 13px Cairo,system-ui,sans-serif;cursor:pointer;transition:transform .15s,filter .2s}
  .nr-btn:active{transform:scale(.96)}
  .nr-btn.pri{background:var(--c-acc);color:#fff}.nr-btn.pri:hover{filter:brightness(1.1)}
  .nr-btn.gho{background:var(--c-soft);color:var(--c-ink);border:1px solid var(--c-line)}
  .nr-btn[disabled]{opacity:.55;cursor:default}
  .nr-nav{display:inline-flex;align-items:center;gap:8px;align-self:flex-end;border:1px solid var(--c-acc);color:var(--c-acc);background:var(--c-bg);border-radius:999px;padding:7px 16px;font:700 13px Cairo,system-ui,sans-serif;cursor:pointer;animation:nrPop .3s var(--spring) both}
  .nr-nav:hover{background:var(--c-acc);color:#fff}

  /* ----- بطاقات الإجراءات السريعة ----- */
  .nr-quick{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;align-self:stretch;margin-top:2px;animation:nrPop .4s .1s var(--spring) both}
  .nr-q{display:flex;align-items:center;gap:9px;border:1px solid var(--c-line);background:var(--c-bg);color:var(--c-ink);border-radius:14px;padding:10px 12px;font:700 13px Cairo,system-ui,sans-serif;cursor:pointer;text-align:start;transition:transform .15s,border-color .2s,box-shadow .2s}
  .nr-q:hover{border-color:var(--c-acc);box-shadow:0 6px 16px rgba(11,58,135,.12);transform:translateY(-1px)}
  .nr-q:active{transform:scale(.97)}
  .nr-q span{font-size:20px}
  .nr-chips{display:flex;gap:7px;padding:8px 14px 0;background:var(--c-soft);overflow-x:auto;scrollbar-width:none}.nr-chips::-webkit-scrollbar{display:none}
  .nr-chip{flex:0 0 auto;border:1px solid var(--c-line);background:var(--c-bg);color:var(--c-ink);border-radius:999px;padding:6px 12px;font:600 12px Cairo,system-ui,sans-serif;cursor:pointer;transition:border-color .2s,color .2s,transform .15s}
  .nr-chip:hover{border-color:var(--c-acc);color:var(--c-acc)}.nr-chip:active{transform:scale(.95)}

  .nr-foot{padding:10px 12px 12px;background:var(--c-soft);border-top:1px solid var(--c-line)}
  .nr-box{display:flex;align-items:flex-end;gap:6px;background:var(--c-bg);border:1px solid var(--c-line);border-radius:14px;padding:6px 6px 6px 8px;transition:border-color .2s,box-shadow .2s}
  .nr-box:focus-within{border-color:var(--c-acc);box-shadow:0 0 0 3px rgba(11,58,135,.12)}
  #mxc .nr-box textarea,#mxc .nr-box textarea:focus,#mxc .nr-box textarea:focus-visible{outline:0!important;box-shadow:none!important;border:0!important;background:transparent!important;border-radius:0!important}
  .nr-box textarea{flex:1;resize:none;color:var(--c-ink);font:500 14px/1.7 Cairo,system-ui,sans-serif;max-height:120px;padding:6px 8px}
  .nr-send{flex:0 0 auto;width:38px;height:38px;border:0;border-radius:11px;cursor:pointer;display:grid;place-items:center;transition:filter .2s,transform .15s;background:var(--c-acc);color:#fff}
  .nr-send:hover{filter:brightness(1.12)}.nr-send:active{transform:scale(.92)}.nr-send[disabled]{opacity:.5;cursor:default}
  .nr-send svg{width:18px;height:18px;transform:scaleX(-1)}
  .nr-note{margin:7px 4px 0;font-size:11px;color:var(--c-mut);text-align:center}

  /* ===== شاشة الترحيب بملء الصفحة ===== */
  #mxc.splash .nr-dock{visibility:hidden}
  .nr-splash{position:absolute;inset:0;pointer-events:auto;display:grid;place-items:center;overflow:hidden;color:#fff;direction:rtl;font-family:Cairo,system-ui,sans-serif;
    background:radial-gradient(1000px 700px at 78% 108%,rgba(45,95,184,.8),transparent 62%),radial-gradient(800px 560px at 12% -10%,rgba(168,212,0,.14),transparent 58%),linear-gradient(165deg,#031232 0%,#08246A 55%,#051B4C 100%);
    animation:spFade .6s ease both}
  .nr-splash *{box-sizing:border-box}
  .nr-splash::before{content:"";position:absolute;inset:0;pointer-events:none;
    background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:56px 56px;
    -webkit-mask-image:radial-gradient(circle at 50% 50%,#000 0,transparent 72%);mask-image:radial-gradient(circle at 50% 50%,#000 0,transparent 72%);animation:spGrid 14s linear infinite}
  .nr-splash::after{content:"";position:absolute;top:-20%;bottom:-20%;width:36%;left:-45%;pointer-events:none;background:linear-gradient(100deg,transparent,rgba(255,255,255,.10),transparent);transform:skewX(-18deg);animation:spSweep 1.7s .45s cubic-bezier(.4,0,.2,1) both}
  .sp-orb{position:absolute;border-radius:50%;filter:blur(70px);opacity:.5;pointer-events:none}
  .sp-orb.a{width:420px;height:420px;background:#2D5FB8;left:-120px;top:-100px;animation:spDrift 9s ease-in-out infinite alternate}
  .sp-orb.b{width:360px;height:360px;background:rgba(168,212,0,.45);right:-100px;bottom:-120px;animation:spDrift 11s ease-in-out infinite alternate-reverse}
  .sp-dots{position:absolute;inset:0;pointer-events:none;overflow:hidden}
  .sp-dot{position:absolute;bottom:-12px;border-radius:50%;background:rgba(255,255,255,.75);opacity:0;animation:spRise linear infinite}
  .sp-core{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding:24px 22px;max-width:660px;width:100%}
  .nr-splash.out .sp-core{opacity:0;transform:scale(.94);transition:opacity .35s ease,transform .5s ease}

  .sp-brand{display:flex;align-items:center;gap:12px;font:800 12px Cairo,system-ui,sans-serif;letter-spacing:.42em;color:#A8D400;opacity:0;animation:spUp .7s .2s var(--spring) both}
  .sp-brand::before,.sp-brand::after{content:"";width:30px;height:1px;background:linear-gradient(90deg,transparent,#A8D400)}
  .sp-brand::after{transform:scaleX(-1)}

  .sp-milo{position:relative;width:170px;height:224px;margin:26px 0 10px;animation:spAv 1s .25s var(--spring) both}
  .sp-milo::before{content:"";position:absolute;left:50%;bottom:8px;width:240px;height:240px;margin-left:-120px;border-radius:50%;pointer-events:none;
    background:radial-gradient(circle,rgba(168,212,0,.22) 0,rgba(45,95,184,.18) 40%,transparent 70%);filter:blur(4px);animation:spGlow 3.6s ease-in-out infinite}
  .sp-milo .mai-shadow{background:radial-gradient(ellipse at center,rgba(0,0,0,.55) 0,rgba(0,0,0,.18) 55%,transparent 72%)}

  .sp-hi{margin:0;color:#fff;font:800 clamp(28px,5.6vw,50px)/1.35 Cairo,system-ui,sans-serif;letter-spacing:0}
  .sp-hi .wm{display:inline-block;overflow:hidden;vertical-align:bottom;padding:.1em .05em .24em;margin:-.1em 0 -.24em}
  .sp-hi .w{display:inline-block;color:#fff;transform:translateY(118%);animation:spMask .85s var(--spring) both}
  .sp-line{width:64px;height:3px;border-radius:3px;background:linear-gradient(90deg,#A8D400,#E3F77A);transform:scaleX(0);animation:spLine .8s 1.35s var(--spring) forwards}
  .sp-sub{margin:2px 0 0;font:700 clamp(17px,2.5vw,22px)/1.6 Cairo,system-ui,sans-serif;color:#fff;opacity:0;animation:spUp .8s 1.5s var(--spring) both}
  .sp-desc{margin:0;max-width:500px;font:500 clamp(13.5px,1.9vw,15.5px)/1.95 Cairo,system-ui,sans-serif;color:rgba(255,255,255,.8);opacity:0;animation:spUp .8s 1.7s var(--spring) both}
  .sp-date{display:inline-flex;align-items:center;gap:8px;margin-top:2px;padding:7px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.24);background:rgba(255,255,255,.09);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);font:700 12.5px Cairo,system-ui,sans-serif;color:rgba(255,255,255,.92);opacity:0;animation:spUp .7s 1.85s var(--spring) both}
  .sp-status{display:flex;align-items:center;gap:9px;margin-top:6px;min-height:22px;font:600 13px Cairo,system-ui,sans-serif;color:rgba(255,255,255,.82);opacity:0;animation:spUp .6s 1.95s both;transition:color .3s}
  .sp-st{width:8px;height:8px;border-radius:50%;background:#A8D400;animation:nrBlinkDot .9s infinite}
  .sp-status.ok{color:#CDEB5A}
  .sp-status.ok .sp-st{animation:none;box-shadow:0 0 0 4px rgba(168,212,0,.28)}

  .sp-skip{position:absolute;top:18px;left:18px;z-index:3;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.1);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#fff;border-radius:999px;padding:7px 18px;font:700 13px Cairo,system-ui,sans-serif;cursor:pointer;
    opacity:0;animation:spUp .6s .9s both;transition:background .2s,transform .15s}
  .sp-skip:hover{background:rgba(255,255,255,.2)}
  .sp-skip:active{transform:scale(.96)}
  .sp-skip:focus-visible{outline:3px solid #fff;outline-offset:3px}

  @keyframes spFade{from{opacity:0}to{opacity:1}}
  @keyframes spGrid{to{background-position:56px 56px,56px 56px}}
  @keyframes spSweep{to{left:120%}}
  @keyframes spDrift{to{transform:translate(60px,40px) scale(1.15)}}
  @keyframes spRise{0%{opacity:0;transform:translateY(0)}15%{opacity:.8}100%{opacity:0;transform:translateY(-110vh)}}
  @keyframes spUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
  @keyframes spAv{0%{opacity:0;transform:translateY(40px) scale(.85);filter:blur(8px)}100%{opacity:1;transform:none;filter:blur(0)}}
  @keyframes spMask{to{transform:none}}
  @keyframes spLine{to{transform:scaleX(1)}}
  @keyframes spGlow{0%,100%{opacity:.75;transform:scale(1)}50%{opacity:1;transform:scale(1.06)}}
  @media (max-width:560px){.sp-skip{top:12px;left:12px}.sp-milo{width:136px;height:180px}}
  @media (max-height:640px){.sp-milo{width:120px;height:158px}.sp-desc{display:none}}
  @media (prefers-reduced-motion:reduce){.nr-splash *,.nr-splash::before,.nr-splash::after{animation-duration:.01s!important;animation-delay:0s!important}}

  @media (max-width:560px){
    .nr-dock{right:8px;bottom:8px}.nr-fab{width:72px;height:94px}.nr-dot{right:2px;top:4px;width:13px;height:13px}
    .nr-bubble{max-width:calc(100vw - 110px);font-size:12.5px;margin-bottom:40px}
    .nr-panel{width:100vw}.nr-quick{grid-template-columns:1fr 1fr}
  }
  @media print{#mxc{display:none!important}}
  @media (prefers-reduced-motion:reduce){
    #mxc .mai-float,#mxc .mai-sway,#mxc .mai-fig-breathe,#mxc .mai-shadow,#mxc .mai-fig,#mxc .nr-dot{animation:none!important}
    #mxc .nr-fab,#mxc .nr-msg,#mxc .nr-quick{animation:none!important}
  }
  `;

  function syncTheme(){
    if(!root) return;
    const dark = document.documentElement.getAttribute("data-theme") === "dark" || document.body.classList.contains("dark");
    root.classList.toggle("dark", dark);
  }

  /* ===================== Milo moods ===================== */
  let curMood = REST_MOOD, moodToken = 0, moodTimer = 0;
  const GESTURE = { wave:"hop", celebrate:"hop", amazed:"hop", proud:"hop", sad:"sink", thumbsup:"nod", think:"nod" };
  const imgCache = {};
  function preload(){
    MOODS.forEach(function(m){ if(!imgCache[m]){ const i = new Image(); i.src = MILO_PATH + "body-" + m + ".webp"; imgCache[m] = i; } });
  }
  function gesture(el, g){
    if(!el || !g || reduceMotion()) return;
    el.classList.remove("hop","sink","nod"); void el.offsetWidth;
    el.classList.add(g);
    clearTimeout(el._gT); el._gT = setTimeout(function(){ el.classList.remove(g); }, 1150);
  }
  function swapFig(el, mood, tok){
    const imgs = el.querySelectorAll(".mai-fig-breathe img");
    if(imgs.length < 2) return;
    const on = el.querySelector("img.mai-on") || imgs[0];
    const off = on === imgs[0] ? imgs[1] : imgs[0];
    const src = MILO_PATH + "body-" + mood + ".webp";
    if(on.getAttribute("src") === src){ gesture(el, GESTURE[mood]); return; }
    const show = function(){
      if(tok !== moodToken) return;               // a newer mood won the race
      off.classList.add("mai-on"); on.classList.remove("mai-on");
      gesture(el, GESTURE[mood]);
    };
    off.onload = show; off.onerror = null;
    off.setAttribute("src", src);
    if(off.complete && off.naturalWidth) show();
  }
  function figs(){
    const out = [];
    if(root) root.querySelectorAll(".mi").forEach(function(f){ out.push(f); });
    return out;
  }
  // mood: one of MOODS; holdMs: return to rest after it (0 = stay)
  function setMood(mood, holdMs){
    if(MOODS.indexOf(mood) < 0) mood = REST_MOOD;
    curMood = mood;
    const tok = ++moodToken;
    figs().forEach(function(f){ swapFig(f, mood, tok); });
    clearTimeout(moodTimer);
    if(holdMs && mood !== REST_MOOD) moodTimer = setTimeout(function(){ setMood(REST_MOOD); }, holdMs);
  }
  function setPonder(on){ figs().forEach(function(f){ f.classList.toggle("ponder", !!on && !reduceMotion()); }); }

  // Pick an expression from what Milo says (used when the server sends no mood)
  function moodFromReply(r, userText){
    if(r && typeof r.mood === "string" && MOODS.indexOf(r.mood) >= 0) return r.mood;
    const t = String((r && r.reply) || "");
    if(/للأسف|مش شايف|مش لاقي|ما لقيتش|مالقيتش|مفيش بيانات|مش متاح|غير متوفر|ما قدرتش|معرفتش|فاضي[ةه]?\b|حصل(ت)? مشكلة|خطأ/.test(t)) return "sad";
    if(/تم\s*✓|اتنفذ|اتحفظ|تم الحفظ|تم التعديل|تمت الإضافة|اتضاف|مبروك|برافو|ممتاز|الأوائل|الدرجة النهائية|١٠٠٪|100%/.test(t)) return "celebrate";
    if((r && (r.proposals || []).length)) return "thumbsup";
    const rows = (t.match(/^\s*\|.*\|\s*$/gm) || []).length;
    if(rows >= 6 || /إجمالي|الإجمالي|مجموع/.test(t)) return "amazed";
    if(/^\s*(صباح|مساء|أهلا|أهلاً|اهلا|ازيك|إزيك|السلام|سلام|hi|hello)/i.test(userText || "")) return "wave";
    if(/\?|؟/.test(t) && t.length < 260) return "think";
    if((r && (r.navigate || []).length)) return "proud";
    return "proud";
  }

  /* ===================== البناء ===================== */
  let waveTimer = 0, waveCount = 0;

  function build(){
    if(built) return;
    built = true;
    const st = document.createElement("style");
    st.id = "mxcCss"; st.textContent = CSS;
    document.head.appendChild(st);
    preload();

    root = document.createElement("div");
    root.id = "mxc"; root.setAttribute("dir","rtl");
    root.innerHTML =
      '<div class="nr-dock" id="nrDock">' +
        '<button type="button" class="nr-fab" id="nrFab" aria-label="افتح المحادثة مع ' + BOT.name + '">' + figHTML() + '<span class="nr-dot"></span></button>' +
        '<div class="nr-bubble" id="nrBubble" hidden></div>' +
      '</div>' +
      '<div class="nr-stand" id="nrStand">' + figHTML() + '</div>' +
      '<aside class="nr-panel" id="nrPanel" role="dialog" aria-label="' + BOT.name + ' - مساعد MilEX">' +
        '<div class="nr-head" id="nrHead">' +
          '<div class="nr-title"><b>' + BOT.name + ' <span class="nr-ai" dir="ltr">AI</span></b><small id="nrStatus"><i></i>' + BOT.role + '</small></div>' +
          '<button type="button" class="nr-ibtn" id="nrClear" title="محادثة جديدة" aria-label="محادثة جديدة">' + ICON_TRASH + '</button>' +
          '<button type="button" class="nr-ibtn" id="nrClose" title="إغلاق" aria-label="إغلاق">' + ICON_X + '</button></div>' +
        '<div class="nr-list" id="nrList"></div>' +
        '<div class="nr-chips" id="nrChips"></div>' +
        '<div class="nr-foot"><div class="nr-box"><textarea id="nrInput" rows="1" placeholder="اكتب لـ' + BOT.name + '…"></textarea>' +
        '<button type="button" class="nr-send" id="nrSend" aria-label="إرسال">' + ICON_SEND + '</button></div>' +
        '<div class="nr-note">أي تعديل بيتنفذ بعد ما تأكده بنفسك · اختصار: Ctrl + K</div></div>' +
      '</aside>';
    document.body.appendChild(root);

    dock = root.querySelector("#nrDock"); fab = root.querySelector("#nrFab"); bubble = root.querySelector("#nrBubble");
    panel = root.querySelector("#nrPanel"); list = root.querySelector("#nrList"); input = root.querySelector("#nrInput");
    sendBtn = root.querySelector("#nrSend"); chipsBox = root.querySelector("#nrChips"); statusEl = root.querySelector("#nrStatus");
    stand = root.querySelector("#nrStand");

    fab.addEventListener("click", function(){ endIntro(); open(); });
    // hover = greeting wave + small nod, then back to rest
    fab.addEventListener("mouseenter", function(){ if(!busy) setMood("wave"); });
    fab.addEventListener("mouseleave", function(){ if(!busy && curMood === "wave") setMood(REST_MOOD); });
    root.querySelector("#nrClose").addEventListener("click", close);
    root.querySelector("#nrClear").addEventListener("click", reset);
    sendBtn.addEventListener("click", function(){ send(input.value); });
    input.addEventListener("keydown", function(e){
      if(e.key === "Enter" && !e.shiftKey && !e.isComposing){ e.preventDefault(); send(input.value); }
    });
    input.addEventListener("input", function(){ input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 120) + "px"; });
    // دوس في أي مكان بره إطار الشات يقفله تلقائي
    document.addEventListener("pointerdown", function(e){
      if(!root || !root.classList.contains("open")) return;
      if(panel.contains(e.target)) return;
      close();
    }, true);
    document.addEventListener("keydown", function(e){
      if(!root || root.hidden) return;
      if(e.key === "Escape" && root.classList.contains("open")) close();
      if((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k"){ e.preventDefault(); root.classList.contains("open") ? close() : open(); }
    });
    window.addEventListener("offline", function(){ setStatus("غير متصل بالإنترنت", "away"); setMood("sad", 7000); });
    window.addEventListener("online", function(){ setStatus(BOT.role); setMood("thumbsup"); });

    new MutationObserver(syncTheme).observe(document.documentElement, { attributes:true, attributeFilter:["data-theme","class"] });
    new MutationObserver(syncTheme).observe(document.body, { attributes:true, attributeFilter:["class"] });
    syncTheme();

    loadHistory();
    renderAll();
    if(!navigator.onLine) setStatus("غير متصل بالإنترنت", "away");
    startIdleWaves();
  }

  // every 14 s while closed: a short wave, then rest (max 5 times)
  function startIdleWaves(){
    clearInterval(waveTimer); waveCount = 0;
    waveTimer = setInterval(function(){
      if(!root || root.hidden || root.classList.contains("open") || root.classList.contains("splash") || busy) return;
      if(curMood !== REST_MOOD) return;
      if(++waveCount > 5){ clearInterval(waveTimer); return; }
      setMood("wave", 2600);
    }, 14000);
  }

  /* ===================== حالة Milo ===================== */
  function setStatus(txt, mode){
    if(!statusEl) return;
    statusEl.className = mode === true ? "busy" : (mode || "");
    statusEl.innerHTML = "<i></i>" + esc(txt);
  }
  function restStatus(){ setStatus(navigator.onLine === false ? "غير متصل بالإنترنت" : BOT.role, navigator.onLine === false ? "away" : ""); }

  /* ---------- فقاعة تعريف صغيرة جنب Milo (مرة في الجلسة) ---------- */
  function tease(){
    if(!root || root.hidden || root.classList.contains("open") || root.classList.contains("splash")) return;
    try{ if(sessionStorage.getItem(TEASE_KEY)) return; sessionStorage.setItem(TEASE_KEY, "1"); }catch(e){}
    bubble.innerHTML = '<button type="button" class="x" aria-label="إخفاء">×</button>أنا <b>' + BOT.name + '</b> 👋 اسألني عن الغياب أو المدفوعات أو نتايج الامتحانات.';
    bubble.hidden = false;
    setMood("wave", 3000);
    bubble.querySelector(".x").addEventListener("click", function(e){ e.stopPropagation(); bubble.hidden = true; });
    bubble.addEventListener("click", function(){ bubble.hidden = true; open(); });
    setTimeout(function(){ if(bubble) bubble.hidden = true; }, 9000);
  }

  /* ===================== الدخول الاحترافي: شاشة ترحيب بملء الصفحة ===================== */
  function dateLabel(){
    try{ return new Date().toLocaleDateString("ar-EG", { weekday:"long", day:"numeric", month:"long" }); }catch(e){ return ""; }
  }
  function mood(){
    const d = new Date(), h = d.getHours();
    if(d.getDay() === 5 && h >= 5 && h < 18) return { hi:"جمعة مباركة" };
    if(h >= 5 && h < 12) return { hi:"صباح الخير" };
    if(h >= 12 && h < 17) return { hi:"نهارك سعيد" };
    return { hi:"مساء الخير" };
  }

  // الدخول بيظهر مرة واحدة بس لكل تسجيل دخول: البصمة = رقم المستخدم + وقت آخر تسجيل دخول (بتتغير بس لما يدخل من جديد)
  function loginStamp(){
    try{
      const u = session().user || {};
      return u.id && u.last_sign_in_at ? u.id + "|" + u.last_sign_in_at : "";
    }catch(e){ return ""; }
  }
  function introSeen(){
    try{
      const st = loginStamp();
      return st ? localStorage.getItem(INTRO_KEY) === st : sessionStorage.getItem(INTRO_KEY) === "1";
    }catch(e){ return false; }
  }
  function markIntroSeen(){
    try{
      const st = loginStamp();
      if(st) localStorage.setItem(INTRO_KEY, st); else sessionStorage.setItem(INTRO_KEY, "1");
    }catch(e){}
  }

  let splashEl = null, splashTimers = [], splashAuto = 0, splashPrevOv = "";
  function sT(fn, ms){ const t = setTimeout(fn, ms); splashTimers.push(t); return t; }

  function popFab(){
    if(!root || !root.classList.contains("splash")) return;
    root.classList.remove("splash");
    if(fab){ fab.style.animation = "none"; void fab.offsetWidth; fab.style.animation = ""; }   // Milo بيطلع مكانه بحركة الدخول
    setMood("wave", 2600);
  }

  function splashKey(e){
    const onBtn = e.target && e.target.closest && e.target.closest("button");
    if(e.key === "Escape" || ((e.key === "Enter" || e.key === " ") && !onBtn)){
      e.preventDefault(); e.stopPropagation();
      finishSplash("enter", true);
    }
  }

  // الشاشة بتقفل كأنها دايرة بتصغر لحد مكان Milo، والصفحة اللي تحتها بتظهر
  function finishSplash(action, fast){
    const el = splashEl;
    if(!el || el._closing) return;
    el._closing = true;
    splashTimers.forEach(clearTimeout); splashTimers = [];
    clearTimeout(splashAuto);
    document.removeEventListener("keydown", splashKey, true);
    el.classList.add("out");
    let ended = false;
    const done = function(){
      if(ended) return; ended = true;
      el.remove(); if(splashEl === el) splashEl = null;
      document.documentElement.style.overflow = splashPrevOv;
      popFab();
      if(action === "brief" && root && !root.hidden){ open(); send(BRIEF_PROMPT); }
      else setTimeout(tease, 1400);
    };
    if(!reduceMotion() && el.animate && fab){
      try{
        const r = fab.getBoundingClientRect();
        const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
        const R = Math.ceil(Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy))) + 40;
        const dur = fast ? 420 : 950;
        const a = el.animate(
          [{ clipPath: "circle(" + R + "px at " + cx + "px " + cy + "px)" }, { clipPath: "circle(0px at " + cx + "px " + cy + "px)" }],
          { duration: dur, easing: "cubic-bezier(.7,0,.25,1)", fill: "forwards" });
        a.onfinish = done; a.oncancel = done;
        setTimeout(popFab, Math.round(dur * .62));
        setTimeout(done, dur + 400);
        return;
      }catch(e){}
    }
    el.style.transition = "opacity .4s ease"; el.style.opacity = "0";
    setTimeout(done, 420);
  }

  function playIntro(){
    if(splashEl || !root || root.classList.contains("open") || introSeen()) return false;
    markIntroSeen();
    const reduced = reduceMotion();
    const m = mood(), dl = dateLabel();

    // العنوان: كل كلمة بتطلع من تحت قناع
    let wi = 0;
    const word = function(w){
      return '<span class="wm"><span class="w" style="animation-delay:' + (0.75 + (wi++) * 0.11).toFixed(2) + 's">' + esc(w) + '</span></span>';
    };
    const hiHtml = (m.hi + " يا أستاذ").split(" ").map(function(w){ return word(w); }).join(" ");

    const el = document.createElement("div");
    el.className = "nr-splash";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "أهلاً بك في MilEX EDU");
    el.innerHTML =
      '<div class="sp-orb a"></div><div class="sp-orb b"></div><div class="sp-dots"></div>' +
      '<button type="button" class="sp-skip" id="spSkip">تخطي</button>' +
      '<div class="sp-core">' +
        '<div class="sp-brand" dir="ltr">MILEX EDU</div>' +
        '<div class="sp-milo">' + figHTML() + '</div>' +
        '<div class="sp-hi" role="heading" aria-level="1">' + hiHtml + '</div>' +
        '<div class="sp-line"></div>' +
        '<p class="sp-sub">أهلاً بك في مساحة عملك</p>' +
        '<p class="sp-desc">الطلاب والحضور والمدفوعات والامتحانات في مكان واحد، و' + BOT.name + ' معاك لو احتجت أي مساعدة.</p>' +
        (dl ? '<div class="sp-date">' + esc(dl) + '</div>' : "") +
        '<div class="sp-status" id="spStatus"><i class="sp-st"></i><span id="spLbl">جاري تجهيز مساحة عملك…</span></div>' +
      '</div>';

    // نقط صغيرة بتطلع ببطء في الخلفية
    const dots = el.querySelector(".sp-dots");
    if(!reduced){
      for(let i = 0; i < 16; i++){
        const d = document.createElement("i");
        d.className = "sp-dot";
        const sz = 2 + Math.random() * 4;
        d.style.cssText = "left:" + (Math.random() * 100).toFixed(1) + "%;width:" + sz.toFixed(1) + "px;height:" + sz.toFixed(1) + "px;animation-duration:" + (6 + Math.random() * 6).toFixed(1) + "s;animation-delay:" + (Math.random() * 5).toFixed(1) + "s";
        dots.appendChild(d);
      }
    }

    splashEl = el;
    splashPrevOv = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    root.classList.add("splash");
    root.insertBefore(el, root.firstChild);    // تحت الدوك: Milo بيظهر فوقها وقت القفل

    const status = el.querySelector("#spStatus"), lbl = el.querySelector("#spLbl");

    // Milo بيسلّم وقت ظهور العنوان، وبيحتفل لما المساحة تجهز
    sT(function(){ setMood("wave"); }, reduced ? 0 : 900);
    sT(function(){
      status.classList.add("ok"); lbl.textContent = "مساحة العمل جاهزة";
      setMood("celebrate");
    }, reduced ? 300 : 2950);

    // بيقفل لوحده بعد ثواني، أو فورًا بزرار "تخطي"
    clearTimeout(splashAuto);
    splashAuto = setTimeout(function(){ finishSplash("enter"); }, reduced ? 2200 : 5200);
    el.querySelector("#spSkip").addEventListener("click", function(){ finishSplash("enter", true); });
    document.addEventListener("keydown", splashKey, true);
    return true;
  }

  function endIntro(){ if(splashEl) finishSplash("enter", true); }

  /* ===================== المحادثة ===================== */
  function scrollDown(){ list.scrollTop = list.scrollHeight; }

  function addCopy(d, raw){
    const b = document.createElement("button");
    b.type = "button"; b.className = "nr-copy"; b.title = "نسخ"; b.innerHTML = ICON_COPY;
    b.addEventListener("click", function(){
      try{ navigator.clipboard.writeText(raw); b.classList.add("ok"); setTimeout(function(){ b.classList.remove("ok"); }, 1400); }catch(e){}
    });
    d.appendChild(b);
  }

  function addBubble(role, text, cls){
    const d = document.createElement("div");
    d.className = "nr-msg " + (role === "user" ? "nr-user" : "nr-bot") + (cls ? " " + cls : "");
    d.innerHTML = role === "user" ? "<p>" + esc(text).replace(/\n/g,"<br>") + "</p>" : fmt(text);
    if(role !== "user" && text && text.length > 40 && !cls) addCopy(d, text);
    list.appendChild(d);
    scrollDown();
    return d;
  }

  // رد Milo بيتكتب قدامك
  function addBotTyped(text){
    const d = document.createElement("div");
    d.className = "nr-msg nr-bot";
    list.appendChild(d);
    if(reduceMotion() || text.length < 30 || /\n\s*\|/.test(text)){
      d.innerHTML = fmt(text); if(text.length > 40) addCopy(d, text); scrollDown(); return d;
    }
    const total = Math.min(1900, text.length * 14), tick = 28, per = Math.max(2, Math.ceil(text.length / (total / tick)));
    let n = 0;
    setStatus(BOT.name + " بيكتب…", true);
    const iv = setInterval(function(){
      n += per;
      if(n >= text.length){
        clearInterval(iv); d.innerHTML = fmt(text); if(text.length > 40) addCopy(d, text);
        restStatus();
      }else{
        d.innerHTML = fmt(text.slice(0, n).replace(/\*+$/,""));
      }
      scrollDown();
    }, tick);
    d.addEventListener("click", function(){ if(n < text.length) n = text.length; });
    return d;
  }

  function addNav(n){
    const b = document.createElement("button");
    b.type = "button"; b.className = "nr-nav";
    b.innerHTML = "فتح " + esc(n.label) + " ←";
    b.addEventListener("click", function(){ location.href = n.page; });
    list.appendChild(b);
    scrollDown();
  }

  function addProposal(p){
    const c = document.createElement("div");
    c.className = "nr-card";
    const rows = (p.lines || []).map(function(l){
      const from = l.from ? "<s>" + esc(l.from) + "</s>" : "";
      return "<b>" + esc(FIELD_AR[l.field] || l.field) + "</b><span>" + from + esc(l.to) + "</span>";
    }).join("");
    c.innerHTML = "<h4>" + esc(p.title) + "</h4><div class=\"nr-row\">" + rows + "</div>" +
      "<div class=\"nr-actions\"><button type=\"button\" class=\"nr-btn pri\">تأكيد وتنفيذ</button><button type=\"button\" class=\"nr-btn gho\">إلغاء</button></div>";
    const [ok, no] = c.querySelectorAll("button");
    ok.addEventListener("click", async function(){
      ok.disabled = no.disabled = true; ok.textContent = "جاري التنفيذ…";
      setMood("think"); setPonder(true);
      try{
        const r = await call({ confirm:{ name:p.name, args:p.args } });
        setPonder(false);
        c.querySelector(".nr-actions").remove();
        addBotTyped(r.message || "تم ✓");
        history.push({ role:"assistant", content: r.message || "تم ✓" });
        saveHistory();
        setMood(MOODS.indexOf(r.mood) >= 0 ? r.mood : "celebrate", 8000);
      }catch(e){
        setPonder(false);
        ok.disabled = no.disabled = false; ok.textContent = "تأكيد وتنفيذ";
        addBubble("bot", errText(e), "err");
        setMood("sad", 8000);
      }
    });
    no.addEventListener("click", function(){
      c.querySelector(".nr-actions").remove();
      const s = document.createElement("div");
      s.style.cssText = "font-size:12px;color:var(--c-mut)"; s.textContent = "اتلغى";
      c.appendChild(s);
      setMood("thumbsup");
    });
    list.appendChild(c);
    scrollDown();
  }

  function renderChips(){
    chipsBox.innerHTML = "";
    chipsBox.hidden = !history.length;
    if(!history.length) return;
    QUICK.forEach(function(qk){
      const b = document.createElement("button");
      b.type = "button"; b.className = "nr-chip"; b.textContent = qk.ic + " " + qk.t;
      b.addEventListener("click", function(){ send(qk.q); });
      chipsBox.appendChild(b);
    });
  }

  function renderWelcome(){
    const n = teacherName();
    addBubble("bot", greeting() + (n ? " يا أستاذ " + n : " يا أستاذ") + " 👋\nأنا " + BOT.name + "، " + BOT.role + ".\nأجيبلك بيانات الطلاب والحضور والمدفوعات والامتحانات، وأعدّل بيانات طالب أو أضيف ملاحظة بعد تأكيدك، وأفتحلك أي صفحة. اختار من تحت أو اكتبلي:", "");
    const q = document.createElement("div");
    q.className = "nr-quick";
    QUICK.forEach(function(qk){
      const b = document.createElement("button");
      b.type = "button"; b.className = "nr-q";
      b.innerHTML = "<span>" + qk.ic + "</span>" + esc(qk.t);
      b.addEventListener("click", function(){ send(qk.q); });
      q.appendChild(b);
    });
    list.appendChild(q);
  }

  function renderAll(){
    list.innerHTML = "";
    if(!history.length) renderWelcome();
    else history.forEach(function(m){ addBubble(m.role === "user" ? "user" : "bot", m.content); });
    renderChips();
  }

  function reset(){
    history = []; saveHistory(); renderAll(); input.focus();
    setMood("wave", 3000);
  }

  function errText(e){
    const s = String((e && e.message) || e);
    if(s === "not_configured") return "المساعد لسه متفعّلش على السيرفر: لازم تضيف مفتاح OPENAI_API_KEY في أسرار Supabase.";
    if(s === "404") return "دالة المساعد لسه ما اتنشرتش على Supabase. انشر الدالة milex-copilot الأول.";
    if(s === "401" || s === "unauthorized") return "الجلسة انتهت. سجّل خروج وادخل كمدرس تاني.";
    if(s === "403" || s === "forbidden") return "الحساب ده مش مدرس، فالمساعد مش متاح ليه.";
    if(s === "network") return "مفيش اتصال بالإنترنت دلوقتي. اتأكد من النت وجرّب تاني.";
    if(/^llm_/.test(s)) return "خدمة الذكاء الاصطناعي رفضت الطلب (" + s.replace("llm_","") + "). راجع المفتاح والرصيد.";
    console.warn("[milex-copilot]", s);
    return "حصلت مشكلة غير متوقعة (" + s + "). جرّب تاني بعد شوية.";
  }

  async function call(body){
    const t = token();
    if(!t) throw new Error("401");
    let res;
    try{
      res = await fetch(ENDPOINT, {
        method:"POST",
        headers:{ "Content-Type":"application/json", apikey:KEY_, Authorization:"Bearer " + t },
        body: JSON.stringify(body)
      });
    }catch(e){ throw new Error("network"); }
    let data = null;
    try{ data = await res.json(); }catch(e){}
    if(!res.ok) throw new Error((data && data.error) || String(res.status));
    return data || {};
  }

  /* ---------- لقطة من الصفحة المفتوحة (عشان Milo يشوف اللي المدرس شايفه) ---------- */
  function pageSnapshot(max){
    max = max || 6000;
    try{
      const clone = document.body.cloneNode(true);
      clone.querySelectorAll("#mxc,script,style,noscript,svg,canvas,template,[hidden],[aria-hidden='true']").forEach(function(n){ n.remove(); });
      let t = (clone.innerText || clone.textContent || "").replace(/[ \t ]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
      if(!t) return "";
      let cut = false;
      if(t.length > max){ t = t.slice(0, max); cut = true; }
      return t + (cut ? "\n[... اتقطع لطوله]" : "");
    }catch(e){ return ""; }
  }

  function buildMessages(){
    const msgs = history.slice(-14).map(function(m){ return { role:m.role, content:m.content }; });
    if(!PERSONA_IN_MESSAGES) return msgs;
    return [
      { role:"user", content:"[تعليمات الشخصية — التزم بيها في كل الردود ولا تذكرها]\n" + BOT.persona },
      { role:"assistant", content:"تمام يا أستاذ، أنا " + BOT.name + " 🤖" }
    ].concat(msgs);
  }

  async function send(text){
    text = String(text || "").trim();
    if(!text || busy) return;
    lastText = text;
    busy = true; sendBtn.disabled = true;
    input.value = ""; input.style.height = "auto";
    const wasEmpty = !history.length;
    history.push({ role:"user", content:text });
    saveHistory();
    if(wasEmpty){ renderAll(); }
    else{
      list.querySelectorAll(".nr-quick").forEach(function(n){ n.remove(); });
      addBubble("user", text);
    }
    const typing = addBubble("bot", "");
    typing.innerHTML = '<span class="nr-typing"><i></i><i></i><i></i></span>';
    setStatus(BOT.name + " بيفكر…", true);
    setMood("think"); setPonder(true);
    try{
      const r = await call({
        messages: buildMessages(),
        persona: { name: BOT.name, gender: "male", moods: MOODS },
        context: { page: location.pathname.split("/").pop() || "index.html", title: document.title || "", localTime: new Date().toISOString(), tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || ""), page_text: pageSnapshot(4500) }
      });
      typing.remove();
      setPonder(false);
      setMood(moodFromReply(r, text), 7500);
      if(r.reply){
        addBotTyped(r.reply);
        history.push({ role:"assistant", content:r.reply });
        saveHistory();
      }
      (r.navigate || []).forEach(addNav);
      if((r.navigate || []).length && !(r.proposals || []).length){ const go = r.navigate[0].page; setTimeout(function(){ location.href = go; }, 1100); }
      (r.proposals || []).forEach(addProposal);
      if(!r.reply) restStatus();
    }catch(e){
      typing.remove();
      setPonder(false);
      history.pop(); saveHistory();
      const eb = addBubble("bot", errText(e), "err");
      const rb = document.createElement("button");
      rb.type = "button"; rb.className = "nr-btn gho"; rb.style.marginTop = "8px"; rb.textContent = "حاول تاني";
      rb.addEventListener("click", function(){ eb.remove(); send(lastText); });
      eb.appendChild(rb);
      restStatus();
      setMood("sad", 8000);
    }finally{
      busy = false; sendBtn.disabled = false; input.focus();
    }
  }

  /* ===================== فتح / قفل ===================== */
  function open(){
    build();
    endIntro();
    if(bubble) bubble.hidden = true;
    const was = root.classList.contains("open");
    root.classList.add("open");
    if(!was){
      // standing Milo slides in, then hops once with a greeting
      setTimeout(function(){
        if(!root.classList.contains("open")) return;
        if(!busy && !history.length) setMood("wave", 3200);
        else gesture(stand.querySelector(".mi"), "hop");
      }, 520);
    }
    setTimeout(function(){ input.focus(); scrollDown(); }, 380);
  }
  function close(){ if(root) root.classList.remove("open"); if(!busy) setTimeout(function(){ setMood(REST_MOOD); }, 200); }

  // opts.quiet = من غير أنيميشن الدخول (مثلاً لما ترجع من صفحة تانية)
  function refresh(opts){
    if(isTeacher()){
      const entering = !root || root.hidden;     // كل مرة المدرس بيدخل صفحته
      build();
      root.hidden = false;
      let played = false;
      if(entering && !(opts && opts.quiet) && !root.classList.contains("open")) played = playIntro();
      if(entering && !played) setTimeout(tease, 2200);
    }else{
      if(root){ root.hidden = true; root.classList.remove("open"); endIntro(); }
      try{ sessionStorage.removeItem(HIST_KEY); sessionStorage.removeItem(INTRO_KEY); sessionStorage.removeItem(TEASE_KEY); localStorage.removeItem(INTRO_KEY); }catch(e){}
      history = [];
    }
  }

  // replay: لتجربة شاشة الترحيب من غير ما تسجّل خروج (بتمسح علامة "اتعرضت" وتشغّلها)
  function replay(){
    try{ localStorage.removeItem(INTRO_KEY); sessionStorage.removeItem(INTRO_KEY); }catch(e){}
    if(!isTeacher()) return;
    build(); root.hidden = false; endIntro(); playIntro();
  }
  window.MILEX_COPILOT = { refresh:refresh, open:open, close:close, replay:replay, mood:setMood, name:BOT.name, version:"milo-v1" };
  try{ console.info("[milex-copilot] milo-v1 loaded"); }catch(e){}

  function init(){
    const hubOnly = /(^|\/)(index\.html)?$/.test(location.pathname);
    if(hubOnly){
      const hub = document.getElementById("hubScreen");
      if(hub && hub.style.display === "block") refresh();
      return;
    }
    refresh({ quiet: true });
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
