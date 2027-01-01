import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/merchant_shell_screen.dart';

UserProfile _profile() => UserProfile(
      id: 'merchant-1',
      status: 'ACTIVE',
      createdAt: '2026-11-22T10:00:00.000Z',
      perms: const [
        'merchant:stores:read',
        'merchant:orders:read',
        'catalog:products:read',
        'merchant:inventory:read',
      ],
    );

void main() {
  for (final locale in const [Locale('ar'), Locale('en')]) {
    final isArabic = locale.languageCode == 'ar';

    testWidgets('localizes merchant navigation in ${locale.languageCode}',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            profileProvider.overrideWith((ref) async => _profile()),
          ],
          child: MaterialApp(
            locale: locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const MerchantShellScreen(),
          ),
        ),
      );

      await tester.pump();
      await tester.pump();

      expect(find.text(isArabic ? 'لوحة التحكم' : 'Dashboard'), findsOneWidget);
      expect(find.text(isArabic ? 'الطلبات' : 'Orders'), findsOneWidget);
      expect(find.text(isArabic ? 'الكتالوج' : 'Catalog'), findsOneWidget);
      expect(find.text(isArabic ? 'المخزون' : 'Inventory'), findsOneWidget);
      expect(find.text(isArabic ? 'الحساب' : 'Account'), findsOneWidget);
      expect(
        Directionality.of(tester.element(find.byType(NavigationBar))),
        isArabic ? TextDirection.rtl : TextDirection.ltr,
      );
    });
  }

  testWidgets('keeps account available when merchant permissions are absent',
      (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          profileProvider.overrideWith(
            (ref) async => UserProfile(
              id: 'merchant-1',
              status: 'ACTIVE',
              createdAt: '2026-11-22T10:00:00.000Z',
            ),
          ),
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const MerchantShellScreen(),
        ),
      ),
    );

    await tester.pump();
    await tester.pump();

    expect(find.text('Account'), findsOneWidget);
    expect(find.text('Dashboard'), findsNothing);
    expect(find.text('Orders'), findsNothing);
    expect(find.text('Catalog'), findsNothing);
    expect(find.text('Inventory'), findsNothing);
  });
}
