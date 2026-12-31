import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/store_profile_screen.dart';

Store _store() => Store(
      id: 'store-1',
      orgId: 'org-1',
      slug: 'visible-store',
      displayName: 'Visible Store',
      description: 'Store description',
      currency: 'SAR',
      locale: 'ar',
      timezone: 'Asia/Riyadh',
      address: const {'city': 'Riyadh'},
      status: 'ACTIVE',
      verificationStatus: 'VERIFIED',
      createdAt: '2026-11-22T10:00:00.000Z',
    );

UserProfile _profile({bool canWrite = false}) => UserProfile(
      id: 'merchant-1',
      status: 'ACTIVE',
      perms: canWrite ? const ['merchant:stores:write'] : const [],
      createdAt: '2026-11-22T10:00:00.000Z',
    );

void main() {
  for (final locale in const [Locale('ar'), Locale('en')]) {
    final isArabic = locale.languageCode == 'ar';

    testWidgets('localizes store profile and warehouse empty state in ${locale.languageCode}',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            profileProvider.overrideWith((ref) async => _profile()),
            activeStoreProvider.overrideWith((ref) async => _store()),
            storeWarehousesProvider('store-1')
                .overrideWith((ref) async => <Map<String, dynamic>>[]),
          ],
          child: MaterialApp(
            locale: locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const StoreProfileScreen(),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.text(isArabic ? 'ملف المتجر' : 'Store Profile'), findsOneWidget);
      expect(find.byTooltip(isArabic ? 'تحديث ملف المتجر' : 'Refresh store profile'), findsOneWidget);
      expect(find.text(isArabic ? 'اسم العرض *' : 'Display Name *'), findsOneWidget);
      expect(find.text(isArabic ? 'الوصف' : 'Description'), findsOneWidget);
      expect(find.text(isArabic ? 'العملة' : 'Currency'), findsOneWidget);
      expect(find.text(isArabic ? 'اللغة' : 'Locale'), findsOneWidget);
      expect(find.text(isArabic ? 'المنطقة الزمنية' : 'Timezone'), findsOneWidget);
      expect(find.text(isArabic ? 'المدينة' : 'City'), findsOneWidget);
      expect(find.text(isArabic ? 'المستودعات' : 'Warehouses'), findsOneWidget);
      expect(find.text(isArabic ? 'لا توجد مستودعات بعد.' : 'No warehouses yet.'), findsOneWidget);
      expect(
        find.text(isArabic
            ? 'للقراءة فقط: تتطلب تعديلات المتجر صلاحية merchant:stores:write'
            : 'Read-only: store changes require merchant:stores:write'),
        findsOneWidget,
      );
      expect(find.text(isArabic ? 'حفظ التغييرات' : 'Save Changes'), findsNothing);
      expect(find.text(isArabic ? 'إضافة' : 'Add'), findsNothing);
    });

    testWidgets('localizes the add-warehouse dialog in ${locale.languageCode}',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            profileProvider.overrideWith((ref) async => _profile(canWrite: true)),
            activeStoreProvider.overrideWith((ref) async => _store()),
            storeWarehousesProvider('store-1')
                .overrideWith((ref) async => <Map<String, dynamic>>[]),
          ],
          child: MaterialApp(
            locale: locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const StoreProfileScreen(),
          ),
        ),
      );

      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text(isArabic ? 'إضافة' : 'Add'),
        260,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text(isArabic ? 'إضافة' : 'Add').last);
      await tester.pumpAndSettle();

      expect(find.text(isArabic ? 'إضافة مستودع' : 'Add Warehouse'), findsOneWidget);
      expect(find.text(isArabic ? 'الاسم *' : 'Name *'), findsOneWidget);
      expect(find.text(isArabic ? 'المدينة' : 'City'), findsOneWidget);
      expect(find.text(isArabic ? 'إلغاء' : 'Cancel'), findsOneWidget);
    });

    testWidgets('localizes the no-store state in ${locale.languageCode}',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            profileProvider.overrideWith((ref) async => _profile()),
            activeStoreProvider.overrideWith((ref) async => null),
          ],
          child: MaterialApp(
            locale: locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const StoreProfileScreen(),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.text(isArabic ? 'لا يوجد متجر' : 'No store'), findsOneWidget);
      expect(
        find.text(isArabic
            ? 'لا توجد واجهة متجر لمؤسستك حتى الآن. أكمل تسجيل التاجر أولاً.'
            : 'Your organization has no storefront yet. Complete merchant registration first.'),
        findsOneWidget,
      );
    });
  }
}
