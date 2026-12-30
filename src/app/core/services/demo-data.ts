import {
  Account,
  Book,
  Cheque,
  CurrencyRate,
  CustomerSubscription,
  Employee,
  EmployeeCustody,
  EtaSubmission,
  Invoice,
  JournalLine,
  OperatingExpense,
  Party,
  PayrollLine,
  PayrollRun,
  PosReceipt,
  PosShift,
  Product,
  PurchaseOrder,
  ReturnNote,
  ScrapRecord,
  StockBatch,
  StockMovement,
  StockSerial,
  Tenant,
  Warehouse,
  WarehouseTransfer,
  WorkOrder,
} from '../models/accounting.models';
import { INDUSTRY_PACK_PRESETS } from '../models/industry-pack.models';
import { COUNTRY_PACKS } from '../models/localization.models';
import { amounts, entry, invoiceLines, line, paymentLines, round, sum } from './ledger';
import { etaUuid, zatcaUuid } from '../utils/invoice-print.util';
import { encodeZatcaTlv } from '../utils/zatca-tlv.util';
import { formatMoney } from '../utils/money.util';

export const modules = {
  accounting: true,
  costCenters: true,
  sales: true,
  purchases: true,
  treasury: true,
  inventory: true,
  fixedAssets: true,
  eInvoicing: true,
  payroll: true,
  aiCopilot: true,
  pos: true,
  serviceDesk: true,
  shifts: true,
};

export const companies: Tenant[] = [
  {
    id: 'rwad',
    type: 'trading',
    industryPack: 'enterprise_trading',
    name: 'شركة الرواد للتجارة والتوزيع',
    nameEn: 'Al-Rowad Trading & Distribution Co.',
    taxId: '421-608-253',
    address: '٣٢ شارع النصر، مدينة نصر، القاهرة',
    addressEn: '32 Al-Nasr St, Nasr City, Cairo, Egypt',
    color: '#E5B94C',
    currency: 'EGP',
    countryPack: COUNTRY_PACKS.EG,
    plan: 'شركات كبرى',
    active: true,
    modules: { ...INDUSTRY_PACK_PRESETS.enterprise_trading.defaultModules },
  },
  {
    id: 'nile',
    type: 'services',
    industryPack: 'institution_services',
    name: 'مجموعة النيل للخدمات الهندسية',
    nameEn: 'Nile Engineering Services Group',
    taxId: '518-342-716',
    address: '١٨ شارع التحرير، الدقي، الجيزة',
    addressEn: '18 Al-Tahrir St, Dokki, Giza, Egypt',
    color: '#38BDF8',
    currency: 'EGP',
    countryPack: COUNTRY_PACKS.EG,
    plan: 'أعمال',
    active: true,
    modules: { ...INDUSTRY_PACK_PRESETS.institution_services.defaultModules },
  },
  {
    id: 'ofq',
    type: 'medical',
    industryPack: 'enterprise_trading',
    name: 'أفق للتوريدات الطبية',
    nameEn: 'Ofoq Medical Supplies Co.',
    taxId: '637-310-845',
    address: '١٢ شارع فوزي معاذ، سموحة، الإسكندرية',
    addressEn: '12 Fawzi Moaz St, Smouha, Alexandria, Egypt',
    color: '#10B981',
    currency: 'EGP',
    countryPack: COUNTRY_PACKS.EG,
    plan: 'شركات كبرى',
    active: true,
    modules: { ...INDUSTRY_PACK_PRESETS.enterprise_trading.defaultModules },
  },
  {
    id: 'najd',
    type: 'services',
    industryPack: 'institution_services',
    name: 'شركة نجد للحلول المتقدمة',
    nameEn: 'Najd Advanced Solutions Co.',
    taxId: '310123456700003',
    address: 'طريق الملك فهد، حي العليا، الرياض 12214، المملكة العربية السعودية',
    addressEn: 'King Fahd Rd, Al Olaya, Riyadh 12214, Saudi Arabia',
    color: '#10B981',
    currency: 'SAR',
    countryPack: COUNTRY_PACKS.SA,
    plan: 'شركات كبرى',
    active: true,
    modules: { ...INDUSTRY_PACK_PRESETS.institution_services.defaultModules },
  },
  {
    id: 'salmiya',
    type: 'trading',
    industryPack: 'retail_ecommerce',
    name: 'مجموعة السالمية للتجارة العامة',
    nameEn: 'Al-Salmiya General Trading Group',
    taxId: 'KW-CL-2026-88412',
    address: 'شارع سالم المبارك، السالمية، مدينة الكويت، دولة الكويت',
    addressEn: 'Salem Al-Mubarak St, Salmiya, Kuwait City, Kuwait',
    color: '#38BDF8',
    currency: 'KWD',
    countryPack: COUNTRY_PACKS.KW,
    plan: 'شركات كبرى',
    active: true,
    modules: { ...INDUSTRY_PACK_PRESETS.retail_ecommerce.defaultModules },
  },
  {
    id: 'mazaq',
    type: 'trading',
    industryPack: 'cafe_restaurant',
    name: 'كافيه ومطعم مذاق',
    nameEn: 'Mazaq Cafe & Bistro',
    taxId: '719-405-228',
    address: '١٤ شارع ٩، المعادي، القاهرة',
    addressEn: '14 Road 9, Maadi, Cairo, Egypt',
    color: '#F59E0B',
    currency: 'EGP',
    countryPack: COUNTRY_PACKS.EG,
    plan: 'أعمال',
    active: true,
    modules: { ...INDUSTRY_PACK_PRESETS.cafe_restaurant.defaultModules },
  },
  {
    id: 'elite',
    type: 'services',
    industryPack: 'service_center',
    name: 'مركز النخبة للخدمة والصيانة',
    nameEn: 'Elite Service & Maintenance Center',
    taxId: '812-559-341',
    address: '٢٧ محور جمال عبدالناصر، التجمع الخامس، القاهرة',
    addressEn: '27 Gamal Abdel Nasser Axis, New Cairo, Egypt',
    color: '#10B981',
    currency: 'EGP',
    countryPack: COUNTRY_PACKS.EG,
    plan: 'شركات كبرى',
    active: true,
    modules: { ...INDUSTRY_PACK_PRESETS.service_center.defaultModules },
  },
];

interface SeedProfile {
  prefix: string;
  factor: number;
  priceScale: number;
  centers: string;
  products: string;
  clients: string;
  vendors: string;
  assets: string;
  staff: string;
  extraEmp: string;
  warehouses: [string, string];
  cats: string[];
  basePrices: number[];
  baseAssets: number[];
  cashOpen: number;
  bankOpen: number;
  bank2Open: number;
  baseRevenue: number;
  revStep: number;
  revWave: number;
  baseSalary: number;
  baseRent: number;
  baseGeneral: number;
  cashTransfer: number;
  phonePrefix: string;
  barcodePrefix: string;
  codePrefix: string;
  empBasics: { basic: number; allow: number; nat: 'local' | 'expat'; years: number }[];
  expAmounts: number[];
  custodyBase: { limit: number; issued: number; settled: number }[];
  chequeBase: number[];
  b2cSub: number;
  budgetScale: number;
  recScale: number;
}

const egIndustries: Record<Tenant['type'], SeedProfile> = {
  trading: {
    prefix: 'RW',
    factor: 1,
    priceScale: 1,
    centers: 'فرع القاهرة الرئيسية|فرع الإسكندرية|مشاريع التوريد الحكومي|مبيعات الجملة',
    products:
      'كرتونة زيت ذرة ١ لتر|أرز مصري فاخر ٢٥ كجم|عبوة شاي أسود ٥ كجم|كرتونة سكر أبيض|مناديل ورقية ٢٤ عبوة|بن محوج ١ كجم|كرتونة حليب كامل الدسم|عبوة مسحوق غسيل ١٠ كجم|دقيق مخابز ٥٠ كجم',
    clients:
      'مؤسسة بدر التجارية|شركة الأمان للخدمات|أسواق الدلتا الحديثة|متاجر الصفوة|أولاد خليل للتوزيع|جمعية العاملين بحلوان|سوبر ماركت الرحاب',
    vendors:
      'مطاحن الوادي|مصانع المنارة للزيوت|النخيل للأغذية|النور للتعبئة|الشرق للمنظفات|الدلتا للحبوب',
    assets: 'شاحنة توزيع إيسوزو|رافعة شوكية|خط تعبئة وتغليف|ثلاجة عرض تجارية',
    staff: 'أحمد صلاح|نورهان علي|مريم سامي|كريم طارق',
    extraEmp: 'طارق عبدالرحمن',
    warehouses: ['مدينة نصر', 'العامرية'],
    cats: ['مواد غذائية', 'مشروبات', 'منظفات ومنزلية'],
    basePrices: [925, 680, 540, 340, 290, 410, 670, 515, 860],
    baseAssets: [680000, 210000, 360000, 140000],
    cashOpen: 315000,
    bankOpen: 695000,
    bank2Open: 0,
    baseRevenue: 485000,
    revStep: 35000,
    revWave: 92000,
    baseSalary: 97000,
    baseRent: 28500,
    baseGeneral: 18200,
    cashTransfer: 45000,
    phonePrefix: '010',
    barcodePrefix: '622100',
    codePrefix: 'EG',
    empBasics: [
      { basic: 24000, allow: 6000, nat: 'local', years: 6 },
      { basic: 14500, allow: 3200, nat: 'local', years: 4 },
      { basic: 12000, allow: 2800, nat: 'local', years: 3 },
      { basic: 9500, allow: 2000, nat: 'local', years: 2 },
      { basic: 8200, allow: 1800, nat: 'local', years: 2 },
    ],
    expAmounts: [6200, 4100, 2300, 8500, 5400, 1450],
    custodyBase: [
      { limit: 25000, issued: 18000, settled: 6200 },
      { limit: 15000, issued: 11500, settled: 4100 },
      { limit: 12000, issued: 8500, settled: 2300 },
    ],
    chequeBase: [78000, 46000, 21500, 34500, 52000, 29000],
    b2cSub: 1850,
    budgetScale: 1,
    recScale: 1,
  },
  services: {
    prefix: 'NE',
    factor: 1.35,
    priceScale: 1.35,
    centers: 'المكتب الفني بالدقي|مشروع العلمين الجديدة|صيانة المصانع|إشراف العاصمة الإدارية',
    products:
      'لوحة توزيع كهربائية|كابل نحاس ١٦ مم|قاطع تيار ثلاثي|وحدة تحكم صناعي|حساس ضغط رقمي|طقم أدوات صيانة|كشاف مواقع ١٠٠ وات|مضخة مياه غاطسة|ماسورة مجلفنة ٢ بوصة',
    clients:
      'المدائن للتطوير العقاري|المتحدة للمقاولات|الجيزة للصناعات|بنيان للمشروعات|مجموعة الصفا العمرانية|الساحل للاستثمار|القاهرة للتشييد',
    vendors:
      'المصرية للكابلات|مصنع الأهرام للوحات|الوفاء للمضخات|البدر للمهمات|الاتحاد للمعدات|تقنيات التحكم الحديثة',
    assets: 'جهاز مسح طبوغرافي|سيارة مواقع|مولد ديزل|محطة تصميم هندسي',
    staff: 'ياسمين مصطفى|شريف حسن|علي يونس|سارة محمود',
    extraEmp: 'طارق عبدالرحمن',
    warehouses: ['الدقي', 'العلمين'],
    cats: ['كهرباء ولوحات', 'كابلات', 'معدات مواقع'],
    basePrices: [925, 680, 540, 340, 290, 410, 670, 515, 860],
    baseAssets: [680000, 210000, 360000, 140000],
    cashOpen: 315000,
    bankOpen: 695000,
    bank2Open: 0,
    baseRevenue: 485000,
    revStep: 35000,
    revWave: 92000,
    baseSalary: 97000,
    baseRent: 28500,
    baseGeneral: 18200,
    cashTransfer: 45000,
    phonePrefix: '010',
    barcodePrefix: '622100',
    codePrefix: 'EG',
    empBasics: [
      { basic: 24000, allow: 6000, nat: 'local', years: 6 },
      { basic: 14500, allow: 3200, nat: 'local', years: 4 },
      { basic: 12000, allow: 2800, nat: 'local', years: 3 },
      { basic: 9500, allow: 2000, nat: 'local', years: 2 },
      { basic: 8200, allow: 1800, nat: 'local', years: 2 },
    ],
    expAmounts: [6200, 4100, 2300, 8500, 5400, 1450],
    custodyBase: [
      { limit: 25000, issued: 18000, settled: 6200 },
      { limit: 15000, issued: 11500, settled: 4100 },
      { limit: 12000, issued: 8500, settled: 2300 },
    ],
    chequeBase: [78000, 46000, 21500, 34500, 52000, 29000],
    b2cSub: 1850,
    budgetScale: 1.35,
    recScale: 1.35,
  },
  medical: {
    prefix: 'OF',
    factor: 1.65,
    priceScale: 1.65,
    centers: 'مقر سموحة|فرع المنصورة|توريدات المستشفيات|قطاع المعامل',
    products:
      'قفازات فحص نيتريل|شاش طبي معقم|كمامات جراحية|سرنجات ٥ مل|جهاز قياس ضغط|شرائط سكر الدم|أنابيب سحب عينات|طقم محاليل وريدي|مطهر طبي ٥ لتر',
    clients:
      'مستشفى الشروق التخصصي|معامل الحياة|مركز طيبة الطبي|عيادات الأندلس|مستشفى السلام الدولي|صيدليات نبض|مركز الأمل للأشعة',
    vendors:
      'النقاء للمستلزمات|ميديكال إيجيبت|مصنع الحياة للبلاستيك|الشفاء للأجهزة|الصفا للتعقيم|المتقدمة للتحاليل',
    assets: 'سيارة نقل مبرد|ثلاجة طبية|جهاز تعقيم بخاري|وحدة تنقية مياه',
    staff: 'محمود حمدي|دينا عادل|عمر سامح|هبة شوقي',
    extraEmp: 'طارق عبدالرحمن',
    warehouses: ['سموحة', 'المنصورة'],
    cats: ['مستلزمات فحص', 'تعقيم ووقاية', 'أجهزة طبية'],
    basePrices: [925, 680, 540, 340, 290, 410, 670, 515, 860],
    baseAssets: [680000, 210000, 360000, 140000],
    cashOpen: 315000,
    bankOpen: 695000,
    bank2Open: 0,
    baseRevenue: 485000,
    revStep: 35000,
    revWave: 92000,
    baseSalary: 97000,
    baseRent: 28500,
    baseGeneral: 18200,
    cashTransfer: 45000,
    phonePrefix: '010',
    barcodePrefix: '622100',
    codePrefix: 'EG',
    empBasics: [
      { basic: 24000, allow: 6000, nat: 'local', years: 6 },
      { basic: 14500, allow: 3200, nat: 'local', years: 4 },
      { basic: 12000, allow: 2800, nat: 'local', years: 3 },
      { basic: 9500, allow: 2000, nat: 'local', years: 2 },
      { basic: 8200, allow: 1800, nat: 'local', years: 2 },
    ],
    expAmounts: [6200, 4100, 2300, 8500, 5400, 1450],
    custodyBase: [
      { limit: 25000, issued: 18000, settled: 6200 },
      { limit: 15000, issued: 11500, settled: 4100 },
      { limit: 12000, issued: 8500, settled: 2300 },
    ],
    chequeBase: [78000, 46000, 21500, 34500, 52000, 29000],
    b2cSub: 1850,
    budgetScale: 1.65,
    recScale: 1.65,
  },
};

const saProfile: SeedProfile = {
  prefix: 'NJ',
  factor: 1,
  priceScale: 1,
  centers: 'المقر الرئيسي - الرياض|فرع جدة|مشاريع المنطقة الشرقية|القطاع الحكومي',
  products:
    'خادم سحابي Dell PowerEdge|راوتر شبكات Cisco Enterprise|رخصة أمن سيبراني سنوية|كابل ألياف بصرية 100م|جهاز بصمة وحضور ذكي|شاشة مؤتمرات 75 بوصة|وحدة تخزين NAS 16TB|موزع طاقة UPS 3KVA|حزمة استضافة سحابية مخصصة',
  clients:
    'شركة اليمامة للإنشاءات|مجموعة العثيم التجارية|شركة المراعي للتوزيع|مؤسسة الفيصل التقنية|شركة دار الأركان|مجموعة بن داود القابضة|شركة تطوير للخدمات',
  vendors:
    'شركة الشرق الأوسط للتقنية|موزع سيسكو السعودية|مجموعة جرير للأعمال|شركة حلول السحابة|مؤسسة الرياض للإلكترونيات|المتقدمة للشبكات',
  assets: 'سيارة عمليات تويوتا هايلكس|بنية خوادم ومراكز بيانات|تجهيزات مكتب العليا|نظام مراقبة وتحكم ذكي',
  staff: 'فهد العتيبي|سارة القحطاني|عبدالله الشهري|خالد الدوسري',
  extraEmp: 'عمر المنصور',
  warehouses: ['مستودع الرياض', 'مستودع جدة'],
  cats: ['بنية تحتية', 'شبكات وأمن', 'خدمات سحابية'],
  basePrices: [12500, 4200, 1850, 920, 1450, 6800, 3950, 2150, 5400],
  baseAssets: [145000, 280000, 195000, 92000],
  cashOpen: 85000,
  bankOpen: 420000,
  bank2Open: 215000,
  baseRevenue: 265000,
  revStep: 18500,
  revWave: 32000,
  baseSalary: 68500,
  baseRent: 18000,
  baseGeneral: 9400,
  cashTransfer: 15000,
  phonePrefix: '+9665',
  barcodePrefix: '628100',
  codePrefix: 'SA',
  empBasics: [
    { basic: 18000, allow: 6000, nat: 'local', years: 7 },
    { basic: 12000, allow: 4000, nat: 'local', years: 4 },
    { basic: 10500, allow: 3500, nat: 'expat', years: 6 },
    { basic: 7500, allow: 2500, nat: 'expat', years: 3 },
    { basic: 9000, allow: 3000, nat: 'local', years: 2 },
  ],
  expAmounts: [3200, 2400, 1150, 4800, 2950, 680],
  custodyBase: [
    { limit: 15000, issued: 9500, settled: 3200 },
    { limit: 10000, issued: 6200, settled: 2400 },
    { limit: 8000, issued: 4500, settled: 1150 },
  ],
  chequeBase: [45000, 28500, 12000, 19500, 34000, 16500],
  b2cSub: 1450,
  budgetScale: 0.55,
  recScale: 0.63,
};

const kwProfile: SeedProfile = {
  prefix: 'SL',
  factor: 1,
  priceScale: 1,
  centers: 'المقر الرئيسي - مدينة الكويت|فرع السالمية|مخازن الشويخ|توريدات الشركات',
  products:
    'كرتونة زيت زيتون بكر 1 لتر|أرز بسمتي هندي 20 كجم|علبة قهوة عربية محمصة 500 جم|كرتونة مياه معدنية 24 عبوة|طقم ضيافة زجاجي فاخر|عبوة تمر سكري فاخر 2 كجم|كرتونة حليب طويل الأجل|منظف أرضيات مركّز 4 لتر|أكياس تخزين غذائية 100 قطعة',
  clients:
    'شركة مركز سلطان للتجارة|جمعية السالمية التعاونية|مجموعة الشايع التجارية|شركة الخليج للتجهيزات|أسواق القرين الحديثة|شركة البابطين للخدمات|مؤسسة المرقاب للتوريد',
  vendors:
    'شركة المطاحن الكويتية|مؤسسة الشويخ للأغذية|الخليج للتعبئة والتغليف|الوطنية للمنتجات الغذائية|الصفاة للاستيراد والتوزيع|الكويت للتجارة العامة',
  assets: 'شاحنة توزيع مبردة|رافعة شوكية كهربائية|نظام أرفف مستودعات الشويخ|أجهزة نقاط بيع وموازين رقمية',
  staff: 'يوسف المطيري|نورة العنزي|حمد الرشيدي|دلال الشمري',
  extraEmp: 'مصطفى حسن',
  warehouses: ['مستودع الشويخ', 'فرع السالمية'],
  cats: ['أغذية ومشروبات', 'ضيافة وتمور', 'منظفات وتعبئة'],
  basePrices: [14.75, 11.25, 4.875, 2.35, 18.625, 7.5, 5.45, 3.125, 2.875],
  baseAssets: [14250.5, 6800.25, 9450.75, 3120.0],
  cashOpen: 12450.5,
  bankOpen: 48250.75,
  bank2Open: 26800.375,
  baseRevenue: 24850.5,
  revStep: 1425.25,
  revWave: 2150.75,
  baseSalary: 6850.0,
  baseRent: 1850.5,
  baseGeneral: 745.25,
  cashTransfer: 1500.0,
  phonePrefix: '+9659',
  barcodePrefix: '627100',
  codePrefix: 'KW',
  empBasics: [
    { basic: 1650.0, allow: 450.0, nat: 'local', years: 8 },
    { basic: 1150.0, allow: 300.0, nat: 'local', years: 4 },
    { basic: 980.0, allow: 220.0, nat: 'local', years: 3 },
    { basic: 620.0, allow: 150.0, nat: 'expat', years: 6 },
    { basic: 540.0, allow: 110.0, nat: 'expat', years: 2 },
  ],
  expAmounts: [285.5, 195.25, 94.375, 412.5, 230.75, 48.25],
  custodyBase: [
    { limit: 1500.0, issued: 950.0, settled: 285.5 },
    { limit: 1000.0, issued: 620.5, settled: 195.25 },
    { limit: 750.0, issued: 410.0, settled: 94.375 },
  ],
  chequeBase: [3250.5, 1840.25, 765.0, 1420.75, 2150.5, 980.25],
  b2cSub: 142.375,
  budgetScale: 0.055,
  recScale: 0.065,
};

export const roles = ['مدير مالي', 'محاسب', 'أمين مخزن', 'مراجع'];

function buildCurrencies(base: Tenant['currency']): CurrencyRate[] {
  const toBase: Record<Tenant['currency'], Record<'EGP' | 'SAR' | 'KWD' | 'USD' | 'EUR', number>> = {
    EGP: { EGP: 1, SAR: 13.2, KWD: 161.2, USD: 49.5, EUR: 53.4 },
    SAR: { EGP: 0.0758, SAR: 1, KWD: 12.21, USD: 3.75, EUR: 4.05 },
    KWD: { EGP: 0.006, SAR: 0.082, KWD: 1, USD: 0.307, EUR: 0.332 },
  };
  const meta: { code: 'EGP' | 'SAR' | 'KWD' | 'USD' | 'EUR'; name: string; symbol: string }[] = [
    { code: 'EGP', name: 'جنيه مصري', symbol: 'ج.م' },
    { code: 'SAR', name: 'ريال سعودي', symbol: 'ر.س' },
    { code: 'KWD', name: 'دينار كويتي', symbol: 'د.ك' },
    { code: 'USD', name: 'دولار أمريكي', symbol: '$' },
    { code: 'EUR', name: 'يورو أوروبي', symbol: '€' },
  ];
  const rates = toBase[base];
  const dec = base === 'KWD' ? 3 : 2;
  return meta.map((m) => {
    const r = rates[m.code];
    const isBase = m.code === base;
    return {
      code: m.code,
      name: m.name,
      symbol: m.symbol,
      rate: r,
      isBase,
      updatedAt: isBase ? '2026-12-29' : '2026-12-28',
      history: isBase
        ? [{ date: '2026-01-01', rate: 1 }]
        : [
            { date: '2026-10-01', rate: round(r * 0.985, dec) },
            { date: '2026-11-15', rate: round(r * 0.994, dec) },
            { date: '2026-12-28', rate: r },
          ],
    };
  });
}

function calcEmployeeStats(
  basic: number,
  allow: number,
  nat: 'local' | 'expat',
  years: number,
  pack: Tenant['countryPack'],
  k: number,
) {
  const dec = pack.currencyDecimals;
  const gross = round(basic + allow, dec);
  if (pack.payrollPack === 'SA_GOSI_EOSB') {
    const insurance = nat === 'local' ? round(gross * 0.0975, dec) : 0;
    const eosb = years <= 5 ? round((gross * 0.5) / 12, dec) : round(gross / 12, dec);
    return { socialInsurance: insurance, incomeTax: 0, eosbAccrual: eosb };
  }
  if (pack.payrollPack === 'KW_PIFSS_EOSB') {
    const insurance = nat === 'local' ? round(gross * 0.105, dec) : 0;
    const eosb =
      years <= 5 ? round((gross * (15 / 26)) / 12, dec) : round(gross / 12, dec);
    return { socialInsurance: insurance, incomeTax: 0, eosbAccrual: eosb };
  }
  // Egypt social insurance & income tax (scaled proportionally by industry factor k)
  const egIns = round(gross * 0.082, dec);
  const egTax = round(gross * (gross > 20000 * k ? 0.088 : gross > 13000 * k ? 0.058 : 0.038), dec);
  return { socialInsurance: egIns, incomeTax: egTax, eosbAccrual: 0 };
}

export function seed(tenant: Tenant): Book {
  const pack = tenant.countryPack ?? COUNTRY_PACKS.EG;
  const dec = pack.currencyDecimals;
  const vatRate = pack.defaultVatRate;
  const d: SeedProfile =
    pack.countryCode === 'SA'
      ? saProfile
      : pack.countryCode === 'KW'
        ? kwProfile
        : egIndustries[tenant.type];
  const k = pack.countryCode === 'EG' ? d.factor : 1;

  const insuranceLabel =
    pack.payrollPack === 'SA_GOSI_EOSB'
      ? 'التأمينات الاجتماعية مستحقة (GOSI)'
      : pack.payrollPack === 'KW_PIFSS_EOSB'
        ? 'التأمينات الاجتماعية مستحقة (PIFSS)'
        : 'تأمينات اجتماعية مستحقة';

  const accounts: Account[] = [
    ['cash', '1101', 'الصندوق الرئيسي'],
    ['bank', '1102', pack.primaryBankNameAr],
    ...(pack.countryCode !== 'EG' ? ([['bank2', '1103', pack.secondaryBankNameAr]] as const) : []),
    ['custody', '1105', 'عُهد موظفين ونثرية'],
    ['advances', '1106', 'سلف العاملين'],
    ['ar', '1201', 'عملاء تجاريون'],
    ['input', '1202', 'ضريبة القيمة المضافة على المشتريات'],
    ['notesRec', '1203', 'أوراق قبض (شيكات في الحافظة)'],
    ['chequesColl', '1204', 'شيكات تحت التحصيل'],
    ['shippingCod', '1205', 'تحصيلات شركات الشحن (COD)'],
    ['inventory', '1301', 'المخزون السلعي'],
    ['assets', '1401', 'الأصول الثابتة'],
    ['accum', '1402', 'مجمع الإهلاك'],
    ['ap', '2101', 'موردون تجاريون'],
    ['notesPay', '2102', 'أوراق دفع (شيكات صادرة)'],
    ['vat', '2203', 'ضريبة القيمة المضافة على المبيعات'],
    ['insurancePayable', '2204', insuranceLabel],
    ['payrollTax', '2205', 'ضريبة كسب عمل مستحقة'],
    ['eosbProvision', '2206', 'مخصص مكافأة نهاية الخدمة'],
    ['deferredRevenue', '2207', 'إيرادات مقدمة واشتراكات'],
    ['capital', '3101', 'رأس المال المدفوع'],
    ['retained', '3201', 'الأرباح المحتجزة'],
    ['sales', '4101', 'إيراد المبيعات'],
    ['salesReturns', '4102', 'مردودات المبيعات'],
    ['serviceRevenue', '4103', 'إيرادات الخدمات والاشتراكات'],
    ['other', '4201', 'إيرادات أخرى'],
    ['fxDiff', '4202', 'فروق تقييم عملة'],
    ['expense', '5101', 'تكلفة البضاعة المباعة'],
    ['salary', '5201', 'الرواتب'],
    ['rent', '5202', 'الإيجار'],
    ['general', '5203', 'مصروفات تشغيل'],
    ['dep', '5204', 'إهلاك الأصول'],
    ['bankFees', '5205', 'عمولات ومصاريف بنكية'],
    ['utilities', '5206', 'كهرباء ومرافق واتصالات'],
    ['maintenance', '5207', 'صيانة وتشغيل'],
    ['eosbExpense', '5208', 'مصروف مكافأة نهاية الخدمة'],
    ['scrapLoss', '5209', 'خسائر تالف ومخزون راكد'],
    ['cashVariance', '5210', 'فروق عجز الخزينة والورديات'],
  ].map(([id, code, name]) => ({
    id,
    code,
    name,
    balance: 0,
    nature: code.match(/^[234]/) || id === 'accum' ? 'credit' : 'debit',
  }));

  const centers = d.centers.split('|');
  const whNames = {
    main: d.warehouses[0],
    branch: d.warehouses[1],
    van:
      pack.countryCode === 'SA'
        ? 'سيارة التوزيع - مندوب الرياض'
        : pack.countryCode === 'KW'
          ? 'سيارة التوزيع - السالمية'
          : 'سيارة التوزيع - مندوب 1',
    scrap: 'مخزن الهوالك والتوالف',
  };
  const warehouses: Warehouse[] = [
    {
      id: 'wh-main',
      code: d.prefix + '-WH01',
      name: whNames.main,
      type: 'main',
      center: centers[0],
      keeper: d.staff.split('|')[2],
      isSellable: true,
      active: true,
    },
    {
      id: 'wh-branch',
      code: d.prefix + '-WH02',
      name: whNames.branch,
      type: 'branch',
      center: centers[1],
      keeper: d.staff.split('|')[3],
      isSellable: true,
      active: true,
    },
    {
      id: 'wh-van',
      code: d.prefix + '-VAN1',
      name: whNames.van,
      type: 'van',
      center: centers[3] ?? centers[0],
      keeper: d.extraEmp,
      isSellable: true,
      active: true,
    },
    {
      id: 'wh-scrap',
      code: d.prefix + '-SCRP',
      name: whNames.scrap,
      type: 'scrap',
      center: centers[0],
      keeper: d.staff.split('|')[2],
      isSellable: false,
      active: true,
    },
  ];

  const baseUoms =
    pack.countryCode === 'SA'
      ? ['وحدة', 'قطعة', 'رخصة', 'لفة', 'جهاز', 'شاشة', 'وحدة', 'جهاز', 'باقة']
      : ['عبوة', 'كيس', 'علبة', 'كيس', 'عبوة', 'عبوة', 'عبوة', 'عبوة', 'شوال'];
  const secUoms =
    pack.countryCode === 'SA'
      ? ['طقم', 'كرتونة', 'باقة 5', 'صندوق', 'كرتونة', 'صندوق', 'صندوق', 'كرتونة', 'عقد']
      : ['كرتونة', 'بالتة', 'كرتونة', 'كرتونة', 'كرتونة', 'كرتونة', 'كرتونة', 'كرتونة', 'بالتة'];
  const uomFactors = [12, 10, 6, 12, 24, 12, 12, 6, 10];
  const trackingModes: ('none' | 'batch' | 'serial')[] = [
    'batch',
    'batch',
    'none',
    'batch',
    'batch',
    'serial',
    'batch',
    'none',
    'serial',
  ];

  const products: Product[] = d.products.split('|').map((name, i) => {
    const sku = d.prefix + '-' + (101 + i);
    const totalSellable = Math.round([420, 27, 680, 145, 78, 15, 225, 385, 51][i] * k);
    const mainQty = Math.round(totalSellable * 0.62);
    const branchQty = Math.round(totalSellable * 0.28);
    const vanQty = Math.max(0, totalSellable - mainQty - branchQty);
    const scrapQty = i === 0 ? 4 : 0;
    const costPrice = round(d.basePrices[i] * d.priceScale, dec);
    const salePrice = round(costPrice * (i % 3 === 0 ? 1.32 : i % 3 === 1 ? 1.28 : 1.38), dec);
    const q1 = Math.max(1, Math.round(totalSellable * 0.45));
    const q2 = Math.max(0, totalSellable - q1);
    const expiryDate =
      i === 1
        ? '2026-12-10' // expired alert
        : i === 5 || i === 4
          ? '2027-01-18' // <30 days alert
          : i === 0
            ? '2027-02-15' // <60 days alert
            : '2027-11-30';
    return {
      name,
      sku,
      qty: mainQty + branchQty + vanQty,
      warehouse: d.warehouses[0],
      price: costPrice,
      salePrice,
      minimum: 60,
      maxStock: 500,
      reservedQty: i === 0 ? 18 : i === 2 ? 12 : i === 6 ? 8 : 0,
      batchNo: `B26-${d.prefix}-${140 + i * 7}`,
      expiryDate,
      category: d.cats[i % d.cats.length],
      etaCode: `${d.codePrefix}-${d.prefix}-1000${101 + i}`,
      taxType: 'T1' as const,
      barcode: `${d.barcodePrefix}${String(101 + i).padStart(4, '0')}`,
      baseUom: baseUoms[i],
      secondaryUom: secUoms[i],
      uomFactor: uomFactors[i],
      trackingMode: trackingModes[i],
      warehouseQty: {
        'wh-main': mainQty,
        'wh-branch': branchQty,
        'wh-van': vanQty,
        'wh-scrap': scrapQty,
      },
      fifoLayers: [
        {
          id: `FL-${sku}-1`,
          date: '2026-09-10',
          qty: q1,
          unitCost: round(costPrice * 0.96, dec),
          ref: `BILL-${d.prefix}-1801`,
          warehouseId: 'wh-main',
        },
        ...(q2 > 0
          ? [
              {
                id: `FL-${sku}-2`,
                date: '2026-11-18',
                qty: q2,
                unitCost: round(costPrice * 1.03, dec),
                ref: `GRN-${d.prefix}-101`,
                warehouseId: 'wh-main',
              },
            ]
          : []),
      ],
    };
  });

  // Append 1 composite bundle / kit SKU per tenant
  const compA = products[0];
  const compB = products[2];
  const bundleCost = round(compA.price * 2 + compB.price * 1, dec);
  const bundleSale = round(bundleCost * 1.26, dec);
  const bundleSku = d.prefix + '-BDL-1';
  const bundleName =
    pack.countryCode === 'SA'
      ? 'باقة التجهيز الذكية (خادم + أمن سيبراني)'
      : pack.countryCode === 'KW'
        ? 'باقة الضيافة المتكاملة (زيت + قهوة)'
        : tenant.type === 'medical'
          ? 'حزمة الفحص الطبي المتكاملة (طقم)'
          : tenant.type === 'services'
            ? 'طقم تأسيس كهربائي متكامل'
            : 'باقة التوفير العائلية (زيت × 2 + شاي)';
  products.push({
    name: bundleName,
    sku: bundleSku,
    qty: 25,
    warehouse: d.warehouses[0],
    price: bundleCost,
    salePrice: bundleSale,
    minimum: 10,
    maxStock: 80,
    reservedQty: 3,
    category: 'باقات مجمّعة',
    etaCode: `${d.codePrefix}-${d.prefix}-BDL001`,
    taxType: 'T1' as const,
    barcode: `${d.barcodePrefix}9901`,
    baseUom: 'باقة',
    secondaryUom: 'كرتونة باقات',
    uomFactor: 4,
    trackingMode: 'none',
    warehouseQty: { 'wh-main': 25, 'wh-branch': 0, 'wh-van': 0, 'wh-scrap': 0 },
    isBundle: true,
    bundleComponents: [
      { sku: compA.sku, qty: 2 },
      { sku: compB.sku, qty: 1 },
    ],
    fifoLayers: [
      {
        id: `FL-${bundleSku}-1`,
        date: '2026-12-01',
        qty: 25,
        unitCost: bundleCost,
        ref: `KIT-${d.prefix}-01`,
        warehouseId: 'wh-main',
      },
    ],
  });

  const assets = d.assets.split('|').map((name, i) => ({
    name,
    date: '202' + (3 + (i % 3)) + '-01-01',
    cost: round(d.baseAssets[i] * k, dec),
    months: [96, 84, 120, 72][i],
    accumulated: round(d.baseAssets[i] * [0.26, 0.3, 0.08, 0.37][i] * k, dec),
  }));

  const parties: Party[] = [...d.clients.split('|'), ...d.vendors.split('|')].map((name, i) => {
    const taxId =
      pack.countryCode === 'SA'
        ? `310${String(234560 + i * 137).padStart(6, '0')}00003`
        : pack.countryCode === 'KW'
          ? `KW-CL-${260010 + i * 41}`
          : Math.round(318 * k + i * 11) + '-' + (206 + i * 9) + '-' + (734 - i * 23);
    const limitBase = pack.countryCode === 'KW' ? 12000 + i * 1800 : 190000 + i * 25000;
    return {
      id: d.prefix + i,
      name,
      vendor: i >= 7,
      taxId,
      phone: d.phonePrefix + String(32340012 + i * 14231).slice(0, 8),
      limit: round(limitBase * k, dec),
    };
  });

  const users = d.staff.split('|').map((name, i) => ({
    name,
    email: 'staff' + (i + 1) + '@' + d.prefix.toLowerCase() + '.example',
    role: roles[i],
    active: true,
  }));

  const book: Book = {
    accounts,
    assets,
    centers,
    products,
    parties,
    users,
    locks: [],
    depreciation: [],
    entries: [],
    vouchers: [],
    invoices: [],
    audit: [],
    expenses: [],
    custodies: [],
    employees: [],
    payrollRuns: [],
    purchaseOrders: [],
    returnNotes: [],
    reconciliations: [],
    currencies: buildCurrencies(pack.currencyCode),
    budgets: [],
    recurring: [],
    closedYears: [],
    permissions: {
      [roles[0]]: [true, true, true, true, true],
      [roles[1]]: [true, true, true, false, false],
      [roles[2]]: [false, false, false, true, false],
      [roles[3]]: [false, false, true, false, false],
    },
    cheques: [],
    etaSubmissions: [],
    transfers: [],
    posReceipts: [],
    etaTokenConnected: true,
    gccVatReady: false,
    eosbPostedMonths: [],
    warehouses,
    stockBatches: [],
    stockSerials: [],
    stockMovements: [],
    scrapRecords: [],
    posShifts: [],
    workOrders: [],
    subscriptions: [],
  };

  function post(date: string, ref: string, description: string, lines: JournalLine[]) {
    book.entries.unshift(entry(book.entries.length, date, ref, description, lines));
  }

  const cost = sum(assets.map((a) => a.cost), dec);
  const accum = sum(assets.map((a) => a.accumulated), dec);
  const receipts = sum(
    products
      .slice(0, 6)
      .map((p, i) =>
        round(p.price * (35 + i * 9) + products[i + 1].price * (20 + i * 4), dec),
      ),
    dec,
  );
  const stock = round(
    sum(
      products.map((p) => round(p.qty * p.price, dec)),
      dec,
    ) - receipts,
    dec,
  );
  const cashOpen = round(d.cashOpen * k, dec);
  const bankOpen = round(d.bankOpen * k, dec);
  const bank2Open = round(d.bank2Open * k, dec);
  const openTotal = round(cashOpen + bankOpen + bank2Open + stock + cost - accum, dec);

  post('2026-01-01', 'OPEN-' + d.prefix, 'أرصدة أول المدة', [
    line('cash', cashOpen),
    line('bank', bankOpen),
    ...(bank2Open > 0 ? [line('bank2', bank2Open)] : []),
    line('inventory', stock),
    line('assets', cost),
    line('accum', 0, accum),
    line('capital', 0, openTotal),
  ]);

  for (let i = 1; i <= 12; i++) {
    const center = centers[(i - 1) % 4];
    const date = '2026-' + String(i).padStart(2, '0') + '-02';
    const revenue = round(
      (d.baseRevenue + d.revStep * i + Math.cos(i * k) * d.revWave) * k,
      dec,
    );
    const expenses = round(revenue * (0.47 + (i % 3) * 0.042), dec);
    const vat = vatRate > 0 ? round(revenue * (vatRate / 100), dec) : 0;
    const salary = round(d.baseSalary * k, dec);
    const rent = round(d.baseRent * k, dec);
    const general = round(d.baseGeneral * k, dec);
    const revTotal = round(revenue + vat, dec);
    const expTotal = sum([expenses, salary, rent, general], dec);
    post(date, 'POS-' + d.prefix + '-' + i, 'مبيعات نقدية ومصروفات · ' + center, [
      line('bank', revTotal),
      line('sales', 0, revenue, center),
      ...(vat > 0 ? [line('vat', 0, vat)] : []),
      line('expense', expenses, 0, center),
      line('salary', salary, 0, center),
      line('rent', rent, 0, center),
      line('general', general, 0, center),
      line('bank', 0, expTotal),
    ]);
  }

  for (const kind of ['purchase', 'sale', 'quote'] as const) {
    const vendor = kind === 'purchase';
    for (let i = 0; i < (vendor ? 6 : kind === 'quote' ? 4 : 8); i++) {
      const party = parties[vendor ? 7 + i : i % 7];
      const product = products[i];
      const date = '2026-12-' + String(4 + i * 3).padStart(2, '0');
      const qtyScale = pack.countryCode === 'SA' ? 0.15 : 1;
      const q1 = Math.max(2, Math.round((35 + i * 9) * qtyScale));
      const q2 = Math.max(1, Math.round((20 + i * 4) * qtyScale));
      const items = [
        { name: product.name, price: round(product.price * (vendor ? 1 : 1.32), dec), qty: q1 },
        {
          name: products[i + 1].name,
          price: round(products[i + 1].price * (vendor ? 1 : 1.25), dec),
          qty: q2,
        },
      ];
      const number =
        { sale: 'INV', purchase: 'BILL', quote: 'QT' }[kind] + '-' + d.prefix + '-' + (1840 + i);
      const doc: Invoice = {
        kind,
        items,
        partyId: party.id,
        number,
        id: number,
        date,
        dueDate: i < 3 && kind !== 'quote' ? '2026-12-18' : '2027-01-22',
        ...amounts(items, vatRate, dec),
        paid: 0,
        center: centers[i % 4],
        warehouseId: 'wh-main',
        ...(kind === 'sale'
          ? {
              cogsTotal: round(
                product.price * q1 + products[i + 1].price * q2,
                dec,
              ),
            }
          : {}),
      };
      book.invoices.unshift(doc);
      if (kind === 'quote') continue;
      post(date, number, (vendor ? 'مشتريات · ' : 'مبيعات · ') + party.name, invoiceLines(doc));
      if (i === 1 || i === 3 || i === 4) {
        doc.paid = i === 3 ? round(doc.total / 2, dec) : doc.total;
        const account = i === 1 ? 'cash' : 'bank';
        const ref = (vendor ? 'PV-' : 'RV-') + d.prefix + (921 + i);
        book.vouchers.unshift({
          type: vendor ? 'صرف' : 'قبض',
          description: party.name,
          invoiceId: doc.id,
          number: ref,
          amount: doc.paid,
          date,
          account,
        });
        post(date, ref, party.name, paymentLines(doc, account, doc.paid));
      }
    }
  }

  const trAmount = round(d.cashTransfer * k, dec);
  post('2026-12-28', 'TR-' + d.prefix + '-93', 'تغذية الصندوق', [
    line('cash', trAmount),
    line('bank', 0, trAmount),
  ]);
  book.vouchers.unshift({
    type: 'تحويل',
    description: 'تغذية الصندوق',
    number: 'TR-' + d.prefix + '-93',
    date: '2026-12-28',
    amount: trAmount,
    account: 'bank',
  });

  // ---- Seed Employee Custodies (Petty Cash) ----
  const custodySeeds = [
    { name: d.staff.split('|')[0], title: 'مدير مالي وإداري', ...d.custodyBase[0] },
    { name: d.staff.split('|')[2], title: 'منسق عمليات وتوريد', ...d.custodyBase[1] },
    { name: d.staff.split('|')[3], title: 'مسؤول مشتريات نثرية', ...d.custodyBase[2] },
  ];
  const custodies: EmployeeCustody[] = custodySeeds.map((c, idx) => {
    const id = 'CUST-' + d.prefix + '-' + (idx + 1);
    const issued = round(c.issued * k, dec);
    const settled = round(c.settled * k, dec);
    post('2026-12-03', 'CS-' + d.prefix + '-' + (idx + 1), 'صرف عُهدة · ' + c.name, [
      line('custody', issued),
      line(idx === 0 ? 'bank' : 'cash', 0, issued),
    ]);
    return {
      id,
      employeeName: c.name,
      title: c.title,
      limit: round(c.limit * k, dec),
      issued,
      settled,
      lastDate: '2026-12-' + String(14 + idx * 4).padStart(2, '0'),
    };
  });
  book.custodies = custodies;

  // ---- Seed Operating Expenses ----
  const expDefs: {
    accountId: string;
    amount: number;
    vatIncluded: boolean;
    source: 'cash' | 'bank' | 'custody';
    custodyIdx?: number;
    notes: string;
    status: 'معتمد' | 'بانتظار الاعتماد';
    day: string;
  }[] = [
    { accountId: 'utilities', amount: d.expAmounts[0], vatIncluded: false, source: 'custody', custodyIdx: 0, notes: 'فواتير كهرباء وإنترنت المقر الرئيسي', status: 'معتمد', day: '06' },
    { accountId: 'maintenance', amount: d.expAmounts[1], vatIncluded: false, source: 'custody', custodyIdx: 1, notes: 'صيانة دورية لسيارات التوزيع والمعدات', status: 'معتمد', day: '09' },
    { accountId: 'general', amount: d.expAmounts[2], vatIncluded: false, source: 'custody', custodyIdx: 2, notes: 'قرطاسية ومستلزمات ضيافة نثرية', status: 'معتمد', day: '12' },
    { accountId: 'utilities', amount: d.expAmounts[3], vatIncluded: vatRate > 0, source: 'bank', notes: 'اشتراك الأنظمة السحابية والاتصالات', status: 'معتمد', day: '15' },
    { accountId: 'maintenance', amount: d.expAmounts[4], vatIncluded: vatRate > 0, source: 'cash', notes: 'قطع غيار طارئة للمستودع', status: 'بانتظار الاعتماد', day: '21' },
    { accountId: 'bankFees', amount: d.expAmounts[5], vatIncluded: false, source: 'bank', notes: 'رسوم تحويلات وخدمات بنكية شهرية', status: 'بانتظار الاعتماد', day: '24' },
  ];
  const expenses: OperatingExpense[] = expDefs.map((ex, i) => {
    const number = 'EXP-' + d.prefix + '-' + (301 + i);
    const amount = round(ex.amount * k, dec);
    const vat = ex.vatIncluded && vatRate > 0 ? round(amount * (vatRate / 100), dec) : 0;
    const total = round(amount + vat, dec);
    const date = '2026-12-' + ex.day;
    const center = centers[i % centers.length];
    if (ex.status === 'معتمد') {
      const creditAcc = ex.source === 'custody' ? 'custody' : ex.source;
      post(date, number, 'مصروف تشغيلي · ' + ex.notes, [
        line(ex.accountId, amount, 0, center),
        ...(vat > 0 ? [line('input', vat)] : []),
        line(creditAcc, 0, total),
      ]);
    }
    return {
      id: number,
      number,
      date,
      accountId: ex.accountId,
      center,
      amount,
      vatIncluded: ex.vatIncluded && vatRate > 0,
      vat,
      total,
      paymentSource: ex.source,
      custodyId: ex.custodyIdx !== undefined ? custodies[ex.custodyIdx].id : undefined,
      receiptRef: 'RCP-' + (440 + i),
      notes: ex.notes,
      status: ex.status,
    };
  });
  book.expenses = expenses.reverse();

  // ---- Seed Employees, Advances & November 2026 Payroll Run ----
  const empNames = [...d.staff.split('|'), d.extraEmp];
  const empTitles = ['المدير المالي', 'محاسب أول', 'مسؤول عمليات ومبيعات', 'أمين مخزن ومشتريات', 'مندوب تحصيل وخزينة'];
  const advSeed = pack.countryCode === 'KW' ? [0, 450, 300, 0, 0] : [0, 6000, 4000, 0, 0];
  const dedSeed = pack.countryCode === 'KW' ? [0, 150, 100, 0, 0] : [0, 1500, 1000, 0, 0];

  const employees: Employee[] = d.empBasics.map((em, i) => {
    const id = 'EMP-' + d.prefix + '-' + (i + 1);
    const basicSalary = round(em.basic * k, dec);
    const allowances = round(em.allow * k, dec);
    const stats = calcEmployeeStats(basicSalary, allowances, em.nat, em.years, pack, k);
    const activeAdvance = round(advSeed[i] * k, dec);
    const monthlyDeduction = round(dedSeed[i] * k, dec);
    if (activeAdvance > 0) {
      post('2026-11-12', 'ADV-' + d.prefix + '-' + (i + 1), 'صرف سُلفة · ' + empNames[i], [
        line('advances', activeAdvance),
        line('bank', 0, activeAdvance),
      ]);
    }
    return {
      id,
      code: d.prefix + '-E' + String(i + 1).padStart(2, '0'),
      name: empNames[i],
      title: empTitles[i],
      center: centers[i % centers.length],
      basicSalary,
      allowances,
      socialInsurance: stats.socialInsurance,
      incomeTax: stats.incomeTax,
      activeAdvance,
      monthlyDeduction,
      active: true,
      nationality: em.nat,
      serviceYears: em.years,
      eosbAccrual: stats.eosbAccrual,
    };
  });
  book.employees = employees;

  const novLines: PayrollLine[] = employees.map((e) => {
    const gross = round(e.basicSalary + e.allowances, dec);
    const netSalary = round(gross - e.socialInsurance - e.incomeTax, dec);
    return {
      employeeId: e.id,
      code: e.code,
      name: e.name,
      title: e.title,
      center: e.center,
      basicSalary: e.basicSalary,
      allowances: e.allowances,
      gross,
      socialInsurance: e.socialInsurance,
      incomeTax: e.incomeTax,
      advanceDeduction: 0,
      netSalary,
      nationality: e.nationality,
      eosbAccrual: e.eosbAccrual,
    };
  });
  const totalGross = sum(novLines.map((l) => l.gross), dec);
  const totalInsurance = sum(novLines.map((l) => l.socialInsurance), dec);
  const totalTax = sum(novLines.map((l) => l.incomeTax), dec);
  const totalNet = sum(novLines.map((l) => l.netSalary), dec);
  post('2026-11-28', 'PAY-' + d.prefix + '-2026-11', 'مسير رواتب نوفمبر 2026', [
    line('salary', totalGross, 0, centers[0]),
    ...(totalInsurance > 0 ? [line('insurancePayable', 0, totalInsurance)] : []),
    ...(totalTax > 0 ? [line('payrollTax', 0, totalTax)] : []),
    line('bank', 0, totalNet),
  ]);
  const novRun: PayrollRun = {
    id: 'PAY-' + d.prefix + '-2026-11',
    month: '2026-11',
    monthLabel: 'نوفمبر 2026',
    date: '2026-11-28',
    status: 'مرحل',
    lines: novLines,
    totalGross,
    totalInsurance,
    totalTax,
    totalAdvances: 0,
    totalNet,
    journalNumber: book.entries[0].number,
  };
  book.payrollRuns = [novRun];

  // ---- Seed Purchase Orders ----
  const poStatuses: PurchaseOrder['status'][] = ['مسودة', 'بانتظار الاعتماد', 'معتمد', 'تم التحويل'];
  book.purchaseOrders = poStatuses.map((poStatus, i) => {
    const party = parties[7 + (i % 6)];
    const p1 = products[i % products.length];
    const p2 = products[(i + 2) % products.length];
    const items = [
      { name: p1.name, qty: 18 + i * 5, price: p1.price },
      { name: p2.name, qty: 12 + i * 3, price: p2.price },
    ];
    const number = 'PO-' + d.prefix + '-' + (510 + i);
    return {
      id: number,
      number,
      partyId: party.id,
      date: '2026-12-' + String(10 + i * 4).padStart(2, '0'),
      expectedDate: '2027-01-' + String(5 + i * 3).padStart(2, '0'),
      center: centers[i % centers.length],
      items,
      ...amounts(items, vatRate, dec),
      status: poStatus,
      convertedBill: poStatus === 'تم التحويل' ? 'BILL-' + d.prefix + '-1840' : undefined,
      notes: 'توريد مطابق للمواصفات المتفق عليها',
    };
  });

  // ---- Seed Sales Credit Note & Purchase Debit Note ----
  const sampleSale = book.invoices.find((inv) => inv.kind === 'sale');
  const samplePurchase = book.invoices.find((inv) => inv.kind === 'purchase');
  const returnNotes: ReturnNote[] = [];
  if (sampleSale && sampleSale.items.length) {
    const retItem = { ...sampleSale.items[0], qty: Math.max(1, Math.min(3, sampleSale.items[0].qty)) };
    const vals = amounts([retItem], vatRate, dec);
    const cnNum = 'CN-' + d.prefix + '-701';
    post('2026-12-26', cnNum, 'إشعار دائن · ' + sampleSale.number, [
      line('salesReturns', vals.subtotal, 0, sampleSale.center),
      ...(vals.vat > 0 ? [line('vat', vals.vat)] : []),
      line('ar', 0, vals.total),
    ]);
    returnNotes.push({
      id: cnNum,
      kind: 'credit',
      number: cnNum,
      invoiceId: sampleSale.id,
      invoiceNumber: sampleSale.number,
      partyId: sampleSale.partyId,
      date: '2026-12-26',
      center: sampleSale.center,
      reason: 'مرتجع أصناف غير مطابقة للطلب',
      items: [retItem],
      ...vals,
      status: 'مرحل',
    });
  }
  if (samplePurchase && samplePurchase.items.length) {
    const retItem = {
      ...samplePurchase.items[0],
      qty: Math.max(1, Math.min(2, samplePurchase.items[0].qty)),
    };
    const vals = amounts([retItem], vatRate, dec);
    const dnNum = 'DN-' + d.prefix + '-801';
    post('2026-12-27', dnNum, 'إشعار مدين · ' + samplePurchase.number, [
      line('ap', vals.total),
      line('inventory', 0, vals.subtotal, samplePurchase.center),
      ...(vals.vat > 0 ? [line('input', 0, vals.vat)] : []),
    ]);
    returnNotes.push({
      id: dnNum,
      kind: 'debit',
      number: dnNum,
      invoiceId: samplePurchase.id,
      invoiceNumber: samplePurchase.number,
      partyId: samplePurchase.partyId,
      date: '2026-12-27',
      center: samplePurchase.center,
      reason: 'مرتجع توريد تالف للمورد',
      items: [retItem],
      ...vals,
      status: 'مرحل',
    });
  }
  book.returnNotes = returnNotes;

  // ---- Seed Initial Bank Reconciliation ----
  const histBankIds = book.entries
    .filter((e) => e.date < '2026-12-01' && e.lines.some((l) => l.accountId === 'bank'))
    .map((e) => e.id);
  book.reconciliations = [
    {
      id: 'REC-' + d.prefix + '-2026-11',
      bankAccountId: 'bank',
      statementDate: '2026-11-30',
      statementBalance: 0,
      bookBalance: 0,
      clearedIds: histBankIds,
      status: 'معتمدة',
      approvedAt: '2026-11-30 16:30',
    },
  ];

  // ---- Seed Budgets & Recurring Schedules ----
  const bScale = d.budgetScale;
  const rScale = d.recScale;
  book.budgets = [
    { id: 'BDG-' + d.prefix + '-1', accountId: 'sales', center: centers[0], period: 'سنوي', year: 2026, budgetAmount: round(2800000 * bScale, dec), notes: 'مستهدف مبيعات المركز الرئيسي' },
    { id: 'BDG-' + d.prefix + '-2', accountId: 'expense', center: 'الكل', period: 'سنوي', year: 2026, budgetAmount: round(4200000 * bScale, dec), notes: 'سقف تكلفة البضاعة المباعة' },
    { id: 'BDG-' + d.prefix + '-3', accountId: 'salary', center: 'الكل', period: 'سنوي', year: 2026, budgetAmount: round(1250000 * bScale, dec), notes: 'مخصص الأجور والرواتب السنوي' },
    { id: 'BDG-' + d.prefix + '-4', accountId: 'rent', center: 'الكل', period: 'سنوي', year: 2026, budgetAmount: round(360000 * bScale, dec), notes: 'إيجارات المقرات والمستودعات' },
    { id: 'BDG-' + d.prefix + '-5', accountId: 'general', center: 'الكل', period: 'سنوي', year: 2026, budgetAmount: round(210000 * bScale, dec), notes: 'مصروفات تشغيل وإدارية' },
    { id: 'BDG-' + d.prefix + '-6', accountId: 'utilities', center: 'الكل', period: 'سنوي', year: 2026, budgetAmount: round(45000 * bScale, dec), notes: 'مرافق وكهرباء واتصالات' },
  ];

  book.recurring = [
    {
      id: 'REC-SCH-' + d.prefix + '-1',
      name: 'إيجار المقر الرئيسي الشهري',
      kind: 'journal',
      frequency: 'شهري',
      nextDate: '2026-12-30',
      amount: round(28500 * rScale, dec),
      debitAccountId: 'rent',
      creditAccountId: 'bank',
      center: centers[0],
      active: true,
      lastRun: '2026-11-30',
      runCount: 11,
    },
    {
      id: 'REC-SCH-' + d.prefix + '-2',
      name: 'اشتراكات البرامج السحابية والاتصالات',
      kind: 'journal',
      frequency: 'شهري',
      nextDate: '2026-12-31',
      amount: round(6500 * rScale, dec),
      debitAccountId: 'utilities',
      creditAccountId: 'bank',
      center: centers[0],
      active: true,
      lastRun: '2026-11-30',
      runCount: 8,
    },
    {
      id: 'REC-SCH-' + d.prefix + '-3',
      name: 'عقد صيانة وتوريد شهري (فاتورة متكررة)',
      kind: 'invoice',
      frequency: 'شهري',
      nextDate: '2027-01-01',
      amount: round(32000 * rScale, dec),
      partyId: parties[0].id,
      center: centers[1],
      active: true,
      lastRun: '2026-12-01',
      runCount: 6,
    },
    {
      id: 'REC-SCH-' + d.prefix + '-4',
      name: 'صيانة وقائية ربع سنوية للمعدات',
      kind: 'journal',
      frequency: 'ربع سنوي',
      nextDate: '2027-01-15',
      amount: round(14000 * rScale, dec),
      debitAccountId: 'maintenance',
      creditAccountId: 'cash',
      center: centers[2],
      active: false,
      lastRun: '2026-10-15',
      runCount: 3,
    },
  ];

  // ---- Seed Cheques ----
  const altBankNames =
    pack.countryCode === 'SA'
      ? [pack.primaryBankNameAr, pack.secondaryBankNameAr, 'بنك الرياض', 'بنك الإنماء']
      : pack.countryCode === 'KW'
        ? [pack.primaryBankNameAr, pack.secondaryBankNameAr, 'بنك بوبيان', 'البنك التجاري الكويتي']
        : ['البنك الأهلي المصري', 'بنك مصر', 'بنك CIB', 'QNB الأهلي'];

  const cheques: Cheque[] = [
    {
      id: 'CH-' + d.prefix + '-8041',
      number: 'CH-' + d.prefix + '-8041',
      direction: 'incoming',
      bankName: altBankNames[0],
      partyId: parties[0].id,
      party: parties[0].name,
      due: '2027-01-03',
      amount: round(d.chequeBase[0] * k, dec),
      status: 'في الحافظة',
    },
    {
      id: 'CH-' + d.prefix + '-8042',
      number: 'CH-' + d.prefix + '-8042',
      direction: 'incoming',
      bankName: altBankNames[1],
      partyId: parties[1].id,
      party: parties[1].name,
      due: '2027-01-02',
      amount: round(d.chequeBase[1] * k, dec),
      status: 'تحت التحصيل',
      depositBankId: 'bank',
    },
    {
      id: 'CH-' + d.prefix + '-8043',
      number: 'CH-' + d.prefix + '-8043',
      direction: 'incoming',
      bankName: altBankNames[2],
      partyId: parties[2].id,
      party: parties[2].name,
      due: '2026-12-20',
      amount: round(d.chequeBase[2] * k, dec),
      status: 'مرتد',
    },
    {
      id: 'CH-' + d.prefix + '-8044',
      number: 'CH-' + d.prefix + '-8044',
      direction: 'incoming',
      bankName: altBankNames[3],
      partyId: parties[3].id,
      party: parties[3].name,
      due: '2027-01-12',
      amount: round(d.chequeBase[3] * k, dec),
      status: 'في الحافظة',
    },
    {
      id: 'CH-' + d.prefix + '-9011',
      number: 'CH-' + d.prefix + '-9011',
      direction: 'outgoing',
      bankName: altBankNames[0],
      partyId: parties[7].id,
      party: parties[7].name,
      due: '2027-01-04',
      amount: round(d.chequeBase[4] * k, dec),
      status: 'صادر',
    },
    {
      id: 'CH-' + d.prefix + '-9012',
      number: 'CH-' + d.prefix + '-9012',
      direction: 'outgoing',
      bankName: altBankNames[0],
      partyId: parties[8].id,
      party: parties[8].name,
      due: '2026-12-22',
      amount: round(d.chequeBase[5] * k, dec),
      status: 'مصروف من البنك',
    },
  ];
  parties[2].riskFlag = true;
  post('2026-12-18', 'CH-PORT-' + d.prefix, 'إثبات شيكات واردة بالحافظة', [
    line('notesRec', round((d.chequeBase[0] + d.chequeBase[3]) * k, dec)),
    line('ar', 0, round((d.chequeBase[0] + d.chequeBase[3]) * k, dec)),
  ]);
  post('2026-12-19', 'CH-COLL-' + d.prefix, 'إيداع شيك برسم التحصيل', [
    line('chequesColl', round(d.chequeBase[1] * k, dec)),
    line('ar', 0, round(d.chequeBase[1] * k, dec)),
  ]);
  post('2026-12-20', 'CH-OUT-' + d.prefix, 'إصدار شيكات لموردين (أوراق دفع)', [
    line('ap', round(d.chequeBase[4] * k, dec)),
    line('notesPay', 0, round(d.chequeBase[4] * k, dec)),
  ]);
  book.cheques = cheques;

  // ---- Seed E-Invoicing Submission Queue (ETA for EG, ZATCA Phase 2 for SA, NONE for KW) ----
  const salesInvs = book.invoices.filter((i) => i.kind === 'sale');
  if (pack.eInvoicingProvider === 'ETA') {
    const etaSubmissions: EtaSubmission[] = salesInvs.slice(0, 6).map((inv, idx) => {
      const p = parties.find((x) => x.id === inv.partyId);
      const statuses: EtaSubmission['status'][] = ['معتمدة', 'معتمدة', 'بانتظار الإرسال', 'مرفوضة', 'بانتظار الإرسال', 'ملغاة'];
      const st = statuses[idx % statuses.length];
      return {
        id: 'ETA-' + inv.number,
        docNumber: inv.number,
        docType: 'Invoice',
        partyName: p?.name ?? '—',
        partyTaxId: idx === 3 ? '' : (p?.taxId ?? '—'),
        date: inv.date,
        subtotal: inv.subtotal,
        vat: inv.vat,
        total: inv.total,
        uuid: st === 'بانتظار الإرسال' ? '' : etaUuid(tenant.id, inv.number),
        status: st,
        errorReason:
          st === 'مرفوضة'
            ? `مخالفة schema المصلحة: رقم التسجيل الضريبي للعميل مطلوب للفواتير بقيمة ${formatMoney(50000, pack)} أو أكثر.`
            : undefined,
        submittedAt: st === 'بانتظار الإرسال' ? undefined : inv.date + ' 14:22',
      };
    });
    const b2cSub = round(d.b2cSub * k, dec);
    const b2cVat = round(b2cSub * (vatRate / 100), dec);
    const b2cTotal = round(b2cSub + b2cVat, dec);
    etaSubmissions.push({
      id: 'ETA-POS-' + d.prefix + '-1',
      docNumber: 'POSR-' + d.prefix + '-101',
      docType: 'Receipt',
      partyName: 'عميل نقدي (B2C)',
      partyTaxId: '—',
      date: '2026-12-28',
      subtotal: b2cSub,
      vat: b2cVat,
      total: b2cTotal,
      uuid: etaUuid(tenant.id, 'POSR-' + d.prefix + '-101'),
      status: 'معتمدة',
      submittedAt: '2026-12-28 19:05',
    });
    book.etaSubmissions = etaSubmissions;
  } else if (pack.eInvoicingProvider === 'ZATCA') {
    const zQueue: EtaSubmission[] = salesInvs.slice(0, 6).map((inv, idx) => {
      const p = parties.find((x) => x.id === inv.partyId);
      const statuses: EtaSubmission['status'][] = ['معتمدة', 'معتمدة', 'بانتظار الإرسال', 'مرفوضة', 'بانتظار الإرسال', 'معتمدة'];
      const st = statuses[idx % statuses.length];
      const clearanceMode: 'B2B_CLEARANCE' | 'B2C_REPORTING' = idx === 4 ? 'B2C_REPORTING' : 'B2B_CLEARANCE';
      const tlv = encodeZatcaTlv({
        sellerName: tenant.name,
        vatNumber: tenant.taxId,
        timestamp: `${inv.date}T14:22:00Z`,
        totalWithVat: inv.total.toFixed(dec),
        vatTotal: inv.vat.toFixed(dec),
      });
      return {
        id: 'ZATCA-' + inv.number,
        docNumber: inv.number,
        docType: 'Invoice',
        partyName: p?.name ?? '—',
        partyTaxId: idx === 3 ? '3109988' : (p?.taxId ?? '—'),
        date: inv.date,
        subtotal: inv.subtotal,
        vat: inv.vat,
        total: inv.total,
        uuid: st === 'بانتظار الإرسال' ? '' : zatcaUuid(tenant.id, inv.number),
        status: st,
        clearanceMode,
        zatcaTlv: tlv,
        errorReason:
          st === 'مرفوضة'
            ? 'رفض ZATCA (BR-KSA-37): الرقم الضريبي للمشتري يجب أن يتكون من 15 رقماً ويبدأ وينتهي بـ 3.'
            : undefined,
        submittedAt: st === 'بانتظار الإرسال' ? undefined : inv.date + ' 14:22',
      };
    });
    const b2cSub = round(d.b2cSub, dec);
    const b2cVat = round(b2cSub * (vatRate / 100), dec);
    const b2cTotal = round(b2cSub + b2cVat, dec);
    zQueue.push({
      id: 'ZATCA-POS-' + d.prefix + '-1',
      docNumber: 'POSR-' + d.prefix + '-101',
      docType: 'Receipt',
      partyName: 'عميل أفراد (B2C Simplified)',
      partyTaxId: '—',
      date: '2026-12-28',
      subtotal: b2cSub,
      vat: b2cVat,
      total: b2cTotal,
      uuid: zatcaUuid(tenant.id, 'POSR-' + d.prefix + '-101'),
      status: 'معتمدة',
      clearanceMode: 'B2C_REPORTING',
      zatcaTlv: encodeZatcaTlv({
        sellerName: tenant.name,
        vatNumber: tenant.taxId,
        timestamp: '2026-12-28T19:05:00Z',
        totalWithVat: b2cTotal.toFixed(dec),
        vatTotal: b2cVat.toFixed(dec),
      }),
      submittedAt: '2026-12-28 19:05',
    });
    book.etaSubmissions = zQueue;
  } else {
    book.etaSubmissions = [];
  }

  // ---- Seed Warehouse Transfers & POS Receipts ----
  book.transfers = [
    {
      id: 'TRF-' + d.prefix + '-1',
      number: 'TRF-' + d.prefix + '-1',
      date: '2026-12-24',
      sku: products[0].sku,
      productName: products[0].name,
      fromWarehouse: d.warehouses[0],
      toWarehouse: d.warehouses[1],
      fromWarehouseId: 'wh-main',
      toWarehouseId: 'wh-branch',
      qty: 12,
      unitCost: products[0].price,
      status: 'received',
      receivedAt: '2026-12-25 11:20',
      notes: 'تعزيز رصيد فرع ' + d.warehouses[1],
    },
    {
      id: 'TRF-' + d.prefix + '-2',
      number: 'TRF-' + d.prefix + '-2',
      date: '2026-12-28',
      sku: products[2].sku,
      productName: products[2].name,
      fromWarehouse: d.warehouses[1],
      toWarehouse: d.warehouses[0],
      fromWarehouseId: 'wh-branch',
      toWarehouseId: 'wh-main',
      qty: 8,
      unitCost: products[2].price,
      status: 'in_transit',
      notes: 'قيد النقل لتغطية طلب عميل عاجل',
    },
  ] as WarehouseTransfer[];

  // ---- Seed Batch/Expiry Lots (FEFO, incl. 1 expired & 2 near-expiry) ----
  const batches: StockBatch[] = [
    {
      id: `BCH-${d.prefix}-01`,
      sku: products[1].sku,
      productName: products[1].name,
      batchNo: `B26-${d.prefix}-147`,
      expiryDate: '2026-12-10', // expired
      warehouseId: 'wh-main',
      qty: Math.max(4, Math.min(12, products[1].qty)),
      unitCost: products[1].price,
    },
    {
      id: `BCH-${d.prefix}-02`,
      sku: products[4].sku,
      productName: products[4].name,
      batchNo: `B26-${d.prefix}-168`,
      expiryDate: '2027-01-18', // within 30 days
      warehouseId: 'wh-main',
      qty: Math.max(8, Math.round(products[4].qty * 0.45)),
      unitCost: products[4].price,
    },
    {
      id: `BCH-${d.prefix}-03`,
      sku: products[0].sku,
      productName: products[0].name,
      batchNo: `B26-${d.prefix}-140`,
      expiryDate: '2027-02-15', // within 60 days
      warehouseId: 'wh-branch',
      qty: Math.max(10, Math.round(products[0].qty * 0.2)),
      unitCost: products[0].price,
    },
    {
      id: `BCH-${d.prefix}-04`,
      sku: products[0].sku,
      productName: products[0].name,
      batchNo: `B26-${d.prefix}-199`,
      expiryDate: '2027-10-30',
      warehouseId: 'wh-main',
      qty: Math.max(20, Math.round(products[0].qty * 0.55)),
      unitCost: round(products[0].price * 1.02, dec),
    },
    {
      id: `BCH-${d.prefix}-05`,
      sku: products[3].sku,
      productName: products[3].name,
      batchNo: `B26-${d.prefix}-161`,
      expiryDate: '2027-08-22',
      warehouseId: 'wh-main',
      qty: Math.max(15, Math.round(products[3].qty * 0.6)),
      unitCost: products[3].price,
    },
    {
      id: `BCH-${d.prefix}-06`,
      sku: products[6].sku,
      productName: products[6].name,
      batchNo: `B26-${d.prefix}-182`,
      expiryDate: '2027-01-24', // within 30 days
      warehouseId: 'wh-van',
      qty: Math.max(6, Math.round(products[6].qty * 0.12)),
      unitCost: products[6].price,
    },
  ];
  book.stockBatches = batches;

  // ---- Seed Serial Numbers (8 per tenant: 5 in_stock, 2 sold, 1 returned) ----
  const serProdA = products[5];
  const serProdB = products[8];
  const serials: StockSerial[] = [
    { id: `SER-${d.prefix}-01`, serial: `${d.prefix}-SN-260001`, sku: serProdA.sku, productName: serProdA.name, warehouseId: 'wh-main', status: 'in_stock', warrantyExpiry: '2028-06-30', date: '2026-10-12' },
    { id: `SER-${d.prefix}-02`, serial: `${d.prefix}-SN-260002`, sku: serProdA.sku, productName: serProdA.name, warehouseId: 'wh-main', status: 'in_stock', warrantyExpiry: '2028-06-30', date: '2026-10-12' },
    { id: `SER-${d.prefix}-03`, serial: `${d.prefix}-SN-260003`, sku: serProdA.sku, productName: serProdA.name, warehouseId: 'wh-branch', status: 'in_stock', warrantyExpiry: '2028-08-15', date: '2026-11-04' },
    { id: `SER-${d.prefix}-04`, serial: `${d.prefix}-SN-260004`, sku: serProdA.sku, productName: serProdA.name, warehouseId: 'wh-main', status: 'sold', invoiceNumber: salesInvs[0]?.number, customerName: parties[0].name, warrantyExpiry: '2028-12-04', date: '2026-12-04' },
    { id: `SER-${d.prefix}-05`, serial: `${d.prefix}-SN-260005`, sku: serProdA.sku, productName: serProdA.name, warehouseId: 'wh-main', status: 'returned', invoiceNumber: salesInvs[1]?.number, customerName: parties[1].name, warrantyExpiry: '2028-12-10', date: '2026-12-26' },
    { id: `SER-${d.prefix}-06`, serial: `${d.prefix}-SN-260006`, sku: serProdB.sku, productName: serProdB.name, warehouseId: 'wh-main', status: 'in_stock', warrantyExpiry: '2028-09-01', date: '2026-11-18' },
    { id: `SER-${d.prefix}-07`, serial: `${d.prefix}-SN-260007`, sku: serProdB.sku, productName: serProdB.name, warehouseId: 'wh-branch', status: 'in_stock', warrantyExpiry: '2028-09-01', date: '2026-11-18' },
    { id: `SER-${d.prefix}-08`, serial: `${d.prefix}-SN-260008`, sku: serProdB.sku, productName: serProdB.name, warehouseId: 'wh-main', status: 'sold', invoiceNumber: salesInvs[2]?.number, customerName: parties[2].name, warrantyExpiry: '2028-12-15', date: '2026-12-15' },
  ];
  book.stockSerials = serials;

  // ---- Seed 1 Scrap Record (matching wh-scrap qty = 4 on products[0]) ----
  const scrapTotal = round(products[0].price * 4, dec);
  const scrapNum = 'SCRP-' + d.prefix + '-001';
  post('2026-12-23', scrapNum, 'نقل تالف لمخزن الهوالك · ' + products[0].name, [
    line('scrapLoss', scrapTotal, 0, centers[0]),
    line('inventory', 0, scrapTotal),
  ]);
  const scrapRec: ScrapRecord = {
    id: scrapNum,
    number: scrapNum,
    date: '2026-12-23',
    sku: products[0].sku,
    productName: products[0].name,
    warehouseId: 'wh-main',
    warehouseName: whNames.main,
    qty: 4,
    unitCost: products[0].price,
    totalCost: scrapTotal,
    reason: 'تلف عبوات أثناء التخزين والمناولة',
    action: 'move_to_scrap',
    batchNo: products[0].batchNo,
    journalNumber: book.entries[0].number,
  };
  book.scrapRecords = [scrapRec];

  // ---- Seed Chronological Stock Movements (Item Movement Card history) ----
  const movements: StockMovement[] = [];
  for (let i = 0; i < 6; i++) {
    const p = products[i];
    const openQty = Math.round(p.qty * 0.7);
    const inQty = Math.round(p.qty * 0.45);
    const outQty = Math.max(2, openQty + inQty - p.qty);
    movements.push(
      {
        id: `MV-${d.prefix}-${i}-1`,
        date: '2026-09-10',
        ref: `OPEN-${d.prefix}`,
        sku: p.sku,
        productName: p.name,
        warehouseId: 'wh-main',
        warehouseName: whNames.main,
        type: 'OPENING',
        qtyIn: openQty,
        qtyOut: 0,
        balanceAfter: openQty,
        unitCost: round(p.price * 0.96, dec),
        totalValue: round(openQty * p.price * 0.96, dec),
        notes: 'رصيد افتتاحي',
        uom: p.baseUom,
      },
      {
        id: `MV-${d.prefix}-${i}-2`,
        date: '2026-11-18',
        ref: `GRN-${d.prefix}-10${i + 1}`,
        sku: p.sku,
        productName: p.name,
        warehouseId: 'wh-main',
        warehouseName: whNames.main,
        type: 'GRN',
        qtyIn: inQty,
        qtyOut: 0,
        balanceAfter: openQty + inQty,
        unitCost: round(p.price * 1.02, dec),
        totalValue: round(inQty * p.price * 1.02, dec),
        notes: 'استلام مخزني جديد',
        batchNo: p.batchNo,
        uom: p.baseUom,
      },
      {
        id: `MV-${d.prefix}-${i}-3`,
        date: '2026-12-' + String(8 + i * 3).padStart(2, '0'),
        ref: salesInvs[i]?.number ?? `INV-${d.prefix}-184${i}`,
        sku: p.sku,
        productName: p.name,
        warehouseId: 'wh-main',
        warehouseName: whNames.main,
        type: 'SALE',
        qtyIn: 0,
        qtyOut: outQty,
        balanceAfter: p.qty,
        unitCost: p.price,
        totalValue: round(outQty * p.price, dec),
        notes: 'صرف مقابل فاتورة مبيعات',
        uom: p.baseUom,
      },
    );
  }
  movements.push(
    {
      id: `MV-${d.prefix}-TRF-OUT`,
      date: '2026-12-24',
      ref: 'TRF-' + d.prefix + '-1',
      sku: products[0].sku,
      productName: products[0].name,
      warehouseId: 'wh-main',
      warehouseName: whNames.main,
      type: 'TRANSFER_OUT',
      qtyIn: 0,
      qtyOut: 12,
      balanceAfter: products[0].qty - 12,
      unitCost: products[0].price,
      totalValue: round(12 * products[0].price, dec),
      notes: 'تحويل إلى ' + whNames.branch,
      uom: products[0].baseUom,
    },
    {
      id: `MV-${d.prefix}-TRF-IN`,
      date: '2026-12-25',
      ref: 'TRF-' + d.prefix + '-1',
      sku: products[0].sku,
      productName: products[0].name,
      warehouseId: 'wh-branch',
      warehouseName: whNames.branch,
      type: 'TRANSFER_IN',
      qtyIn: 12,
      qtyOut: 0,
      balanceAfter: products[0].qty,
      unitCost: products[0].price,
      totalValue: round(12 * products[0].price, dec),
      notes: 'استلام تحويل من ' + whNames.main,
      uom: products[0].baseUom,
    },
    {
      id: `MV-${d.prefix}-SCRP`,
      date: '2026-12-23',
      ref: scrapNum,
      sku: products[0].sku,
      productName: products[0].name,
      warehouseId: 'wh-scrap',
      warehouseName: whNames.scrap,
      type: 'SCRAP',
      qtyIn: 0,
      qtyOut: 4,
      balanceAfter: products[0].qty,
      unitCost: products[0].price,
      totalValue: scrapTotal,
      notes: scrapRec.reason,
      uom: products[0].baseUom,
    },
  );
  book.stockMovements = movements.sort((a, b) => b.date.localeCompare(a.date));

  const posSub = round(products[0].price * 2, dec);
  const posVat = vatRate > 0 ? round(posSub * (vatRate / 100), dec) : 0;
  const posTotal = round(posSub + posVat, dec);
  book.posReceipts = [
    {
      id: 'POSR-' + d.prefix + '-101',
      number: 'POSR-' + d.prefix + '-101',
      date: '2026-12-28 19:05',
      items: [{ name: products[0].name, qty: 2, price: products[0].price }],
      subtotal: posSub,
      discount: 0,
      vat: posVat,
      total: posTotal,
      paymentMethod: 'كاش',
      cashier: users[0].name,
      etaUuid:
        pack.eInvoicingProvider === 'ZATCA'
          ? zatcaUuid(tenant.id, 'POSR-' + d.prefix + '-101')
          : pack.eInvoicingProvider === 'ETA'
            ? etaUuid(tenant.id, 'POSR-' + d.prefix + '-101')
            : `KW-RCP-${d.prefix}-101`,
    },
  ] as PosReceipt[];

  // ==================== Industry Pack Seeds: F&B Recipes, Service Desk & Shifts ====================
  const industry = tenant.industryPack ?? (tenant.type === 'services' ? 'institution_services' : 'enterprise_trading');
  if (industry === 'cafe_restaurant') {
    const rawItems: Product[] = [
      {
        sku: 'MZ-RAW-BEAN',
        name: 'حبوب بن أرابيكا (جرام)',
        category: 'مواد خام',
        warehouse: whNames.main,
        warehouseQty: { 'wh-main': 18000, 'wh-branch': 5000, 'wh-van': 0, 'wh-scrap': 0 },
        qty: 23000,
        minimum: 3000,
        maxStock: 40000,
        price: 0.9,
        salePrice: 1.5,
        baseUom: 'جرام',
        itemType: 'stock',
        barcode: '6225000101',
      },
      {
        sku: 'MZ-RAW-MILK',
        name: 'حليب طازج كامل الدسم (مل)',
        category: 'مواد خام',
        warehouse: whNames.main,
        warehouseQty: { 'wh-main': 42000, 'wh-branch': 18000, 'wh-van': 0, 'wh-scrap': 0 },
        qty: 60000,
        minimum: 8000,
        maxStock: 100000,
        price: 0.045,
        salePrice: 0.08,
        baseUom: 'مل',
        itemType: 'stock',
        barcode: '6225000102',
      },
      {
        sku: 'MZ-RAW-CUP',
        name: 'كوب بارد 16oz بغطاء',
        category: 'تغليف ومستلزمات',
        warehouse: whNames.main,
        warehouseQty: { 'wh-main': 1200, 'wh-branch': 400, 'wh-van': 0, 'wh-scrap': 0 },
        qty: 1600,
        minimum: 250,
        maxStock: 3000,
        price: 3.5,
        salePrice: 5,
        baseUom: 'كوب',
        itemType: 'stock',
        barcode: '6225000103',
      },
    ];
    const menuRecipes: Product[] = [
      {
        sku: 'MZ-MNU-LATTE',
        name: 'آيس لاتيه كلاسيك',
        category: 'مشروبات باردة',
        warehouse: whNames.main,
        warehouseQty: { 'wh-main': 99, 'wh-branch': 0, 'wh-van': 0, 'wh-scrap': 0 },
        qty: 99,
        minimum: 10,
        price: 28.7,
        salePrice: 95,
        baseUom: 'كوب',
        itemType: 'recipe',
        barcode: '6225000201',
        recipeIngredients: [
          { sku: 'MZ-RAW-BEAN', qty: 18, unitLabel: 'جرام بن' },
          { sku: 'MZ-RAW-MILK', qty: 200, unitLabel: 'مل حليب' },
          { sku: 'MZ-RAW-CUP', qty: 1, unitLabel: 'كوب' },
        ],
      },
      {
        sku: 'MZ-MNU-ESP',
        name: 'دبل إسبريسو',
        category: 'قهوة ساخنة',
        warehouse: whNames.main,
        warehouseQty: { 'wh-main': 99, 'wh-branch': 0, 'wh-van': 0, 'wh-scrap': 0 },
        qty: 99,
        minimum: 10,
        price: 19.7,
        salePrice: 65,
        baseUom: 'كوب',
        itemType: 'recipe',
        barcode: '6225000202',
        recipeIngredients: [
          { sku: 'MZ-RAW-BEAN', qty: 18, unitLabel: 'جرام بن' },
          { sku: 'MZ-RAW-CUP', qty: 1, unitLabel: 'كوب' },
        ],
      },
      {
        sku: 'MZ-MNU-SPAN',
        name: 'سبانش لاتيه مميز',
        category: 'مشروبات باردة',
        warehouse: whNames.main,
        warehouseQty: { 'wh-main': 99, 'wh-branch': 0, 'wh-van': 0, 'wh-scrap': 0 },
        qty: 99,
        minimum: 10,
        price: 34.5,
        salePrice: 120,
        baseUom: 'كوب',
        itemType: 'recipe',
        barcode: '6225000203',
        recipeIngredients: [
          { sku: 'MZ-RAW-BEAN', qty: 18, unitLabel: 'جرام بن' },
          { sku: 'MZ-RAW-MILK', qty: 220, unitLabel: 'مل حليب' },
          { sku: 'MZ-RAW-CUP', qty: 1, unitLabel: 'كوب' },
        ],
      },
    ];
    book.products = [...menuRecipes, ...rawItems, ...book.products.map((p) => ({ ...p, itemType: p.itemType ?? 'stock' }))];
  } else if (industry === 'service_center') {
    const scItems: Product[] = [
      {
        sku: 'EL-SRV-DIAG',
        name: 'فحص وتشخيص أعطال شامل',
        category: 'خدمات وصيانة',
        warehouse: whNames.main,
        qty: 999,
        minimum: 0,
        price: 0,
        salePrice: 350,
        baseUom: 'خدمة',
        itemType: 'service',
        barcode: '6226000101',
      },
      {
        sku: 'EL-SRV-TUNE',
        name: 'صيانة دورية ومصنعية فني',
        category: 'خدمات وصيانة',
        warehouse: whNames.main,
        qty: 999,
        minimum: 0,
        price: 0,
        salePrice: 650,
        baseUom: 'خدمة',
        itemType: 'service',
        barcode: '6226000102',
      },
      {
        sku: 'EL-SUB-10V',
        name: 'باقة صيانة 10 زيارات سنوية',
        category: 'باقات واشتراكات',
        warehouse: whNames.main,
        qty: 999,
        minimum: 0,
        price: 0,
        salePrice: 4500,
        baseUom: 'باقة',
        itemType: 'subscription',
        barcode: '6226000201',
        subscriptionMeta: { visits: 10, durationDays: 365, deferRevenue: true },
      },
      {
        sku: 'EL-PRT-FILT',
        name: 'فلتر زيت أصلي',
        category: 'قطع غيار',
        warehouse: whNames.main,
        warehouseQty: { 'wh-main': 45, 'wh-branch': 15, 'wh-van': 0, 'wh-scrap': 0 },
        qty: 60,
        minimum: 10,
        maxStock: 100,
        price: 210,
        salePrice: 320,
        baseUom: 'قطعة',
        itemType: 'stock',
        barcode: '6226000301',
      },
    ];
    book.products = [...scItems, ...book.products.map((p) => ({ ...p, itemType: p.itemType ?? 'stock' }))];
  } else {
    book.products = book.products.map((p) => ({ ...p, itemType: p.itemType ?? 'stock' }));
  }

  book.posShifts = (
    industry === 'cafe_restaurant'
      ? [
          {
            id: 'SHF-MZ-102',
            number: 'SHF-MZ-102',
            cashier: users[0].name,
            warehouseId: 'wh-main',
            warehouseName: whNames.main,
            openedAt: '2026-12-29 09:00',
            openingFloat: 1500,
            cashSales: 2450,
            cardSales: 1620,
            walletSales: 480,
            deliverySales: 960,
            receiptCount: 18,
            expectedCash: 3950,
            status: 'open',
          },
          {
            id: 'SHF-MZ-101',
            number: 'SHF-MZ-101',
            cashier: users[1]?.name ?? users[0].name,
            warehouseId: 'wh-main',
            warehouseName: whNames.main,
            openedAt: '2026-12-28 09:00',
            closedAt: '2026-12-28 22:30',
            openingFloat: 1500,
            cashSales: 3820,
            cardSales: 2140,
            walletSales: 650,
            deliverySales: 1120,
            receiptCount: 27,
            expectedCash: 5320,
            actualCash: 5300,
            variance: -20,
            status: 'closed',
            notes: 'عجز طفيف 20 ج.م تمت تسويته على حساب 5210',
          },
        ]
      : tenant.modules.shifts
        ? [
            {
              id: `SHF-${d.prefix}-101`,
              number: `SHF-${d.prefix}-101`,
              cashier: users[0].name,
              warehouseId: 'wh-main',
              warehouseName: whNames.main,
              openedAt: '2026-12-29 09:00',
              openingFloat: round(1000 * k, dec),
              cashSales: round(posTotal, dec),
              cardSales: 0,
              walletSales: 0,
              deliverySales: 0,
              receiptCount: 1,
              expectedCash: round(1000 * k + posTotal, dec),
              status: 'open',
            },
          ]
        : []
  ) as PosShift[];

  const partyList = book.parties.filter((p) => !p.vendor);
  book.workOrders = (
    industry === 'service_center' || tenant.modules.serviceDesk
      ? [
          {
            id: `WO-${d.prefix}-401`,
            number: `WO-${d.prefix}-401`,
            date: '2026-12-29',
            partyId: partyList[0]?.id ?? 'C1',
            customerName: partyList[0]?.name ?? 'عميل نقدي',
            assetRef: industry === 'service_center' ? 'مركبة تويوتا كورولا · أ ب ج 4821' : 'عقد تشغيل #P-204',
            technician: users[1]?.name ?? users[0].name,
            center: centers[0],
            items:
              industry === 'service_center'
                ? [
                    { sku: 'EL-SRV-DIAG', name: 'فحص وتشخيص أعطال شامل', qty: 1, price: 350, itemType: 'service' },
                    { sku: 'EL-PRT-FILT', name: 'فلتر زيت أصلي', qty: 1, price: 320, itemType: 'stock' },
                  ]
                : [{ name: 'زيارة دعم فني وإشراف', qty: 1, price: round(1200 * k, dec), itemType: 'service' }],
            ...amounts(
              industry === 'service_center'
                ? [
                    { name: 'فحص وتشخيص أعطال شامل', qty: 1, price: 350 },
                    { name: 'فلتر زيت أصلي', qty: 1, price: 320 },
                  ]
                : [{ name: 'زيارة دعم فني وإشراف', qty: 1, price: round(1200 * k, dec) }],
              vatRate,
              dec,
            ),
            status: 'قيد الانتظار',
            notes: 'فحص شامل وتبديل فلتر حسب جدول الصيانة الدورية',
          },
          {
            id: `WO-${d.prefix}-402`,
            number: `WO-${d.prefix}-402`,
            date: '2026-12-28',
            partyId: partyList[1]?.id ?? partyList[0]?.id ?? 'C2',
            customerName: partyList[1]?.name ?? 'عميل المركز',
            assetRef: industry === 'service_center' ? 'جهاز تكييف مركزي LG-12T' : 'مشروع الصيانة الدورية',
            technician: users[2]?.name ?? users[0].name,
            center: centers[1] ?? centers[0],
            items: [{ name: 'صيانة دورية ومصنعية فني', qty: 1, price: round(650 * k, dec), itemType: 'service' }],
            ...amounts([{ name: 'صيانة دورية ومصنعية فني', qty: 1, price: round(650 * k, dec) }], vatRate, dec),
            status: 'جاري التنفيذ',
            notes: 'جارٍ اختبار الضغط والتبريد',
          },
          {
            id: `WO-${d.prefix}-403`,
            number: `WO-${d.prefix}-403`,
            date: '2026-12-27',
            partyId: partyList[2]?.id ?? partyList[0]?.id ?? 'C3',
            customerName: partyList[2]?.name ?? 'شركة النيل',
            assetRef: industry === 'service_center' ? 'مركبة كيا سبورتاج · د هـ و 1094' : 'تحديث أنظمة موقع العميل',
            technician: users[1]?.name ?? users[0].name,
            center: centers[0],
            items: [{ name: 'معايرة وضبط وتشغيل كامل', qty: 1, price: round(950 * k, dec), itemType: 'service' }],
            ...amounts([{ name: 'معايرة وضبط وتشغيل كامل', qty: 1, price: round(950 * k, dec) }], vatRate, dec),
            status: 'جاهز للتسليم',
            notes: 'جاهز للمراجعة والفوترة والتسليم للعميل',
          },
          {
            id: `WO-${d.prefix}-400`,
            number: `WO-${d.prefix}-400`,
            date: '2026-12-24',
            partyId: partyList[0]?.id ?? 'C1',
            customerName: partyList[0]?.name ?? 'عميل المركز',
            assetRef: industry === 'service_center' ? 'جهاز لابتوب Dell XPS-15' : 'عقد استشارات Q4',
            technician: users[0].name,
            center: centers[0],
            items: [{ name: 'صيانة ومعايرة وإصلاح', qty: 1, price: round(800 * k, dec), itemType: 'service' }],
            ...amounts([{ name: 'صيانة ومعايرة وإصلاح', qty: 1, price: round(800 * k, dec) }], vatRate, dec),
            status: 'تم الفوترة',
            invoiceNumber: book.invoices.find((i) => i.kind === 'sale')?.number,
          },
        ]
      : []
  ) as WorkOrder[];

  book.subscriptions = (
    industry === 'service_center' || tenant.modules.serviceDesk
      ? [
          {
            id: `SUB-${d.prefix}-301`,
            number: `SUB-${d.prefix}-301`,
            partyId: partyList[0]?.id ?? 'C1',
            customerName: partyList[0]?.name ?? 'عميل مميز',
            packageName: industry === 'service_center' ? 'باقة صيانة 10 زيارات سنوية' : 'عقد دعم واستشارات شهري',
            price: round(4500 * k, dec),
            startDate: '2026-06-01',
            endDate: '2027-05-31',
            totalVisits: 10,
            usedVisits: 4,
            deferred: true,
            status: 'ساري',
            visitsLog: [{ date: '2026-12-10 11:30', note: 'زيارة صيانة دورية وفحص شامل' }],
          },
          {
            id: `SUB-${d.prefix}-302`,
            number: `SUB-${d.prefix}-302`,
            partyId: partyList[1]?.id ?? partyList[0]?.id ?? 'C2',
            customerName: partyList[1]?.name ?? 'مؤسسة العميل',
            packageName: industry === 'service_center' ? 'باقة العناية الفائقة (6 زيارات)' : 'باقة تقارير ومراجعة ربع سنوية',
            price: round(3200 * k, dec),
            startDate: '2026-03-01',
            endDate: '2027-01-20',
            totalVisits: 6,
            usedVisits: 5,
            deferred: false,
            status: 'قرب الانتهاء',
            visitsLog: [{ date: '2026-12-20 14:15', note: 'الزيارة الخامسة — متبقٍ زيارة واحدة' }],
          },
          {
            id: `SUB-${d.prefix}-303`,
            number: `SUB-${d.prefix}-303`,
            partyId: partyList[2]?.id ?? partyList[0]?.id ?? 'C3',
            customerName: partyList[2]?.name ?? 'عميل سابق',
            packageName: 'باقة فحص موسمي (4 زيارات)',
            price: round(1800 * k, dec),
            startDate: '2025-12-01',
            endDate: '2026-11-30',
            totalVisits: 4,
            usedVisits: 4,
            deferred: false,
            status: 'منتهي',
            visitsLog: [{ date: '2026-11-15 16:00', note: 'اكتمال جميع زيارات الباقة' }],
          },
        ]
      : []
  ) as CustomerSubscription[];

  book.entries.sort((a, b) => b.date.localeCompare(a.date));
  book.audit = book.entries.slice(0, 10).map((e, i) => ({
    id: e.id,
    tenantId: tenant.id,
    action: 'ترحيل · ' + e.description,
    reference: e.reference,
    user: users[i % 2].name,
    timestamp: e.date + ' 10:' + String(48 - i),
    device: 'تطبيق الويب',
  }));
  return book;
}
