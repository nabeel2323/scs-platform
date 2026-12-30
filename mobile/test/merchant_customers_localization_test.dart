import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/merchant_customers_screen.dart';

CustomerSummary _customer() => CustomerSummary(
      buyerId: 'buyer-1',
      buyerName: 'Visible Buyer',
      buyerPhone: '+966500000001',
      buyerEmail: 'buyer@example.test',
      orderCount: 3,
      totalSpentMinor: 25000,
      lastOrderAt: '2026-11-22T10:00:00.000Z',
    );

void main() {
  for (final locale in const [Locale('ar'), Locale('en')]) {
    final isArabic = locale.languageCode == 'ar';

    testWidgets('renders merchant customers empty state in ${locale.languageCode}',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            merchantCustomersProvider.overrideWith((ref) async => <CustomerSummary>[]),
          ],
          child: MaterialApp(
            locale: locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const MerchantCustomersScreen(),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.text(isArabic ? 'العملاء' : 'Customers'), findsOneWidget);
      expect(find.text(isArabic ? 'لا يوجد عملاء بعد' : 'No customers yet'),
          findsOneWidget);
      expect(find.byTooltip(isArabic ? 'تحديث العملاء' : 'Refresh customers'),
          findsOneWidget);
    });

    testWidgets('renders merchant customer search and metrics in ${locale.languageCode}',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            merchantCustomersProvider.overrideWith((ref) async => [_customer()]),
          ],
          child: MaterialApp(
            locale: locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const MerchantCustomersScreen(),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(
        find.byWidgetPredicate(
          (widget) => widget is TextField &&
              widget.decoration?.hintText ==
                  (isArabic ? 'ابحث بالاسم أو رقم الهاتف…' : 'Search by name or phone…'),
        ),
        findsOneWidget,
      );
      expect(find.text(isArabic ? 'الأحدث' : 'Recent'), findsOneWidget);
      expect(find.text(isArabic ? 'متوسط الطلب' : 'AVG ORDER'), findsOneWidget);

      // The metrics grid is taller than the viewport; scroll to build the
      // customer card before asserting its localized summary.
      await tester.drag(find.byType(ListView), const Offset(0, -420));
      await tester.pumpAndSettle();
      expect(find.text('Visible Buyer'), findsOneWidget);
      expect(
        find.textContaining(isArabic ? 'آخر طلب' : 'last 2026-11-22'),
        findsOneWidget,
      );
    });
  }
}
