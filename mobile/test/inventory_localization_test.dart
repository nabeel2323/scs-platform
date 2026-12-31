import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/inventory_screen.dart';

void main() {
  testWidgets('renders the inventory empty state in Arabic', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          activeStoreProvider.overrideWith((ref) async => null),
        ],
        child: const MaterialApp(
          locale: Locale('ar'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: InventoryScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('المخزون'), findsOneWidget);
    expect(find.text('لا يوجد متجر'), findsOneWidget);
    expect(find.text('أكمل تسجيل التاجر لإدارة المخزون.'), findsOneWidget);
    expect(find.byTooltip('تحديث المخزون'), findsOneWidget);
  });

  testWidgets('renders the inventory empty state in English', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          activeStoreProvider.overrideWith((ref) async => null),
        ],
        child: const MaterialApp(
          locale: Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: InventoryScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Inventory'), findsOneWidget);
    expect(find.text('No store'), findsOneWidget);
    expect(find.text('Complete merchant registration to manage inventory.'), findsOneWidget);
    expect(find.byTooltip('Refresh inventory'), findsOneWidget);
  });
}
