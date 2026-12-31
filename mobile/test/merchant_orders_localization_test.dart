import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/merchant_orders_screen.dart';

UserProfile _profile() => UserProfile(
      id: 'merchant-1',
      status: 'ACTIVE',
      activeOrgId: 'org-1',
      perms: const ['merchant:orders:write'],
      createdAt: '2026-11-22T10:00:00.000Z',
    );

void main() {
  for (final locale in const [Locale('ar'), Locale('en')]) {
    testWidgets('renders merchant orders empty state in ${locale.languageCode}',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            merchantOrdersProvider.overrideWith((ref) async => <SubOrder>[]),
            profileProvider.overrideWith((ref) async => _profile()),
          ],
          child: MaterialApp(
            locale: locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const MerchantOrdersScreen(),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.text(locale.languageCode == 'ar' ? 'طلبات التاجر' : 'Merchant Orders'),
          findsOneWidget);
      expect(find.text(locale.languageCode == 'ar' ? 'لا توجد طلبات' : 'No orders'),
          findsOneWidget);
    });
  }
}
