import type { Locale } from './index';

export type AdminManagementEntity =
  | 'products' | 'users' | 'merchants' | 'orders' | 'verification'
  | 'disputes' | 'audit' | 'categories' | 'brands' | 'offers';

export const adminManagementMessages = {
  ar: {
    loadingTable: 'جارٍ تحميل جدول الإدارة…', search: 'بحث', searchPlaceholder: 'ابحث في جميع السجلات…',
    sortBy: 'ترتيب حسب', direction: 'الاتجاه', ascending: 'تصاعدي', descending: 'تنازلي',
    refresh: 'تحديث', addCategory: 'إضافة فئة', addBrand: 'إضافة علامة تجارية', createProduct: 'إنشاء منتج',
    advancedFilters: 'عوامل تصفية متقدمة', all: 'الكل', yes: 'نعم', no: 'لا', retry: 'إعادة المحاولة',
    applyFilters: 'تطبيق عوامل التصفية', resetAll: 'إعادة ضبط الكل',
    rowHint: 'انقر على صف أو اختر عرض للاطلاع على التفاصيل.',
    productShortcuts: 'اختصارات: j/k للتحديد، a للموافقة، x للرفض، / للبحث.',
    actions: 'الإجراءات', view: 'عرض', edit: 'تعديل', delete: 'حذف', deactivate: 'إلغاء التفعيل',
    noMatchingRecords: 'لا توجد سجلات مطابقة.', details: 'التفاصيل', editTitle: 'تعديل',
    newBrand: 'علامة تجارية جديدة', newCategory: 'فئة جديدة', loadingDetails: 'جارٍ تحميل التفاصيل…',
    amountFiltersHelp: 'تستخدم عوامل تصفية المبالغ الوحدات الصغرى (100 = 1.00). اختر العملة قبل تصفية الإجماليات أو ترتيبها.',
    recordsSummary: '{count} سجل مطابق · البحث والترتيب يشملان جميع السجلات',
    tableCaption: '{title} — {count} نتيجة', closeDetails: 'إغلاق التفاصيل',
    showing: 'عرض', of: 'من', previous: 'السابق', next: 'التالي', rows: 'صفوف',
    pagination: 'التنقل بين صفحات الجدول', dateField: 'حقل التاريخ (UTC)', from: 'من (UTC)', to: 'إلى (UTC)',
    unknownCurrency: 'عملة غير معروفة', minorUnits: 'وحدات صغرى', review: 'مراجعة', reviewOrView: 'مراجعة / عرض',
    productStartReview: 'بدء المراجعة', productStartingReview: 'جارٍ بدء المراجعة…',
    productApprove: 'اعتماد', productReject: 'رفض', productArchiveLegacy: 'أرشفة المنتج القديم',
    productRejectPrompt: 'أدخل سبب رفض هذا المنتج:', productRejectReasonRequired: 'سبب الرفض مطلوب.',
    productArchiveConfirm: 'هل تريد أرشفة هذا المنتج النشط القديم؟ لن يكون مرئياً بعد ذلك.',
    productTimestampUnavailable: 'تاريخ تحديث المنتج غير متاح. حدّث الصفحة ثم حاول مرة أخرى.',
    productModerationFailed: 'تعذر تنفيذ إجراء مراجعة المنتج.',
    deleteBrandConfirm: 'هل تريد حذف هذه العلامة التجارية؟', deleteCategoryConfirm: 'هل تريد حذف هذه الفئة؟',
    entityTitles: {
      products: 'مراجعة المنتجات', users: 'إدارة المستخدمين', merchants: 'إدارة التجار',
      orders: 'مراقبة الطلبات', verification: 'قائمة التحقق', disputes: 'حل النزاعات',
      audit: 'سجل التدقيق', categories: 'إدارة الفئات', brands: 'إدارة العلامات التجارية', offers: 'حوكمة العروض',
    },
    fields: {
      id: 'المعرّف', title: 'العنوان', slug: 'الرابط المختصر', storeName: 'المتجر', condition: 'الحالة',
      imageCount: 'عدد الصور', status: 'الحالة', publishedAt: 'تاريخ النشر', createdAt: 'تاريخ الإنشاء',
      updatedAt: 'تاريخ التحديث', fullName: 'الاسم الكامل', email: 'البريد الإلكتروني', phone: 'الهاتف',
      locale: 'اللغة', emailVerifiedAt: 'تاريخ تأكيد البريد', displayName: 'اسم العرض', orgName: 'المؤسسة',
      verificationStatus: 'حالة التحقق', currency: 'العملة', buyerName: 'اسم المشتري', totalMinor: 'الإجمالي (وحدات صغرى)',
      fulfillmentMethod: 'طريقة التنفيذ', autoVerified: 'تحقق تلقائي', submittedAt: 'تاريخ الإرسال',
      reviewedAt: 'تاريخ المراجعة', resolvedAt: 'تاريخ الحل', orderId: 'معرّف الطلب', raisedByName: 'مقدم النزاع',
      againstName: 'الطرف المقابل', reason: 'السبب', action: 'الإجراء', resource: 'المورد', resourceId: 'معرّف المورد',
      actorId: 'معرّف المنفذ', actorType: 'نوع المنفذ', name: 'الاسم', nameAr: 'الاسم بالعربية',
      path: 'المسار', parentName: 'الفئة الرئيسية', sortOrder: 'ترتيب العرض', productCount: 'عدد المنتجات',
      isActive: 'نشط', logoUrl: 'رابط الشعار', productTitle: 'عنوان المنتج', variantSku: 'رمز SKU للمتغير',
      basePriceMinor: 'السعر الأساسي (وحدات صغرى)', moq: 'الحد الأدنى للطلب', leadTimeDays: 'مدة التجهيز (أيام)',
      isAvailable: 'متاح', activatedAt: 'تاريخ التفعيل', reviewedBy: 'تمت المراجعة بواسطة',
      storeId: 'معرّف المتجر', categoryId: 'معرّف الفئة', dateField: 'حقل التاريخ (UTC)', from: 'من (UTC)',
      to: 'إلى (UTC)', emailVerified: 'البريد الإلكتروني مؤكد', orgId: 'معرّف المؤسسة', roleId: 'معرّف الدور',
      buyerId: 'معرّف المشتري', totalMin: 'الحد الأدنى للإجمالي (وحدات صغرى)',
      totalMax: 'الحد الأقصى للإجمالي (وحدات صغرى)', scope: 'النطاق', parentId: 'معرّف الفئة الرئيسية',
      rootsOnly: 'الفئات الرئيسية فقط', hasImages: 'يحتوي على صور', verificationRequestId: 'معرّف طلب التحقق',
      items: 'العناصر', history: 'السجل', events: 'الأحداث', organizations: 'المؤسسات',
    },
  },
  en: {
    loadingTable: 'Loading management table…', search: 'Search', searchPlaceholder: 'Search all records…',
    sortBy: 'Sort by', direction: 'Direction', ascending: 'Ascending', descending: 'Descending',
    refresh: 'Refresh', addCategory: 'Add category', addBrand: 'Add brand', createProduct: 'Create product',
    advancedFilters: 'Advanced filters', all: 'All', yes: 'Yes', no: 'No', retry: 'Retry',
    applyFilters: 'Apply filters', resetAll: 'Reset all', rowHint: 'Click a row or View for details.',
    productShortcuts: 'Shortcuts: j/k select, a approve, x reject, / search.',
    actions: 'Actions', view: 'View', edit: 'Edit', delete: 'Delete', deactivate: 'Deactivate',
    noMatchingRecords: 'No matching records.', details: 'Details', editTitle: 'Edit',
    newBrand: 'New brand', newCategory: 'New category', loadingDetails: 'Loading details…',
    amountFiltersHelp: 'Amount filters use minor units (100 = 1.00). Select a currency before filtering or sorting totals.',
    recordsSummary: '{count} matching records · Search and sorting apply across all records',
    tableCaption: '{title} — {count} results', closeDetails: 'Close details',
    showing: 'Showing', of: 'of', previous: 'Prev', next: 'Next', rows: 'Rows',
    pagination: 'Table pagination', dateField: 'Date field (UTC)', from: 'From (UTC)', to: 'To (UTC)',
    unknownCurrency: 'Unknown currency', minorUnits: 'minor units', review: 'Review', reviewOrView: 'Review / View',
    productStartReview: 'Start review', productStartingReview: 'Starting…',
    productApprove: 'Approve', productReject: 'Reject', productArchiveLegacy: 'Archive legacy product',
    productRejectPrompt: 'Enter the reason for rejecting this product:', productRejectReasonRequired: 'A rejection reason is required.',
    productArchiveConfirm: 'Archive this legacy ACTIVE product? It will no longer be visible.',
    productTimestampUnavailable: 'The product timestamp is unavailable. Refresh and try again.',
    productModerationFailed: 'Product moderation action failed.',
    deleteBrandConfirm: 'Delete this brand?', deleteCategoryConfirm: 'Delete this category?',
    entityTitles: {
      products: 'Product Moderation', users: 'User Management', merchants: 'Merchant Management',
      orders: 'Order Monitor', verification: 'Verification Queue', disputes: 'Dispute Resolution',
      audit: 'Audit Log', categories: 'Category Management', brands: 'Brand Management', offers: 'Offer Governance',
    },
    fields: {
      id: 'ID', title: 'Title', slug: 'Slug', storeName: 'Store', condition: 'Condition', imageCount: 'Images',
      status: 'Status', publishedAt: 'Published at', createdAt: 'Created at', updatedAt: 'Updated at',
      fullName: 'Name', email: 'Email', phone: 'Phone', locale: 'Locale', emailVerifiedAt: 'Email verified at',
      displayName: 'Display name', orgName: 'Organization', verificationStatus: 'Verification status',
      currency: 'Currency', buyerName: 'Buyer', totalMinor: 'Total (minor units)', fulfillmentMethod: 'Fulfillment method',
      autoVerified: 'Auto-verified', submittedAt: 'Submitted at', reviewedAt: 'Reviewed at', resolvedAt: 'Resolved at',
      orderId: 'Order ID', raisedByName: 'Raised by', againstName: 'Against', reason: 'Reason', action: 'Action',
      resource: 'Resource', resourceId: 'Resource ID', actorId: 'Actor ID', actorType: 'Actor type',
      name: 'Name', nameAr: 'Arabic name', path: 'Path', parentName: 'Parent category', sortOrder: 'Sort order',
      productCount: 'Products', isActive: 'Active', logoUrl: 'Logo URL', productTitle: 'Product',
      variantSku: 'Variant SKU', basePriceMinor: 'Base price (minor units)', moq: 'Minimum order quantity',
      leadTimeDays: 'Lead time (days)', isAvailable: 'Available', activatedAt: 'Activated at', reviewedBy: 'Reviewer',
      storeId: 'Store ID', categoryId: 'Category ID', dateField: 'Date field (UTC)', from: 'From (UTC)',
      to: 'To (UTC)', emailVerified: 'Email verified', orgId: 'Organization ID', roleId: 'Role ID',
      buyerId: 'Buyer ID', totalMin: 'Minimum total (minor units)', totalMax: 'Maximum total (minor units)',
      scope: 'Scope', parentId: 'Parent ID', rootsOnly: 'Root categories only', hasImages: 'Has images',
      verificationRequestId: 'Verification request ID', items: 'Items', history: 'History', events: 'Events',
      organizations: 'Organizations',
    },
  },
} as const;

export type AdminManagementMessageKey = Exclude<keyof (typeof adminManagementMessages)['ar'], 'entityTitles' | 'fields'>;

export function getAdminManagementMessage(locale: Locale, key: AdminManagementMessageKey, values: Record<string, string | number> = {}): string {
  let message: string = adminManagementMessages[locale][key];
  for (const [name, value] of Object.entries(values)) message = message.replaceAll(`{${name}}`, String(value));
  return message;
}

export function getAdminManagementEntityTitle(locale: Locale, entity: AdminManagementEntity): string {
  return adminManagementMessages[locale].entityTitles[entity];
}

const optionLabels: Record<Locale, Record<string, string>> = {
  ar: {
    DRAFT: 'مسودة', SUBMITTED: 'مُقدّم', UNDER_REVIEW: 'قيد المراجعة', APPROVED: 'معتمد',
    PUBLISHED: 'منشور', REJECTED: 'مرفوض', ACTIVE: 'نشط', SUSPENDED: 'موقوف',
    INACTIVE: 'غير نشط', NEW: 'جديد', USED: 'مستعمل', REFURBISHED: 'مجدّد',
    PENDING: 'معلّق', REVIEW: 'قيد المراجعة', VERIFIED: 'تم التحقق', REVISION: 'مطلوب تعديل',
    OPEN: 'مفتوح', EVIDENCE: 'تقديم الأدلة', RESPONSE: 'بانتظار الرد', RESOLVED: 'تم الحل',
    CLOSED: 'مغلق', CANCELLED: 'ملغي', DELIVERED: 'تم التسليم', COMPLETED: 'مكتمل',
    DISPUTED: 'متنازع عليه', OUT_FOR_DELIVERY: 'في طريق التسليم', READY: 'جاهز',
    ASSIGNED: 'تم التعيين', PICKED_UP: 'تم الاستلام', PREPARING: 'قيد التجهيز',
    WITHDRAWN: 'مسحوب', PROPOSED: 'مقترح', PARTIALLY_ACCEPTED: 'مقبول جزئياً',
    PENDING_CONFIRMATION: 'بانتظار التأكيد',
  },
  en: {
    DRAFT: 'Draft', SUBMITTED: 'Submitted', UNDER_REVIEW: 'Under review', APPROVED: 'Approved',
    PUBLISHED: 'Published', REJECTED: 'Rejected', ACTIVE: 'Active', SUSPENDED: 'Suspended',
    INACTIVE: 'Inactive', NEW: 'New', USED: 'Used', REFURBISHED: 'Refurbished',
    PENDING: 'Pending', REVIEW: 'Review', VERIFIED: 'Verified', REVISION: 'Revision required',
    OPEN: 'Open', EVIDENCE: 'Evidence', RESPONSE: 'Response', RESOLVED: 'Resolved',
    CLOSED: 'Closed', CANCELLED: 'Cancelled', DELIVERED: 'Delivered', COMPLETED: 'Completed',
    DISPUTED: 'Disputed', OUT_FOR_DELIVERY: 'Out for delivery', READY: 'Ready',
    ASSIGNED: 'Assigned', PICKED_UP: 'Picked up', PREPARING: 'Preparing',
    WITHDRAWN: 'Withdrawn', PROPOSED: 'Proposed', PARTIALLY_ACCEPTED: 'Partially accepted',
    PENDING_CONFIRMATION: 'Pending confirmation',
  },
};

export function getAdminManagementOptionLabel(locale: Locale, value: string): string {
  return optionLabels[locale][value] ?? value;
}

export function getAdminManagementFieldLabel(locale: Locale, key: string, fallback?: string): string {
  return adminManagementMessages[locale].fields[key as keyof typeof adminManagementMessages.ar.fields]
    ?? fallback
    ?? key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
}
