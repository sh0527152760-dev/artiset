# ארכיטקטורה והחלטות מימוש

## בחירת Stack (סעיף 14)

לא היה פרויקט קיים. נבחר Stack פשוט ונפוץ, שקל להעביר לכל אחסון:

| החלטה | סיבה |
|---|---|
| Next.js 16, TypeScript, קוד אחד | שרת ומסד משותפים עם שני ממשקים, כפי שהאפיון ממליץ (סעיף 2). אין שכפול קטלוג או הזמנות ואין צורך ב־API בין שרתים. |
| PostgreSQL | UUID, JSONB מאומת, מערכים, אילוצי ייחודיות חלקיים (מאגר+צבע), טרנזקציות לקליטת הזמנה אטומית. |
| Drizzle ORM | שכבה דקה מעל SQL, מיגרציות SQL קריאות. |
| zod | אימות כל קלט בצד השרת, כולל שדות JSON. |
| אחסון S3-compatible | אותו קוד לדיסק מקומי בפיתוח ול־R2/S3 בייצור. |
| מנהלת יחידה דרך משתני סביבה | אין צורך בטבלת משתמשים (מינימום ישויות). |

## מבנה וזרימה

```
דפדפן (/admin, בהמשך / ו-/app)
   │  fetch JSON
   ▼
src/app/api/**/route.ts      ← כל נתיב admin קורא requireAdmin() (הרשאה לכל פעולה)
   │
src/server/services/*.ts     ← לוגיקה עסקית + אימות zod + בדיקות סמנטיות
   │
src/lib/pricing, src/lib/builder   ← פונקציות טהורות, משותפות לשרת ולדפדפן
   │
src/db (Drizzle) → PostgreSQL        src/server/storage → דיסק / S3
```

## מבנה תיקיות

```
SPEC.md                      אפיון (מקור הדרישות)
drizzle/                     מיגרציות SQL
scripts/                     seed, hash-password
src/db/schema.ts             סכמת הנתונים
src/lib/types.ts             טיפוסים משותפים (שדות דינמיים, בחירות, הפניות קבצים)
src/lib/builder/resolve.ts   מנוע ההרכבה: שדות גלויים, פריטים/מידות מותרים, תנאים, בסיס גדיל
src/lib/pricing/pricing.ts   שירות התמחור היחיד
src/lib/validation.ts        סכמות zod
src/lib/settings.ts          מפתחות הגדרות וסכמה לכל מפתח
src/lib/colors.ts            מיפוי תצוגה קבוע לשמות צבעים (לא נשמר במסד)
src/server/                  auth, storage, images, http, services/*
src/app/api/admin/**         API של ניהול האתר (מוגן)
src/app/api/public/**        API ציבורי: קטלוג מפורסם והצעת מחיר
src/app/media/[...key]       הגשת תמונות ציבוריות
src/app/admin/**             מסכי ניהול האתר
src/components/builder/      רכיב ההרכבה המשותף (ניהול ואתר)
src/components/admin/        רכיבי ממשק הניהול
tests/                       בדיקות Vitest
```

## סכמת נתונים (שלבים 1–2)

| טבלה | עיקר | הערות |
|---|---|---|
| `tags` | id, name, group, sort_order | ייחודי (group, name). קבוצת `color` = רשימת הצבעים המרכזית. |
| `component_types` | id, name, selection_label, display_type, sort_order, is_active | מאגרים. |
| `components` | id, type_id→component_types, name, description, image, source_file, price, cost, text, tag_ids[], color_tag_id→tags, base_color_ids[], sizes JSONB, is_available, is_hidden, sort_order | אינדקס ייחודי חלקי (type_id, color_tag_id) כש־color_tag_id לא ריק. |
| `kit_types` | id, name, description, image, fields JSONB, base_price, min_quantity, duration, instructions, video, sort_order, is_active | |
| `ready_kits` | id, kit_type_id→kit_types, name, description, images JSONB, video, selections JSONB, tag_ids[], special_price, featured, sort_order, is_active | is_active=false הוא טיוטה. |
| `settings` | key, value JSONB | מפתחות: `pricing`, `shipping`, `addons`. |

כל המחירים במספרים שלמים באגורות. תמונות נשמרות כהפניה `{key, thumb_key, width, height}`, קבצים פרטיים כ־`{key, name, mime, size}`.

### שדה דינמי (`kit_types.fields[]`)
`id, label, input_type (component|text|file|choice|personalization), component_type_id, required, quantity, allowed_component_ids (null=כל המאגר), default_component_id, default_size_id, options[], conditions, pricing {per_unit, one_time}, base_color_from_field_id, default_base_color_id, personalization_modes[]`

תנאים בסיסיים בלבד:
- `show_if`: הצגת שדה לפי בחירה בשדה קודם (יש ערך / אין ערך / פריטים / מידות / אפשרויות).
- `compatibility`: כאשר בשדה קודם נבחרו פריטים/מידות מסוימים, מותרים כאן רק פריטים/מידות מסוימים.
תנאי יכול להתייחס רק לשדה שמופיע לפניו (נאכף בשרת), ולכן ההערכה היא מעבר יחיד לפי הסדר.

### ערך בחירה (`selections[field_id]`)
`{kind:"component", component_id, size_id?}` · `{kind:"text", value}` · `{kind:"choice", option_id}` · `{kind:"file", later, file?}` · `{kind:"personalization", mode:"pool"|"custom"|"file", component_id?, text?, file?}`. ערך ריק פירושו "ללא" (אין רכיב בשם "ללא").

## מנוע ההרכבה (`resolveKit`)

פונקציה טהורה אחת שרצה בדפדפן (משוב מיידי) ובשרת (מקור אמת). לכל שדה לפי הסדר:
1. הערכת `show_if` מול הבחירות שכבר נוקו. שדה מוסתר: הערך נמחק.
2. חישוב פריטים מותרים: מאגר נכון, לא מוסתר, זמין, ברשימת המותרים, תואם לכללי ההתאמה, ויש לו מידה זמינה (אם הוגדרו מידות).
3. בדיקת הערך: פריט לא שייך/לא זמין/לא תואם נמחק ומדווח ב־`cleared`. מידה חייבת להיות שייכת לפריט. מידה זמינה יחידה נבחרת אוטומטית; כמה מידות מחייבות בחירה.
4. שדה חובה ריק → שגיאה.
5. (שרת בלבד, `internal`) בסיס גדיל: צבע הלולאות בשדה המקור; אם אינו מותר לגדיל → שילוב חסום; אם אין לולאות → ברירת מחדל פנימית; אם אין → `needs_admin_decision` (לא מנחשים).

## שירות התמחור (`priceLine` / `priceOrder`)

- מחיר יחידה בסיסי = מחיר בסיס + Σ(מחיר אפקטיבי של רכיב × כמות בשדה) + מחירי אפשרויות בחירה. מחיר מידה מחליף את מחיר הרכיב (null = מחיר הרכיב, 0 תקף).
- תוספות ליחידה: `pricing.per_unit` של שדות שיש בהם ערך + משפטים ממאגר. תוספות חד־פעמיות: `pricing.one_time` + תוספות שהמנהלת מוסיפה. אינן מוזלות.
- מחיר מיוחד מחליף את המחיר הבסיסי רק כשהשילוב (רכיבים, מידות, אפשרויות) זהה לערכה המקורית; כברירת מחדל ללא הנחת כמות.
- מדרגת הנחה: הסף הגבוה ביותר שאינו עולה על הכמות (לפי שורה, או לפי סך ההזמנה בהגדרה).
- עיגול חצי־למעלה לאגורה במחיר ליחידה אחרי הנחה; סכום שורה = מחיר מוצג × כמות + חד־פעמיות.
- משלוח לא ידוע: `is_final=false` והסכום הוא סכום ביניים.
- השרת מחשב הכול מחדש (`/api/public/quote`, `/api/admin/quote`); הפלט הציבורי אינו כולל עלויות או בסיס גדיל.

## אחסון קבצים

- דלי `public`: תמונות מותאמות (WebP עד 1600px + תמונה ממוזערת 480px, שקיפות נשמרת), מוגשות ב־`/media/<key>` עם cache ארוך.
- דלי `private`: קבצי מקור (ובהמשך קבצי הזמנות). זמינים רק למנהלת דרך `/api/admin/files/<key>`.
- סוג התמונה נבדק לפי התוכן בפועל (sharp), עם מגבלות גודל ומידות.

## העלאה מרוכזת ללא כפילויות

כל טיוטה מקבלת UUID בדפדפן, והוא משמש כמזהה הרכיב. השמירה היא `INSERT … ON CONFLICT (id) DO NOTHING`, ולכן ניסיון חוזר מחזיר "exists" ולא יוצר כפילות. תמונות שנכשלו בהעלאה מנוסות שוב בלבד. אזהרת כפילות לפי שם קיים במאגר או שם כפול ברשימה.

## מאגרי צבעים

המנהלת מסמנת צבעים מהרשימה המרכזית בלבד. השרת יוצר/מעדכן שורה טכנית אחת לכל (מאגר, צבע), ייחודית במסד. ביטול סימון = `is_available=false`; סימון מחדש משחזר את אותה שורה ומזהה. שם וסמל נגזרים מהתגית ומהמיפוי הקבוע. `base_color_ids` של גדיל = בסיסי מתכת אפשריים (ברירת מחדל זהב+כסף).

## האתר הציבורי (שלב 3)
- דפי האתר בקבוצת הנתיבים `src/app/(site)`; הנתונים מ־`publicCatalog` (ללא עלויות, בסיס גדיל או קבצי מקור) והגדרות `business`, `content`, `pages`, `quote`.
- הסל נשמר בדפדפן (`localStorage`, מפתח `artiset_order_v1`); המחיר תמיד מחושב מחדש בשרת (`/api/public/quote`).
- הצעת המחיר היא דף להדפסה (`/quote`) שנשמר כ־PDF דרך הדפדפן — בלי תלות בספריית PDF בשרת.
- שליחת ההזמנה מוגנת ב־`ORDERS_ENABLED`; עד שלב 4 מוצגת הודעה כנה שהשליחה תיפתח בקרוב.
- תמונה חסרה מוצגת כמקום מסומן ("תמונה תתווסף בקרוב"); דף תוכן ריק מחזיר 404 ולא מופיע בתפריט.

## קליטת הזמנות ויישום הניהול (שלב 4)

תשתית משותפת, ולכן הקליטה היא טרנזקציה אחת: אימות + תמחור מחדש בשרת → יצירת `orders` עם צילום מצב מלא (כולל מזהי מופעי רכיבים, מידה ותוויתה, בסיס גדיל פנימי) → `source_request_id` ייחודי מונע כפילות (אותו מזהה מחזיר את ההזמנה הקיימת; מטען שונה נדחה) → מייל אחרי commit, וכשל מייל אינו מבטל הזמנה. אין צורך ב־outbox כי אין שרת נפרד.

- מימוש: `src/server/services/orders.ts` (`buildSnapshot`, `submitWebsiteOrder`), `POST /api/public/orders` (multipart), מספור ברצף מ־`order_number_seq` עם קידומת מההגדרות.
- קבצים נבדקים לפי הבתים הראשונים (PDF, PNG, JPEG, GIF, WEBP, HEIC, SVG, PS/EPS, ZIP/DOCX), עד 10 קבצים ו־20MB לקובץ, ונשמרים בדלי הפרטי תחת `orders/`. הורדה רק דרך `/api/admin/files`.
- `/app` משתמש באותה כניסת מנהלת; כל API תחת `/api/app/**` דורש `requireAdmin`.
- לוגיקה טהורה משותפת ב־`src/lib/orders.ts`: סכומים מחדש מצילום המצב, רשימת הכנה (`prepList`), מועמדי רכש ותצוגה מאוחדת (`consolidate`).
- רכש: אינדקס ייחודי חלקי על (הזמנה, שורה, מופע רכיב) ו־`ON CONFLICT DO UPDATE` — ייבוא חוזר מעדכן ולא משכפל. שינוי או ביטול ההזמנה מסמן `needs_review` ואינו דורס את הרכש.

## חריגות מתועדות מהאפיון

- **`components.is_hidden`**: האפיון מבחין בין "הסתרה" לבין "ביטול זמינות" (3.2, 6.2) אך לא מגדיר שדה. נוסף שדה בוליאני.
- **אין טבלת משתמשים**: מנהלת יחידה דרך משתני סביבה.
- **מחיקה**: רכיב או מידה שנמצאים בשימוש בסוג ערכה או בערכה מוכנה אינם נמחקים (מסתירים/משביתים).
- **שינוי סדר**: באמצעות כפתורי למעלה/למטה ולא בגרירה (נגיש למקלדת). אפשר להוסיף גרירה בהמשך.
- **תוספת מחיר לשדה** (`pricing.per_unit/one_time`) משמשת למחיר הדפסה והתאמה אישית, במקום מחיר גלובלי בהגדרות.
- **Rate limit של כניסה** בזיכרון התהליך. בפריסה מרובת שרתים יש להעביר ל־Redis או לשכבת ה־proxy.
