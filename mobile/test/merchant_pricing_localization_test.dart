import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/merchant_pricing_screen.dart';
import 'package:scs_platform/screens/merchant/price_list_detail_screen.dart';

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

PriceList _list() => PriceList(
      id: 'price-list-1',
      storeId: 'store-1',
      name: 'Standard B2B',
      currency: 'SAR',
      channel: 'B2B',
      audience: 'PUBLIC',
      priority: 1,
    );

PriceTier _tier() => PriceTier(
      id: 'tier-1',
      priceListId: 'price-list-1',
      variantId: 'variant-1',
      minQty: 5,
      maxQty: 10,
      unitPriceMinor: 900,
      variantTitle: 'Main Variant',
      productTitle: 'Visible Product',
    );

UserProfile _profile({bool canWrite = false}) => UserProfile(
      id: 'merchant-1',
      status: 'ACTIVE',
      perms: canWrite ? const ['merchant:pricing:write'] : const [],
      createdAt: '2026-11-22T10:00:00.000Z',
    );

void main() {
  for (final locale in const [Locale('ar'), Locale('en')]) {
    final isArabic = locale.languageCode == 'ar';

    testWidgets(
      'localizes merchant pricing empty state in ${locale.languageCode}',
      (tester) async {
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              profileProvider.overrideWith((ref) async => _profile()),
              activeStoreProvider.overrideWith((ref) async => _store()),
              merchantPriceListsProvider
                  .overrideWith((ref) async => <PriceList>[]),
            ],
            child: MaterialApp(
              locale: locale,
              localizationsDelegates: AppLocalizations.localizationsDelegates,
              supportedLocales: AppLocalizations.supportedLocales,
              home: const MerchantPricingScreen(),
            ),
          ),
        );

        await tester.pumpAndSettle();
        expect(find.text(isArabic ? 'التسعير' : 'Pricing'), findsOneWidget);
        expect(
          find.text(isArabic ? 'لا توجد قوائم أسعار بعد' : 'No price lists yet'),
          findsOneWidget,
        );
        expect(
          find.byTooltip(
            isArabic ? 'تحديث قوائم الأسعار' : 'Refresh price lists',
          ),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'localizes the create price-list dialog in ${locale.languageCode}',
      (tester) async {
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              profileProvider
                  .overrideWith((ref) async => _profile(canWrite: true)),
              activeStoreProvider.overrideWith((ref) async => _store()),
              merchantPriceListsProvider
                  .overrideWith((ref) async => <PriceList>[]),
            ],
            child: MaterialApp(
              locale: locale,
              localizationsDelegates: AppLocalizations.localizationsDelegates,
              supportedLocales: AppLocalizations.supportedLocales,
              home: const MerchantPricingScreen(),
            ),
          ),
        );

        await tester.pumpAndSettle();
        await tester.tap(
          find.text(isArabic ? 'قائمة أسعار جديدة' : 'New price list'),
        );
        await tester.pumpAndSettle();

        expect(
          find.descendant(
            of: find.byType(AlertDialog),
            matching: find.text(
              isArabic ? 'إنشاء قائمة أسعار' : 'Create price list',
            ),
          ),
          findsOneWidget,
        );
        expect(find.text(isArabic ? 'الاسم' : 'Name'), findsOneWidget);
        expect(find.text(isArabic ? 'العملة' : 'Currency'), findsOneWidget);
        expect(find.text(isArabic ? 'القناة' : 'Channel'), findsOneWidget);
        expect(find.text(isArabic ? 'الجمهور' : 'Audience'), findsOneWidget);
        expect(find.text(isArabic ? 'الأولوية' : 'Priority'), findsOneWidget);
      },
    );

    testWidgets(
      'localizes price-list detail empty state in ${locale.languageCode}',
      (tester) async {
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              profileProvider.overrideWith((ref) async => _profile()),
              priceListDetailProvider('price-list-1')
                  .overrideWith((ref) async => _list()),
              priceListTiersProvider('price-list-1')
                  .overrideWith((ref) async => <PriceTier>[]),
            ],
            child: MaterialApp(
              locale: locale,
              localizationsDelegates: AppLocalizations.localizationsDelegates,
              supportedLocales: AppLocalizations.supportedLocales,
              home: const PriceListDetailScreen(priceListId: 'price-list-1'),
            ),
          ),
        );

        await tester.pumpAndSettle();
        expect(
          find.text(isArabic ? 'قائمة الأسعار' : 'Price list'),
          findsOneWidget,
        );
        expect(
          find.text(isArabic ? 'لا توجد شرائح كميات' : 'No quantity tiers'),
          findsOneWidget,
        );
        expect(
          find.text(isArabic ? 'لا توجد شرائح' : '0 tiers'),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'localizes populated quantity tiers in ${locale.languageCode}',
      (tester) async {
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              profileProvider.overrideWith((ref) async => _profile()),
              priceListDetailProvider('price-list-1')
                  .overrideWith((ref) async => _list()),
              priceListTiersProvider('price-list-1')
                  .overrideWith((ref) async => [_tier()]),
            ],
            child: MaterialApp(
              locale: locale,
              localizationsDelegates: AppLocalizations.localizationsDelegates,
              supportedLocales: AppLocalizations.supportedLocales,
              home: const PriceListDetailScreen(priceListId: 'price-list-1'),
            ),
          ),
        );

        await tester.pumpAndSettle();
        expect(find.textContaining('Main Variant'), findsOneWidget);
        expect(
          find.text(isArabic ? 'شريحة واحدة' : '1 tier'),
          findsOneWidget,
        );
        expect(
          find.textContaining(isArabic ? 'الكمية 5–9' : 'Qty 5–9'),
          findsOneWidget,
        );
      },
    );
  }
}
