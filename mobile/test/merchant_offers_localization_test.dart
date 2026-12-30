import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/merchant_offers_screen.dart';

UserProfile _profile() => UserProfile(
      id: 'merchant-1',
      status: 'ACTIVE',
      activeOrgId: 'org-1',
      perms: const ['catalog:offers:write'],
      createdAt: '2026-11-22T10:00:00.000Z',
    );

void main() {
  testWidgets('renders merchant offers empty-store state in Arabic',
      (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          activeStoreProvider.overrideWith((ref) async => null),
          merchantOffersProvider.overrideWith((ref) async => <MerchantOffer>[]),
          merchantOfferAnalyticsProvider
              .overrideWith((ref) async => <OfferAnalyticsRow>[]),
          profileProvider.overrideWith((ref) async => _profile()),
        ],
        child: MaterialApp(
          locale: const Locale('ar'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const MerchantOffersScreen(),
        ),
      ),
    );

    await tester.pumpAndSettle();
    expect(find.text('العروض'), findsOneWidget);
    expect(find.text('لا يوجد متجر'), findsOneWidget);
    expect(find.text('سجّل متجرك لإدارة العروض والأسعار.'), findsOneWidget);
  });

  testWidgets('renders merchant offers empty-store state in English',
      (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          activeStoreProvider.overrideWith((ref) async => null),
          merchantOffersProvider.overrideWith((ref) async => <MerchantOffer>[]),
          merchantOfferAnalyticsProvider
              .overrideWith((ref) async => <OfferAnalyticsRow>[]),
          profileProvider.overrideWith((ref) async => _profile()),
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const MerchantOffersScreen(),
        ),
      ),
    );

    await tester.pumpAndSettle();
    expect(find.text('Offers'), findsOneWidget);
    expect(find.text('No store'), findsOneWidget);
    expect(find.text('Register your store to manage offers and pricing.'),
        findsOneWidget);
  });
}
