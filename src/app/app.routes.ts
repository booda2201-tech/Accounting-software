import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'auth/login',
    data: { mode: 'login' },
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
  },
  {
    path: 'auth/register-company',
    data: { mode: 'register' },
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
  },
  {
    path: '',
    loadComponent: () => import('./layout/app-shell').then((m) => m.AppShell),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'accounting/chart-of-accounts',
        data: {
          title: 'شجرة الحسابات',
          subtitle: 'أرصدة لحظية ودليل حسابات موحد',
          kind: 'accounts',
        },
        loadComponent: () => import('./features/finance/accounts').then((m) => m.Accounts),
      },
      {
        path: 'accounting/cost-centers',
        data: {
          title: 'مراكز التكلفة',
          subtitle: 'ربحية الفروع والمشروعات حسب المركز',
          kind: 'centers',
        },
        loadComponent: () => import('./features/finance/accounts').then((m) => m.Accounts),
      },
      {
        path: 'accounting/journal-entries',
        data: {
          title: 'القيود اليومية',
          subtitle: 'إنشاء واعتماد القيود المزدوجة',
          kind: 'journal',
        },
        loadComponent: () => import('./features/finance/journal').then((m) => m.Journal),
      },
      {
        path: 'accounting/budgets',
        data: {
          title: 'الموازنات وتحليل الانحرافات',
          subtitle: 'مقارنة المقدر بالفعلي من الأستاذ العام مع نسب التحقيق',
          kind: 'budgets',
        },
        loadComponent: () =>
          import('./features/finance/budgets-recurring').then((m) => m.BudgetsRecurring),
      },
      {
        path: 'accounting/recurring',
        data: {
          title: 'القيود والفواتير الدورية',
          subtitle: 'جدولة الحركات المتكررة والتنفيذ الفوري بنقرة واحدة',
          kind: 'recurring',
        },
        loadComponent: () =>
          import('./features/finance/budgets-recurring').then((m) => m.BudgetsRecurring),
      },
      {
        path: 'accounting/year-end-closing',
        data: {
          title: 'إقفال السنة المالية',
          subtitle: 'معالج الإقفال السنوي وترحيل النتيجة للأرباح المحتجزة (3201)',
          kind: 'closing',
        },
        loadComponent: () =>
          import('./features/finance/year-end-closing').then((m) => m.YearEndClosing),
      },
      {
        path: 'sales/invoices',
        data: {
          title: 'فواتير المبيعات',
          subtitle: 'فواتير العملاء والضريبة والفواتير الإلكترونية',
          kind: 'sale',
        },
        loadComponent: () => import('./features/commerce/commerce').then((m) => m.Commerce),
      },
      {
        path: 'sales/quotations',
        data: {
          title: 'عروض الأسعار',
          subtitle: 'إنشاء العرض وتحويله إلى فاتورة مبيعات',
          kind: 'quote',
        },
        loadComponent: () => import('./features/commerce/commerce').then((m) => m.Commerce),
      },
      {
        path: 'sales/credit-notes',
        data: {
          title: 'مرتجعات المبيعات والإشعارات الدائنة',
          subtitle: 'عكس المبيعات وضريبة المخرجات وإعادة المخزون تلقائياً',
          kind: 'credit',
        },
        loadComponent: () =>
          import('./features/commerce/orders-returns').then((m) => m.OrdersReturns),
      },
      {
        path: 'sales/customers',
        data: {
          title: 'دليل العملاء',
          subtitle: 'أرصدة الائتمان والكشوف والذمم',
          kind: 'customers',
        },
        loadComponent: () => import('./features/commerce/commerce').then((m) => m.Commerce),
      },
      {
        path: 'purchases/bills',
        data: {
          title: 'فواتير المشتريات',
          subtitle: 'فواتير الموردين والضريبة الضمنية',
          kind: 'purchase',
        },
        loadComponent: () => import('./features/commerce/commerce').then((m) => m.Commerce),
      },
      {
        path: 'purchases/orders',
        data: {
          title: 'أوامر الشراء',
          subtitle: 'اعتماد أوامر الشراء وتحويلها لفواتير مشتريات بنقرة واحدة',
          kind: 'po',
        },
        loadComponent: () =>
          import('./features/commerce/orders-returns').then((m) => m.OrdersReturns),
      },
      {
        path: 'purchases/debit-notes',
        data: {
          title: 'مرتجعات المشتريات والإشعارات المدينة',
          subtitle: 'عكس المشتريات وضريبة المدخلات وتحديث المخزون والموردين',
          kind: 'debit',
        },
        loadComponent: () =>
          import('./features/commerce/orders-returns').then((m) => m.OrdersReturns),
      },
      {
        path: 'purchases/vendors',
        data: {
          title: 'دليل الموردين',
          subtitle: 'الأرصدة وكشوف الحسابات والاعتمادات',
          kind: 'vendors',
        },
        loadComponent: () => import('./features/commerce/commerce').then((m) => m.Commerce),
      },
      {
        path: 'treasury',
        data: {
          title: 'الخزينة والبنوك',
          subtitle: 'الصناديق والسندات والتحويلات والشيكات',
          kind: 'treasury',
        },
        loadComponent: () => import('./features/operations/treasury').then((m) => m.Treasury),
      },
      {
        path: 'treasury/custody',
        data: {
          title: 'العُهد المالية والنثرية',
          subtitle: 'إدارة عُهد الموظفين وتعزيزها وتسويتها بالقيود التلقائية',
          kind: 'custody',
        },
        loadComponent: () => import('./features/operations/expenses').then((m) => m.Expenses),
      },
      {
        path: 'treasury/reconciliation',
        data: {
          title: 'التسوية البنكية',
          subtitle: 'مطابقة كشف البنك مع الرصيد الدفتري وإثبات العمولات',
          kind: 'reconciliation',
        },
        loadComponent: () =>
          import('./features/operations/reconciliation').then((m) => m.Reconciliation),
      },
      {
        path: 'expenses',
        data: {
          title: 'المصروفات التشغيلية',
          subtitle: 'تسجيل واعتماد المصروفات اليومية والضريبة القابلة للخصم',
          kind: 'expenses',
        },
        loadComponent: () => import('./features/operations/expenses').then((m) => m.Expenses),
      },
      {
        path: 'payroll',
        data: {
          title: 'المرتبات والسلف',
          subtitle: 'دليل الموظفين، صرف السُلف، واعتماد مسير الرواتب الشهري',
          kind: 'payroll',
        },
        loadComponent: () => import('./features/operations/payroll').then((m) => m.Payroll),
      },
      {
        path: 'operations/service-desk',
        data: {
          title: 'مكتب الخدمة وأوامر الشغل والاشتراكات',
          subtitle: 'إدارة أوامر الشغل (Job Cards)، قطع الغيار والمصنعية، وباقات العملاء',
          kind: 'serviceDesk',
        },
        loadComponent: () =>
          import('./features/operations/service-desk').then((m) => m.ServiceDesk),
      },
      {
        path: 'inventory',
        data: {
          title: 'المخزون والمستودعات',
          subtitle: 'منتجات وأذونات حركة ومستوى مخزون لحظي',
          kind: 'stock',
        },
        loadComponent: () => import('./features/inventory/inventory').then((m) => m.Inventory),
      },
      {
        path: 'fixed-assets',
        data: { title: 'الأصول الثابتة', subtitle: 'سجل الأصول والإهلاك الشهري', kind: 'assets' },
        loadComponent: () => import('./features/operations/resources').then((m) => m.Resources),
      },
      {
        path: 'reports',
        data: {
          title: 'مركز التقارير المالية',
          subtitle: 'دفتر الأستاذ والنتائج المالية والضريبة',
          kind: 'report',
        },
        loadComponent: () => import('./features/finance/reports').then((m) => m.Reports),
      },
      {
        path: 'tax/eta-hub',
        data: {
          title: 'مركز الضرائب والفاتورة الإلكترونية (ETA)',
          subtitle: 'طابور الإرسال للمصلحة، أكواد GS1/EGS، ونماذج 10 و41',
          kind: 'eta',
        },
        loadComponent: () => import('./features/finance/eta-hub').then((m) => m.EtaHub),
      },
      {
        path: 'ai-assistant',
        data: {
          title: 'المساعد المالي الذكي (Mizan AI)',
          subtitle: 'تنبيهات المخاطر اللحظية، المحادثة المالية، وماسح الفواتير OCR',
          kind: 'ai',
        },
        loadComponent: () => import('./features/operations/ai-assistant').then((m) => m.AiAssistant),
      },
      {
        path: 'pos',
        data: {
          title: 'نقاط البيع السريعة (POS)',
          subtitle: 'إصدار إيصالات B2C فورية مربوطة بالخزينة والمخزون وETA',
          kind: 'pos',
        },
        loadComponent: () => import('./features/commerce/pos').then((m) => m.Pos),
      },
      {
        path: 'admin/users',
        data: {
          title: 'المستخدمون والصلاحيات',
          subtitle: 'الأدوار ومصفوفة صلاحيات الشركات',
          kind: 'users',
        },
        loadComponent: () =>
          import('./features/administration/admin').then((m) => m.Administration),
      },
      {
        path: 'admin/audit-log',
        data: {
          title: 'سجل الحركات',
          subtitle: 'سجل تلقائي غير قابل للتعديل لكل العمليات المهمة',
          kind: 'audit',
        },
        loadComponent: () =>
          import('./features/administration/admin').then((m) => m.Administration),
      },
      {
        path: 'settings',
        data: {
          title: 'إعدادات الشركة',
          subtitle: 'الهوية المالية والفروع والفترات والضريبة',
          kind: 'settings',
        },
        loadComponent: () =>
          import('./features/administration/admin').then((m) => m.Administration),
      },
      {
        path: 'settings/currencies',
        data: {
          title: 'العملات وأسعار الصرف',
          subtitle: 'إدارة العملات الأجنبية وإعادة تقييم فروق العملة',
          kind: 'currencies',
        },
        loadComponent: () =>
          import('./features/administration/currencies').then((m) => m.Currencies),
      },
      {
        path: 'super-admin',
        data: {
          title: 'إدارة الشركات',
          subtitle: 'لوحة إدارة ميزان · الاشتراكات والوحدات',
          kind: 'super',
        },
        loadComponent: () =>
          import('./features/administration/admin').then((m) => m.Administration),
      },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
