# ARTISET | ארטיסט

אתר מסחרי ויישום ניהול לעסק ערכות יצירה. מקור הדרישות: [`SPEC.md`](SPEC.md) (אפיון v1.5).
ארכיטקטורה, סכמה והחלטות מימוש: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). מצב העבודה: [`docs/TASKS.md`](docs/TASKS.md).

**מצב נוכחי:** שלבים 1–3. ממשק ניהול האתר ב־`/admin` (מאגרים, תגיות, העלאה מרוכזת, סוגי ערכות, הרכבה, תמחור, ערכות מוכנות, תוכן האתר) והאתר הציבורי ב־`/` (דף בית, קטלוג, דף ערכה, הרכבה, הצעת מחיר להדפסה/PDF, טופס הזמנה).
שליחת הזמנות סגורה עד שלב 4 (קליטה ויישום ניהול העסק ב־`/app`).

> ⚠️ סביבת פיתוח. מחירים, מדרגות הנחה, מדיניות משלוח ותוספות טרם אושרו (סעיף 15 באפיון). נתוני ה־seed מסומנים "(דוגמה)" ואינם מחירים אמיתיים.

## Stack

- **Next.js 16** (App Router, TypeScript) — שרת אחד ושלושה ממשקים: אתר (`/`), ניהול אתר (`/admin`), יישום ניהול עסק (`/app`, משלב 4)
- **PostgreSQL** + **Drizzle ORM** (מיגרציות SQL בתיקיית `drizzle/`)
- **zod** לאימות קלט בשרת, **sharp** לאופטימיזציית תמונות, **jose/bcryptjs** לכניסת מנהלת
- אחסון קבצים: דיסק מקומי בפיתוח, כל שירות תואם S3 (Cloudflare R2, AWS S3) בייצור
- בדיקות: **Vitest** (תמחור, הרכבה ושירותים מול מסד בדיקות)

## הרצה מקומית

דרישות: Node.js 22+, PostgreSQL 16 (או Docker).

```bash
npm install
cp .env.example .env          # ולמלא ערכים (ראו למטה)
npm run hash-password -- "סיסמה-חזקה-באורך-10+"   # להעתיק ל-ADMIN_PASSWORD_HASH
npm run db:migrate            # יצירת הטבלאות
npm run db:seed               # אופציונלי: מאגרים, צבעים וסוג ערכה לדוגמה (פיתוח בלבד)
npm run dev                   # http://localhost:3000/admin
```

עם Docker: `docker compose up -d db` להרמת PostgreSQL בלבד, או `docker compose up --build` להרמת הכול.

## משתני סביבה

| משתנה | תיאור |
|---|---|
| `DATABASE_URL` | חיבור PostgreSQL |
| `TEST_DATABASE_URL` | מסד נפרד לבדיקות (**נמחק בכל הרצת בדיקות**) |
| `ADMIN_EMAIL` | אימייל הכניסה של המנהלת |
| `MAIL_DRIVER` | `log` (ברירת מחדל: מיילים נשמרים ב־`storage/mail-outbox`) או `smtp` עם `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE`, `MAIL_FROM` |
| `APP_URL` | כתובת האתר, לקישור במייל למנהלת |
| `ADMIN_PASSWORD` | חלופה ל־`ADMIN_PASSWORD_HASH` לסביבת תצוגה בלבד (נשמרת בסודות של שירות האחסון) |
| `DEMO_SEED` | `true` טוען נתוני דוגמה בהפעלה ראשונה (תצוגה זמנית בלבד) |
| `ORDERS_ENABLED` | `true` פותח את שליחת ההזמנות באתר. להשאיר כבוי עד בדיקת קליטה מקצה לקצה (שלב 4) |
| `ADMIN_PASSWORD_HASH` | hash של bcrypt (`npm run hash-password`). בקובץ `.env` יש לכתוב כל `$` כ־`\$` |
| `SESSION_SECRET` | מחרוזת אקראית, 32 תווים לפחות (`openssl rand -base64 48`) |
| `STORAGE_DRIVER` | `local` (פיתוח) או `s3` |
| `LOCAL_STORAGE_DIR` | תיקיית קבצים כש־`local` (ברירת מחדל `./storage`) |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET_PUBLIC`, `S3_BUCKET_PRIVATE`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | כש־`s3`. שני דליים: ציבורי לתמונות קטלוג, פרטי לקבצי מקור וקבצי הזמנות |

סודות נשמרים רק במשתני סביבה, לעולם לא בדפדפן או בקוד.

## פקודות

| פקודה | |
|---|---|
| `npm run dev` | שרת פיתוח |
| `npm run build` / `npm start` | בנייה והרצה לייצור |
| `npm test` | כל הבדיקות (דורש `TEST_DATABASE_URL`) |
| `npm run typecheck` / `npm run lint` | בדיקת טיפוסים ולינט |
| `npm run db:generate` | יצירת מיגרציה חדשה אחרי שינוי `src/db/schema.ts` |
| `npm run db:migrate` | החלת מיגרציות |
| `npm run db:seed` | נתוני פיתוח לדוגמה (מסרב לרוץ על מסד שכבר יש בו מאגרים) |

## מיגרציות

1. משנים את `src/db/schema.ts`
2. `npm run db:generate -- --name תיאור_קצר` יוצר קובץ SQL ב־`drizzle/`
3. בודקים את קובץ ה־SQL ומבצעים commit
4. `npm run db:migrate` בכל סביבה (ב־Docker זה רץ אוטומטית בעלייה)

## פריסה (דומיין ואחסון)

האפליקציה היא שרת Node רגיל, ולכן אפשר להעביר אותה לכל אחסון:

- **שרת VPS / Docker** (למשל Hetzner, DigitalOcean): `docker compose up -d --build`, מאחורי Caddy/Nginx עם HTTPS, וחיבור הדומיין ב־DNS.
- **Vercel / Render / Railway**: מחברים את המאגר, מגדירים משתני סביבה, PostgreSQL מנוהל (Neon, Supabase, Render) ו־`STORAGE_DRIVER=s3` (דיסק מקומי אינו קבוע בפלטפורמות אלה).

לפני עלייה לאוויר: סיסמה ו־`SESSION_SECRET` חדשים, גיבוי יומי של המסד ושל דלי הקבצים, הסרת `robots: { index: false }` מ־`src/app/layout.tsx`, ואישור ההחלטות בסעיף 15.

## תצוגה זמנית ב־Render

`render.yaml` מגדיר שירות Docker חינמי ומסד PostgreSQL חינמי: ב־render.com → New → Blueprint → בחירת המאגר, מילוי `ADMIN_EMAIL` ו־`ADMIN_PASSWORD`, ופריסה. כל דחיפה ל־`main` מעדכנת את האתר.
מגבלות: השירות נרדם אחרי כ־15 דקות ללא שימוש, המסד החינמי פג אחרי 30 יום, וקבצים שהועלו נמחקים בפריסה מחדש. לא לייצור.

## Static live demo (no server)

`node demo/build.mjs` bundles the public site into `dist/demo` with sample data from `demo/catalog.json`.
Prices are computed in the browser with the same pricing functions the server uses; order submission is simulated and nothing is stored or sent.
