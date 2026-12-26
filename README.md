# استطلاع برنامج الامتحان النظري

FastAPI + PostgreSQL، وواجهة HTML/JS بالعربي.

## التشغيل بـ Docker
    cp .env.example .env      # عبّي القيم
    docker compose up --build

- الطلاب: http://localhost:8000
- الأدمن: http://localhost:8000/admin — المستخدم `admin`
- على جهازك دون HTTPS اجعل `COOKIE_SECURE=0`، وإلا لن يبقى دخول الأدمن.

## التشغيل بدون Docker
    pip install -r requirements.txt
    export DATABASE_URL=postgresql://USER:PASS@localhost:5432/exam_survey
    uvicorn app.main:app

الجداول والمواد تُنشأ تلقائياً عند أول تشغيل.

## الاختبارات
تمسح قاعدة الاختبار، فلا توجهها لقاعدة حقيقية.

    pip install -r requirements-dev.txt
    TEST_DATABASE_URL=postgresql://USER:PASS@localhost:5432/exam_test python -m pytest

## قبل النشر
- ضع `ADMIN_PASSWORD` جديدة، و`DB_PASSWORD`، و`SECRET_KEY` عشوائي.
- شغّل الموقع خلف HTTPS.
- تأكد من مواد السنتين الثانية والثالثة، وأخفِ "الثقافة القومية" إن أُلغيت.
- تأكد أن رخصة خط ITF Ghroob تسمح باستخدامه على الويب.

## النشر المجاني: Vercel + Neon
1. Neon: أنشئ مشروعاً بمنطقة Frankfurt وانسخ connection string.
2. Vercel: اسحب ملف zip إلى vercel.com/drop.
3. في Settings ثم Environment Variables أضف: `DATABASE_URL` و `ADMIN_PASSWORD` و `SECRET_KEY` و `COOKIE_SECURE=1`.
4. أعد النشر (Redeploy).

`SECRET_KEY` و`ADMIN_PASSWORD` إلزاميتان هنا (الشروط بقسم الحماية).

## النشر على Render + Neon
1. ارفع محتويات المجلد إلى مستودع GitHub خاص.
2. Render: New ثم Web Service، واختر المستودع. Region: Frankfurt، الخطة Free.
3. Build: `pip install -r requirements.txt`
4. Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
5. المتغيرات: `DATABASE_URL` و`ADMIN_PASSWORD` و`SECRET_KEY` و`COOKIE_SECURE=1`.

## الحماية
- على Vercel (أو مع `COOKIE_SECURE=1`) لا يقلع الموقع إلا إذا كانت `ADMIN_PASSWORD` من 12 محرفاً أو أكثر، و`SECRET_KEY` من 32 محرفاً أو أكثر.
- الردود الآلية: الإرسال يحتاج رمزاً موقّعاً من فحص الرقم وعمره 3 ثوانٍ على الأقل. الردود المشبوهة تُعلَّم في لوحة الأدمن ولا تُحذف وحدها.
- دخول الأدمن: 8 محاولات كل ربع ساعة لكل عنوان. الإرسال: 3000 رد كل عشر دقائق لكل عنوان.
- فعّل المصادقة الثنائية على حسابي Vercel و Neon.
- لا توجد قائمة طلاب، فلا يمكن للموقع التأكد أن الرقم الجامعي لصاحبه.
- بعد انتهاء الاستطلاع: أغلقه، نزّل الملفين، ثم احذف المشروع من Vercel وقاعدة Neon.
