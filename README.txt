Milo - مساعد المدرس في MilEX (بيظهر للمدرس بس)

ارفع على GitHub في نفس مكان باقي ملفات الموقع (الـ root):
  1) milex-copilot.js   ← بدّل القديم
  2) sw.js              ← بدّل القديم (رقم الكاش بقى v18 عشان المتصفحات تاخد النسخة الجديدة)
  3) فولدر milo/ بالـ 7 صور جواه:
     body-thumbsup / wave / proud / amazed / think / celebrate / sad  (.webp)

مسار الصور متظبط في أول الملف:  const MILO_PATH = "milo/";
preview.html للمعاينة بس (ردود وهمية) — ما ترفعوش على الموقع.

التعبيرات:
  واقف عادي: لايك (thumbsup) | hover/ترحيب: wave | بيستنى الرد: think
  جدول كبير/إجماليات: amazed | تم التنفيذ/حفظ: celebrate
  للأسف/مفيش بيانات/خطأ/أوفلاين: sad | رد عادي: proud
  لو السيرفر رجّع "mood" في الـ JSON بيستخدمه بدل التخمين.
