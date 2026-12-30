import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/product_edit_screen.dart';

Store _store() => Store(
      id: 'store-1',
      orgId: 'org-1',
      slug: 'visible-store',
      displayName: 'Visible Store',
      currency: 'SAR',
      status: 'ACTIVE',
      verificationStatus: 'VERIFIED',
      createdAt: '2026-11-22T10:00:00.000Z',
    );

UserProfile _profile() => UserProfile(
      id: 'merchant-1',
      status: 'ACTIVE',
      perms: const ['merchant:products:write'],
      createdAt: '2026-11-22T10:00:00.000Z',
    );

void main() {
  for (final locale in const [Locale('ar'), Locale('en')]) {
    final isArabic = locale.languageCode == 'ar';

    testWidgets(
      'localizes bilingual product editor in ${locale.languageCode}',
      (tester) async {
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              profileProvider.overrideWith((ref) async => _profile()),
              activeStoreProvider.overrideWith((ref) async => _store()),
              storeCategoriesProvider('store-1')
                  .overrideWith((ref) async => <Category>[]),
              brandsProvider.overrideWith((ref) async => <Brand>[]),
            ],
            child: MaterialApp(
              locale: locale,
              localizationsDelegates: AppLocalizations.localizationsDelegates,
              supportedLocales: AppLocalizations.supportedLocales,
              home: const ProductEditScreen(),
            ),
          ),
        );

        await tester.pumpAndSettle();
        expect(
          find.text(isArabic ? 'منتج جديد' : 'New Product'),
          findsOneWidget,
        );
        expect(
          find.text(isArabic ? 'اسم المنتج *' : 'Title *'),
          findsOneWidget,
        );
        expect(
          find.text(isArabic ? 'اسم المنتج (بالعربية)' : 'Title (Arabic)'),
          findsOneWidget,
        );
        expect(
          find.text(isArabic ? 'الوصف' : 'Description'),
          findsOneWidget,
        );
        expect(
          find.text(isArabic ? 'الوصف (بالعربية)' : 'Description (Arabic)'),
          findsOneWidget,
        );
        expect(find.text(isArabic ? 'الفئة' : 'Category'), findsOneWidget);
        expect(
          find.text(isArabic ? 'العلامة التجارية' : 'Brand'),
          findsOneWidget,
        );
        await tester.scrollUntilVisible(
          find.text(
            isArabic ? 'الحد الأدنى للطلب (MOQ)' : 'Minimum order quantity (MOQ)',
          ),
          240,
          scrollable: find.byType(Scrollable).first,
        );
        expect(
          find.text(
            isArabic ? 'الحد الأدنى للطلب (MOQ)' : 'Minimum order quantity (MOQ)',
          ),
          findsOneWidget,
        );
        expect(find.text(isArabic ? 'المتاح' : 'Available'), findsOneWidget);
        await tester.scrollUntilVisible(
          find.text(
            isArabic
                ? 'روابط الصور (رابط واحد في كل سطر)'
                : 'Image URLs (one per line)',
          ),
          240,
          scrollable: find.byType(Scrollable).first,
        );
        expect(
          find.text(
            isArabic
                ? 'روابط الصور (رابط واحد في كل سطر)'
                : 'Image URLs (one per line)',
          ),
          findsOneWidget,
        );
        expect(
          find.text(isArabic ? 'حفظ المنتج' : 'Save Product'),
          findsOneWidget,
        );
      },
    );
  }

  test('parses both canonical product languages', () {
    final product = Product.fromJson({
      'id': 'product-1',
      'storeId': 'store-1',
      'slug': 'bilingual-product',
      'title': 'English title',
      'titleAr': 'عنوان عربي',
      'description': 'English description',
      'descriptionAr': 'وصف عربي',
      'status': 'ACTIVE',
      'isAvailable': true,
      'moq': 1,
      'createdAt': '2026-12-31T00:00:00.000Z',
    });

    expect(product.title, 'English title');
    expect(product.titleAr, 'عنوان عربي');
    expect(product.description, 'English description');
    expect(product.descriptionAr, 'وصف عربي');
  });
}
