import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/merchant_registration_screen.dart';

void _useTallViewport(WidgetTester tester) {
  tester.view.physicalSize = const Size(1200, 2200);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  for (final locale in const [Locale('ar'), Locale('en')]) {
    final isArabic = locale.languageCode == 'ar';

    testWidgets('localizes merchant registration profile step in ${locale.languageCode}',
        (tester) async {
      _useTallViewport(tester);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            profileProvider.overrideWith(
              (ref) async => UserProfile(
                id: 'merchant-1',
                status: 'ACTIVE',
                perms: const [],
                createdAt: '2026-11-22T10:00:00.000Z',
              ),
            ),
          ],
          child: MaterialApp(
            locale: locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const MerchantRegistrationScreen(),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(
        find.text(isArabic ? 'تسجيل التاجر' : 'Merchant Registration'),
        findsOneWidget,
      );
      expect(
        find.text(isArabic ? '1. ملفك الشخصي' : '1. Your Profile'),
        findsOneWidget,
      );
      expect(
        find.text(isArabic ? 'أخبرنا عن نفسك.' : 'Tell us about yourself.'),
        findsOneWidget,
      );
      expect(
        find.text(isArabic ? 'الاسم الكامل *' : 'Full Name *'),
        findsOneWidget,
      );
      expect(
        find.text(isArabic ? 'البريد الإلكتروني' : 'Email Address'),
        findsOneWidget,
      );
      expect(
        find.text(isArabic ? 'التالي ←' : 'Next →'),
        findsOneWidget,
      );
      expect(find.text('Merchant Registration'), findsNothing);
    });
  }
}
