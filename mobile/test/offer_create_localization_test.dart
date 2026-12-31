import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/offer_create_screen.dart';

void main() {
  testWidgets('renders offer creation store gate in Arabic', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          activeStoreProvider.overrideWith((ref) async => null),
        ],
        child: MaterialApp(
          locale: const Locale('ar'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const OfferCreateScreen(),
        ),
      ),
    );

    await tester.pumpAndSettle();
    expect(find.text('إنشاء عرض'), findsOneWidget);
    expect(find.text('لا يوجد متجر'), findsOneWidget);
    expect(find.text('سجّل متجرك أولاً.'), findsOneWidget);
  });

  testWidgets('renders offer creation store gate in English', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          activeStoreProvider.overrideWith((ref) async => null),
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const OfferCreateScreen(),
        ),
      ),
    );

    await tester.pumpAndSettle();
    expect(find.text('Create Offer'), findsOneWidget);
    expect(find.text('No store'), findsOneWidget);
    expect(find.text('Register your store first.'), findsOneWidget);
  });
}
