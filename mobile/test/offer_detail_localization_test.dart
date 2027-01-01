import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/offer_detail_screen.dart';

void main() {
  final offer = MerchantOffer(
    id: 'offer-1',
    storeId: 'store-1',
    productId: 'product-1',
    status: 'DRAFT',
    currency: 'SAR',
    basePriceMinor: 10000,
    createdAt: '2026-11-22T10:00:00.000Z',
    updatedAt: '2026-11-22T10:00:00.000Z',
  );

  Future<void> pumpOfferDetail(WidgetTester tester, Locale locale) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          merchantOfferDetailProvider('offer-1').overrideWith((ref) async => offer),
          merchantOfferAnalyticsProvider.overrideWith(
            (ref) async => [
              OfferAnalyticsRow(
                offerId: 'offer-1',
                storeId: 'store-1',
                productId: 'product-1',
                status: 'DRAFT',
                currency: 'SAR',
                productTitle: 'Test Product',
                ordersCount: 0,
                unitsSold: 0,
                revenueMinor: 0,
              ),
            ],
          ),
          merchantOfferTrendProvider((
            offerId: 'offer-1',
            granularity: 'day',
            days: 30,
          )).overrideWith((ref) async => <OfferTrendPoint>[]),
        ],
        child: MaterialApp(
          locale: locale,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const OfferDetailScreen(offerId: 'offer-1'),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('renders offer detail in Arabic', (tester) async {
    await pumpOfferDetail(tester, const Locale('ar'));
    expect(find.text('تفاصيل العرض'), findsOneWidget);
    expect(find.text('التسعير'), findsOneWidget);
    expect(find.text('الشروط التجارية'), findsOneWidget);
    expect(Directionality.of(tester.element(find.byType(Scaffold))), TextDirection.rtl);
    await tester.ensureVisible(find.text('لا توجد بيانات مبيعات بعد'));
    expect(find.text('لا توجد بيانات مبيعات بعد'), findsOneWidget);
    await tester.ensureVisible(find.text('دورة حياة العرض'));
    expect(find.text('دورة حياة العرض'), findsOneWidget);
  });

  testWidgets('renders offer detail in English', (tester) async {
    await pumpOfferDetail(tester, const Locale('en'));
    expect(find.text('Offer Detail'), findsOneWidget);
    expect(find.text('PRICING'), findsOneWidget);
    expect(find.text('COMMERCIAL TERMS'), findsOneWidget);
    expect(Directionality.of(tester.element(find.byType(Scaffold))), TextDirection.ltr);
    await tester.ensureVisible(find.text('No sales data yet'));
    expect(find.text('No sales data yet'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Lifecycle'), 250);
    expect(find.text('LIFECYCLE'), findsOneWidget);
  });
}
