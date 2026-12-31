import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/category_manage_screen.dart';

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
      createdAt: '2026-11-22T10:00:00.000Z',
    );

Category _category() => Category(
      id: 'category-1',
      name: 'Visible Category',
      nameAr: 'فئة ظاهرة',
      slug: 'visible-category',
      path: 'visible-category',
      productCount: 2,
      isActive: true,
    );

void main() {
  for (final locale in const [Locale('ar'), Locale('en')]) {
    final isArabic = locale.languageCode == 'ar';

    testWidgets('renders category empty state in ${locale.languageCode}',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            profileProvider.overrideWith((ref) async => _profile()),
            activeStoreProvider.overrideWith((ref) async => _store()),
            storeCategoriesProvider('store-1')
                .overrideWith((ref) async => <Category>[]),
          ],
          child: MaterialApp(
            locale: locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const CategoryManageScreen(),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.text(isArabic ? 'الفئات' : 'Categories'), findsOneWidget);
      expect(find.text(isArabic ? 'لا توجد فئات' : 'No categories'), findsOneWidget);
      expect(
        find.text(isArabic
            ? 'تتم إدارة الفئات بواسطة مسؤولي كتالوج المنصة.'
            : 'Categories are managed by platform catalog administrators.'),
        findsOneWidget,
      );
      expect(
        find.byTooltip(isArabic ? 'تحديث الفئات' : 'Refresh categories'),
        findsOneWidget,
      );
      expect(find.text(isArabic ? 'فئة جديدة' : 'New Category'), findsNothing);
    });

    testWidgets('keeps bilingual category names visible in ${locale.languageCode}',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            profileProvider.overrideWith((ref) async => _profile()),
            activeStoreProvider.overrideWith((ref) async => _store()),
            storeCategoriesProvider('store-1')
                .overrideWith((ref) async => [_category()]),
          ],
          child: MaterialApp(
            locale: locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const CategoryManageScreen(),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.text('Visible Category'), findsOneWidget);
      expect(find.text('فئة ظاهرة'), findsOneWidget);
      expect(find.byIcon(Icons.edit_outlined), findsNothing);
      expect(find.byIcon(Icons.delete_outline), findsNothing);
    });
  }
}
