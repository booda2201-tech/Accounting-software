export type IndustryPackId =
  | 'enterprise_trading'
  | 'institution_services'
  | 'cafe_restaurant'
  | 'service_center'
  | 'retail_ecommerce';

export type CatalogItemType = 'stock' | 'service' | 'recipe' | 'subscription';

export type IndustryModuleKey =
  | 'accounting'
  | 'sales'
  | 'purchases'
  | 'treasury'
  | 'inventory'
  | 'fixedAssets'
  | 'eInvoicing'
  | 'costCenters'
  | 'payroll'
  | 'aiCopilot'
  | 'pos'
  | 'serviceDesk'
  | 'shifts';

export interface IndustryTerminology {
  costCentersLabelAr: string;
  costCentersLabelEn: string;
  customersLabelAr: string;
  customersLabelEn: string;
  catalogLabelAr: string;
  catalogLabelEn: string;
}

export interface IndustryPackPreset {
  id: IndustryPackId;
  nameAr: string;
  nameEn: string;
  icon: string;
  descriptionAr: string;
  descriptionEn: string;
  defaultSector: 'trading' | 'services' | 'medical';
  color: string;
  defaultModules: Record<IndustryModuleKey, boolean>;
  terminology: IndustryTerminology;
}

export const INDUSTRY_PACK_PRESETS: Record<IndustryPackId, IndustryPackPreset> = {
  enterprise_trading: {
    id: 'enterprise_trading',
    nameAr: 'مؤسسات وتجارة عامة',
    nameEn: 'Enterprise & Trading',
    icon: 'building',
    descriptionAr: 'توزيع، توريدات، مستودعات متعددة، مشتريات، وفوترة ضريبية B2B.',
    descriptionEn: 'Distribution, supplies, multi-warehouse inventory, and B2B tax invoicing.',
    defaultSector: 'trading',
    color: '#E5B94C',
    defaultModules: {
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
      serviceDesk: false,
      shifts: false,
    },
    terminology: {
      costCentersLabelAr: 'مراكز التكلفة',
      costCentersLabelEn: 'Cost Centers',
      customersLabelAr: 'العملاء',
      customersLabelEn: 'Customers',
      catalogLabelAr: 'المخزون والمستودعات',
      catalogLabelEn: 'Inventory & Warehouses',
    },
  },
  institution_services: {
    id: 'institution_services',
    nameAr: 'هيئات ومؤسسات خدمية',
    nameEn: 'Institutions & Services',
    icon: 'briefcase',
    descriptionAr: 'مكاتب هندسية، استشارات، عقود ومشاريع، ومصروفات إدارية.',
    descriptionEn: 'Engineering firms, consultancies, projects, retainers, and admin controls.',
    defaultSector: 'services',
    color: '#38BDF8',
    defaultModules: {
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
      pos: false,
      serviceDesk: true,
      shifts: false,
    },
    terminology: {
      costCentersLabelAr: 'المشاريع والإدارات',
      costCentersLabelEn: 'Projects & Departments',
      customersLabelAr: 'العملاء والجهات',
      customersLabelEn: 'Clients & Accounts',
      catalogLabelAr: 'دليل الخدمات والمستلزمات',
      catalogLabelEn: 'Services & Supplies',
    },
  },
  cafe_restaurant: {
    id: 'cafe_restaurant',
    nameAr: 'كافيهات ومطاعم (F&B)',
    nameEn: 'Cafes & Restaurants',
    icon: 'coffee',
    descriptionAr: 'نقاط بيع F&B، وصفات ومكونات خام، صالة/تيك أواي/دليفري، وورديات Z-Report.',
    descriptionEn: 'F&B POS, recipe BOM ingredients, dine-in/takeaway/delivery, and shift Z-reports.',
    defaultSector: 'trading',
    color: '#F59E0B',
    defaultModules: {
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
      serviceDesk: false,
      shifts: true,
    },
    terminology: {
      costCentersLabelAr: 'الفروع والأقسام',
      costCentersLabelEn: 'Branches & Sections',
      customersLabelAr: 'العملاء والضيوف',
      customersLabelEn: 'Guests & Customers',
      catalogLabelAr: 'المنيو والمواد الخام',
      catalogLabelEn: 'Menu & Raw Materials',
    },
  },
  service_center: {
    id: 'service_center',
    nameAr: 'مراكز خدمة وصيانة',
    nameEn: 'Service & Maintenance Centers',
    icon: 'wrench',
    descriptionAr: 'أوامر شغل (Job Cards)، قطع غيار + مصنعية، باقات واشتراكات، وورديات كاشير.',
    descriptionEn: 'Job cards mixing labor and spare parts, subscription packages, and cashier shifts.',
    defaultSector: 'services',
    color: '#10B981',
    defaultModules: {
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
    },
    terminology: {
      costCentersLabelAr: 'الفروع والأقسام',
      costCentersLabelEn: 'Branches & Bays',
      customersLabelAr: 'المشتركين والعملاء',
      customersLabelEn: 'Subscribers & Clients',
      catalogLabelAr: 'قطع الغيار والخدمات',
      catalogLabelEn: 'Parts & Services',
    },
  },
  retail_ecommerce: {
    id: 'retail_ecommerce',
    nameAr: 'تجزئة ومتاجر إلكترونية',
    nameEn: 'Retail & E-Commerce',
    icon: 'shopping-bag',
    descriptionAr: 'نقاط بيع سريعة، باركود، شحن وتحصيل عند الاستلام (COD)، ومخزون لحظي.',
    descriptionEn: 'Fast retail POS, barcode scanning, COD shipping receivables, and live stock.',
    defaultSector: 'trading',
    color: '#A78BFA',
    defaultModules: {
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
      serviceDesk: false,
      shifts: true,
    },
    terminology: {
      costCentersLabelAr: 'الفروع والقنوات',
      costCentersLabelEn: 'Branches & Channels',
      customersLabelAr: 'العملاء والمتسوقين',
      customersLabelEn: 'Customers & Shoppers',
      catalogLabelAr: 'المخزون والمتجر',
      catalogLabelEn: 'Catalog & Stock',
    },
  },
};

export const INDUSTRY_PACK_LIST: IndustryPackPreset[] = [
  INDUSTRY_PACK_PRESETS.enterprise_trading,
  INDUSTRY_PACK_PRESETS.institution_services,
  INDUSTRY_PACK_PRESETS.cafe_restaurant,
  INDUSTRY_PACK_PRESETS.service_center,
  INDUSTRY_PACK_PRESETS.retail_ecommerce,
];

export function getIndustryPack(id?: IndustryPackId): IndustryPackPreset {
  return (id && INDUSTRY_PACK_PRESETS[id]) || INDUSTRY_PACK_PRESETS.enterprise_trading;
}
