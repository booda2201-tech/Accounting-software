# ميزان · Mizan Cloud Accounting

منصة محاسبة وتخطيط موارد مؤسسات (Multi-Tenant Accounting & ERP SaaS) عربية/إنجليزية متعددة الشركات والدول (**مصر · السعودية · الكويت**)، مبنية بواجهة تنفيذية عصرية (Obsidian Dark & Executive Light) وتعمل بنظام **القيود المزدوجة الآلية (Double-Entry Auto-Posting)**.

> **English Summary:** Mizan Cloud Accounting is a multi-tenant, bilingual (Arabic RTL / English LTR) Accounting & ERP SaaS frontend supporting Egypt (`EG`), Saudi Arabia (`SA`), and Kuwait (`KW`) localization packs, automated double-entry accounting, multi-warehouse inventory, payroll, treasury & cheques, e-invoicing compliance hubs, POS, AI CFO Copilot & OCR bill scanning, and executive A4 / 80mm thermal printing.

---

## المزايا والوحدات الرئيسية | Core Modules

- **المحاسبة والمالية | Accounting & Finance:** شجرة الحسابات، مراكز التكلفة، القيود اليومية، الموازنات وتحليل الانحرافات، الجداول الدورية، إقفال السنة المالية، ومركز التقارير المالية (9 تقارير حية).
- **المبيعات والمشتريات | Sales & Purchases:** فواتير المبيعات والمشتريات، عروض الأسعار، أوامر الشراء، الإشعارات الدائنة والمدينة (المرتجعات)، دليل العملاء والموردين، نقاط البيع السريعة (**POS**).
- **الخزينة والعمليات | Treasury & Operations:** الصناديق والبنوك، السندات والتحويلات، دورة الشيكات وأوراق القبض/الدفع والتظهير، التسوية البنكية، المصروفات التشغيلية، العُهد المالية، والمرتبات والسُلف.
- **المخزون والأصول | Inventory ERP & Fixed Assets:** إدارة متعددة المستودعات، التحويلات المخزنية، التشغيلات والصلاحية والأرقام التسلسلية، الجرد والتسوية، إعادة الطلب والربحية، وسجل الأصول الثابتة والإهلاك الشهري.
- **الامتثال والذكاء الاصطناعي | Compliance & AI:** مركز الفاتورة الإلكترونية والضرائب (**ETA** لمصر / **ZATCA** والزكاة للسعودية / الامتثال الكويتي)، العملات وأسعار الصرف وإعادة التقييم، المساعد المالي الذكي (**CFO Copilot**)، وماسح الفواتير (**OCR**).
- **الإدارة متعددة الشركات | Multi-Tenant Administration:** لوحة Super Admin للتحكم في الشركات والوحدات المفعّلة، المستخدمين والصلاحيات، وسجل الحركات غير القابل للتعديل (Audit Log).

---

## التقنيات المستخدمة | Tech Stack

- **Angular 22** (Standalone Components, Signals, Reactive Forms, Lazy Routes)
- **Tailwind CSS 3** + **SCSS** (Design Tokens, Light/Dark Themes, Executive A4 & 80mm Print Engine)
- **GSAP** (Smooth KPI count-up & UI motion choreography)
- **AOS** (Scroll animations)
- **Chart.js** (Interactive financial analytics charts)
- **Lucide Angular** (Consistent vector iconography)
- **HttpClient + `mockBackendInterceptor`** (API-ready mock layer switchable per module)

---

## التشغيل المحلي | Local Setup

```bash
# 1. تثبيت الاعتمادات / Install dependencies
npm install

# 2. تشغيل خادم التطوير / Start dev server (http://localhost:4200/)
npm start

# 3. بناء نسخة الإنتاج / Production build (output: dist/mizan)
npm run build
```

> **ملاحظة Windows PowerShell:** في حال منع تشغيل ملفات `.ps1` بسبب ExecutionPolicy، استخدم `npm.cmd install` و`npm.cmd start` و`npm.cmd run build`.

---

## أدوار الدخول التجريبية | Demo Login Roles

في شاشة الدخول (`/auth/login`) يمكنك اختيار أحد أدوار التجربة السريعة والدخول مباشرة إلى لوحة التحكم:

| الدور (AR / EN) | الصلاحيات / Access |
| --- | --- |
| **مدير مالي (CFO / Finance Manager)** | صلاحيات كاملة على الدفاتر والتقارير والإعدادات |
| **محاسب عام (General Accountant)** | القيود اليومية والفواتير والسندات |
| **Super Admin** | إدارة الشركات والباقات وتفعيل/إيقاف الوحدات (`/super-admin`) |

*(بيانات تجريبية معبأة تلقائياً لـ 5 شركات عبر الدول الثلاث في `localStorage` مع إمكانية إنشاء شركة جديدة من `/auth/register-company`.)*

---

## حزم الدول | Country Packs (`EG` / `SA` / `KW`)

| الرمز | الدولة | العملة الأساسية | المنازل العشرية | ضريبة القيمة المضافة الافتراضية | الامتثال والفوترة | محرك الرواتب |
| :---: | --- | :---: | :---: | :---: | --- | --- |
| **`EG`** | مصر · Egypt | `EGP` (`ج.م`) | **2** | **14%** | ETA + نموذج 10 و41 (WHT) | `EG_TAX_INSURANCE` |
| **`SA`** | السعودية · Saudi Arabia | `SAR` (`ر.س`) | **2** | **15%** | ZATCA + الزكاة | `SA_GOSI_EOSB` |
| **`KW`** | الكويت · Kuwait | `KWD` (`د.ك`) | **3** | **0%** | الامتثال المالي (`NONE`) | `KW_PIFSS_EOSB` |

---

## التحويل من Mock إلى Backend حقيقي | Switching from Mock to Live Backend

كل طلبات البيانات تمر عبر `HttpClient` ومُعترض `mockBackendInterceptor` مع تحكم مستقل لكل وحدة داخل [`src/environments/environment.ts`](src/environments/environment.ts):

```ts
export const environment = {
  production: false,
  apiUrl: 'https://api.mizan.local', // استبدله بعنوان الـ API الفعلي
  enableDemoMode: true,              // اضبطه على false في الإنتاج
  mockModules: {
    expenses: true,
    custody: true,
    payroll: true,
    purchaseOrders: true,
    creditNotes: true,
    debitNotes: true,
    reconciliation: true,
    currencies: true,
    budgets: true,
    recurring: true,
    yearEndClosing: true,
    eta: true,
    cheques: true,
    aiCopilot: true,
    pos: true,
    inventoryOps: true,
    inventoryErp: true,
  },
};
```

- اضبط `mockModules.<module>` إلى **`false`** لتوجيه طلبات تلك الوحدة مباشرة إلى `apiUrl` مع إبقاء باقي الوحدات على الوضع التجريبي أثناء التكامل التدريجي.

---

## توثيق تسليم الباك إند | Backend Handoff Documentation

- [`docs/BACKEND_HANDOFF.md`](docs/BACKEND_HANDOFF.md) — المعمارية، ERD الكامل، قواعد القيود المزدوجة، ومصفوفة الصلاحيات RBAC.
- [`docs/openapi.yaml`](docs/openapi.yaml) — مواصفات OpenAPI لجميع الـ Endpoints والـ Schemas.
- [`docs/mizan-api.postman_collection.json`](docs/mizan-api.postman_collection.json) — مجموعة Postman جاهزة للاستيراد والاختبار.
