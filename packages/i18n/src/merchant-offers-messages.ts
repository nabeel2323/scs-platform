export type MerchantOfferStatus =
  | 'DRAFT'
  | 'PROPOSED'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'REJECTED'
  | 'WITHDRAWN';

export interface MerchantOffersMessages {
  pageTitle: string;
  pageSubtitle: string;
  signInRequired: string;
  noStoreTitle: string;
  noStoreDescription: string;
  selectStore: string;
  allStatuses: string;
  statuses: Record<MerchantOfferStatus, string>;
  downloadOffersCsv: string;
  downloadTrendCsv: string;
  downloadCsv: string;
  cancel: string;
  newOffer: string;
  product: string;
  loadingProducts: string;
  productsUnavailable: string;
  select: string;
  variantOptional: string;
  variantIdPlaceholder: string;
  priceMajorUnits: string;
  currency: string;
  minimumOrderQuantity: string;
  orderIncrementOptional: string;
  orderIncrementPlaceholder: string;
  leadTimeDays: string;
  optional: string;
  creating: string;
  createOffer: string;
  noOffers: string;
  createOfferToStart: string;
  tableHeaders: {
    status: string;
    product: string;
    price: string;
    moq: string;
    leadTime: string;
    orders: string;
    units: string;
    revenue: string;
    created: string;
    actions: string;
  };
  variantLabel: string;
  daysShort: string;
  propose: string;
  withdraw: string;
  failedToLoadOffers: string;
  failedToLoadAnalytics: string;
  failedToLoadProducts: string;
  failedToLoadTrend: string;
  salesTrend: string;
  offerFilter: string;
  storeWide: string;
  granularity: string;
  daily: string;
  weekly: string;
  window: string;
  lastDays: string;
  metric: string;
  metrics: {
    revenue: string;
    units: string;
    orders: string;
  };
  loading: string;
  bucketCount: string;
  peak: string;
  retry: string;
  noSalesInRange: string;
  salesTrendChart: string;
}

export const merchantOffersMessages = {
  ar: {
    pageTitle: 'عروضي',
    pageSubtitle: 'إدارة عروض منتجاتك في السوق',
    signInRequired: 'يرجى تسجيل الدخول للوصول إلى العروض.',
    noStoreTitle: 'لا يوجد متجر بعد',
    noStoreDescription: 'أنشئ متجراً للتاجر قبل إدارة العروض.',
    selectStore: 'اختر متجراً…',
    allStatuses: 'كل الحالات',
    statuses: {
      DRAFT: 'مسودة',
      PROPOSED: 'مقترح',
      ACTIVE: 'نشط',
      SUSPENDED: 'موقوف',
      REJECTED: 'مرفوض',
      WITHDRAWN: 'مسحوب',
    },
    downloadOffersCsv: 'تنزيل ملف CSV لتحليلات العروض',
    downloadTrendCsv: 'تنزيل ملف CSV لاتجاه المبيعات',
    downloadCsv: 'تنزيل CSV',
    cancel: 'إلغاء',
    newOffer: 'عرض جديد',
    product: 'المنتج',
    loadingProducts: 'جارٍ تحميل المنتجات…',
    productsUnavailable: 'المنتجات غير متاحة',
    select: 'اختر…',
    variantOptional: 'المتغير (اختياري)',
    variantIdPlaceholder: 'معرّف UUID',
    priceMajorUnits: 'السعر (بالوحدة الرئيسية)',
    currency: 'العملة',
    minimumOrderQuantity: 'الحد الأدنى للطلب',
    orderIncrementOptional: 'زيادة الكمية (اختياري)',
    orderIncrementPlaceholder: 'الحد الأدنى للطلب ومضاعفات هذه القيمة',
    leadTimeDays: 'مدة التجهيز (بالأيام)',
    optional: 'اختياري',
    creating: 'جارٍ الإنشاء…',
    createOffer: 'إنشاء عرض',
    noOffers: 'لا توجد عروض',
    createOfferToStart: 'أنشئ عرضاً للبدء.',
    tableHeaders: {
      status: 'الحالة',
      product: 'المنتج',
      price: 'السعر',
      moq: 'الحد الأدنى',
      leadTime: 'مدة التجهيز',
      orders: 'الطلبات',
      units: 'الوحدات',
      revenue: 'الإيرادات',
      created: 'تاريخ الإنشاء',
      actions: 'الإجراءات',
    },
    variantLabel: 'المتغير',
    daysShort: 'يوم',
    propose: 'اقتراح',
    withdraw: 'سحب العرض',
    failedToLoadOffers: 'تعذر تحميل العروض',
    failedToLoadAnalytics: 'تعذر تحميل تحليلات العروض',
    failedToLoadProducts: 'تعذر تحميل منتجات إنشاء العرض',
    failedToLoadTrend: 'تعذر تحميل اتجاه المبيعات',
    salesTrend: 'اتجاه المبيعات',
    offerFilter: 'تصفية العروض',
    storeWide: 'كل المتجر',
    granularity: 'التجميع',
    daily: 'يومي',
    weekly: 'أسبوعي',
    window: 'الفترة',
    lastDays: 'آخر {days} يوماً',
    metric: 'المؤشر',
    metrics: {
      revenue: 'الإيرادات',
      units: 'الوحدات',
      orders: 'الطلبات',
    },
    loading: 'جارٍ التحميل…',
    bucketCount: '{count} فترة',
    peak: 'الذروة',
    retry: 'إعادة المحاولة',
    noSalesInRange: 'لا توجد مبيعات في هذه الفترة.',
    salesTrendChart: 'مخطط أعمدة اتجاه المبيعات',
  },
  en: {
    pageTitle: 'My Offers',
    pageSubtitle: 'Manage your product offers for the marketplace',
    signInRequired: 'Please sign in to access offers.',
    noStoreTitle: 'No store yet',
    noStoreDescription: 'Create a merchant store before managing offers.',
    selectStore: 'Select store…',
    allStatuses: 'All statuses',
    statuses: {
      DRAFT: 'Draft',
      PROPOSED: 'Proposed',
      ACTIVE: 'Active',
      SUSPENDED: 'Suspended',
      REJECTED: 'Rejected',
      WITHDRAWN: 'Withdrawn',
    },
    downloadOffersCsv: 'Download offers analytics CSV',
    downloadTrendCsv: 'Download sales trend CSV',
    downloadCsv: 'Download CSV',
    cancel: 'Cancel',
    newOffer: 'New Offer',
    product: 'Product',
    loadingProducts: 'Loading products…',
    productsUnavailable: 'Products unavailable',
    select: 'Select…',
    variantOptional: 'Variant (optional)',
    variantIdPlaceholder: 'UUID',
    priceMajorUnits: 'Price (major units)',
    currency: 'Currency',
    minimumOrderQuantity: 'MOQ',
    orderIncrementOptional: 'Order increment (optional)',
    orderIncrementPlaceholder: 'MOQ + multiples of this value',
    leadTimeDays: 'Lead time (days)',
    optional: 'Optional',
    creating: 'Creating…',
    createOffer: 'Create Offer',
    noOffers: 'No offers',
    createOfferToStart: 'Create an offer to get started.',
    tableHeaders: {
      status: 'Status',
      product: 'Product',
      price: 'Price',
      moq: 'MOQ',
      leadTime: 'Lead Time',
      orders: 'Orders',
      units: 'Units',
      revenue: 'Revenue',
      created: 'Created',
      actions: 'Actions',
    },
    variantLabel: 'Variant',
    daysShort: 'd',
    propose: 'Propose',
    withdraw: 'Withdraw',
    failedToLoadOffers: 'Failed to load offers',
    failedToLoadAnalytics: 'Failed to load offer analytics',
    failedToLoadProducts: 'Failed to load products for offer creation',
    failedToLoadTrend: 'Failed to load trend',
    salesTrend: 'Sales Trend',
    offerFilter: 'Offer filter',
    storeWide: 'Store-wide',
    granularity: 'Granularity',
    daily: 'Daily',
    weekly: 'Weekly',
    window: 'Window',
    lastDays: 'Last {days}d',
    metric: 'Metric',
    metrics: {
      revenue: 'Revenue',
      units: 'Units',
      orders: 'Orders',
    },
    loading: 'Loading…',
    bucketCount: '{count} buckets',
    peak: 'peak',
    retry: 'Retry',
    noSalesInRange: 'No sales in this range.',
    salesTrendChart: 'Sales trend bar chart',
  },
} satisfies Record<'ar' | 'en', MerchantOffersMessages>;
