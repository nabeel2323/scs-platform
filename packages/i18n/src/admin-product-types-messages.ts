import type { Locale } from './index';

export const adminProductTypesMessages = {
  ar: {
    loading: 'جارٍ التحميل…', title: 'أنواع المنتجات',
    summaryOne: 'نوع واحد — قوالب تحدد خصائص المنتجات وأبعاد المتغيرات',
    summaryMany: '{count} أنواع — قوالب تحدد خصائص المنتجات وأبعاد المتغيرات',
    category: 'الفئة', allCategories: 'كل الفئات', status: 'الحالة', allStatuses: 'كل الحالات',
    draft: 'مسودة', published: 'منشور', deprecated: 'متوقف',
    refresh: 'تحديث', create: 'إنشاء نوع منتج', retry: 'إعادة المحاولة',
    tableCaption: 'أنواع المنتجات — {count} نتيجة', code: 'الرمز', name: 'الاسم',
    version: 'الإصدار', variantDims: 'أبعاد المتغيرات', updated: 'آخر تحديث', actions: 'الإجراءات',
    view: 'عرض', publish: 'نشر', publishing: 'جارٍ النشر…', noTypes: 'لم يتم العثور على أنواع منتجات.',
    newType: 'نوع منتج جديد', detailTitle: 'نوع المنتج — {name}', schemaLoading: 'جارٍ تحميل المخطط…',
    confirmPublish: 'هل تريد نشر نوع المنتج هذا؟ سيصبح متاحاً للتجار.',
    publishFailed: 'فشل نشر نوع المنتج', loadFailed: 'تعذر تحميل أنواع المنتجات',
    codeRequired: 'الرمز مطلوب', nameRequired: 'الاسم مطلوب', createFailed: 'تعذر إنشاء نوع المنتج',
    codePlaceholder: 'مثال: laptop', codeHint: 'معرّف فريد. استخدم snake_case.',
    namePlaceholder: 'مثال: Laptop', nameArabic: 'الاسم (بالعربية)',
    nameArabicPlaceholder: 'مثال: حاسوب محمول', none: '— لا يوجد —', description: 'الوصف',
    creating: 'جارٍ الإنشاء…', createDraft: 'إنشاء مسودة', cancel: 'إلغاء',
    id: 'المعرّف', save: 'حفظ', saving: 'جارٍ الحفظ…', updateCategoryFailed: 'تعذر تحديث الفئة',
    variantDimensions: 'أبعاد المتغيرات', assignedAttributes: 'الخصائص المعينة ({count})',
    attribute: 'الخاصية', type: 'النوع', scope: 'النطاق', required: 'مطلوب',
    filterable: 'قابل للتصفية', comparable: 'قابل للمقارنة', yes: 'نعم', no: 'لا',
    attributeGroups: 'مجموعات الخصائص ({count})',
  },
  en: {
    loading: 'Loading…', title: 'Product Types',
    summaryOne: '1 type — templates defining product attributes and variant dimensions',
    summaryMany: '{count} types — templates defining product attributes and variant dimensions',
    category: 'Category', allCategories: 'All categories', status: 'Status', allStatuses: 'All statuses',
    draft: 'Draft', published: 'Published', deprecated: 'Deprecated',
    refresh: 'Refresh', create: 'Create product type', retry: 'Retry',
    tableCaption: 'Product Types — {count} results', code: 'Code', name: 'Name',
    version: 'Version', variantDims: 'Variant Dims', updated: 'Updated', actions: 'Actions',
    view: 'View', publish: 'Publish', publishing: 'Publishing…', noTypes: 'No product types found.',
    newType: 'New Product Type', detailTitle: 'Product Type — {name}', schemaLoading: 'Loading schema…',
    confirmPublish: 'Publish this product type? It will become available for merchants.',
    publishFailed: 'Publish failed', loadFailed: 'Failed to load product types',
    codeRequired: 'Code is required', nameRequired: 'Name is required', createFailed: 'Failed to create product type',
    codePlaceholder: 'e.g. laptop', codeHint: 'Unique identifier. Use snake_case.',
    namePlaceholder: 'e.g. Laptop', nameArabic: 'Name (Arabic)',
    nameArabicPlaceholder: 'e.g. Laptop', none: '— None —', description: 'Description',
    creating: 'Creating…', createDraft: 'Create Draft', cancel: 'Cancel',
    id: 'ID', save: 'Save', saving: 'Saving…', updateCategoryFailed: 'Failed to update category',
    variantDimensions: 'Variant Dimensions', assignedAttributes: 'Assigned Attributes ({count})',
    attribute: 'Attribute', type: 'Type', scope: 'Scope', required: 'Required',
    filterable: 'Filterable', comparable: 'Comparable', yes: 'Yes', no: 'No',
    attributeGroups: 'Attribute Groups ({count})',
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type AdminProductTypesMessageKey = keyof typeof adminProductTypesMessages.en;

export function getAdminProductTypesMessage(
  locale: Locale,
  key: AdminProductTypesMessageKey,
  values: Record<string, string | number> = {},
): string {
  return adminProductTypesMessages[locale][key].replace(/\\{(\\w+)\\}/g, (_, name: string) =>
    String(values[name] ?? ''),
  );
}
