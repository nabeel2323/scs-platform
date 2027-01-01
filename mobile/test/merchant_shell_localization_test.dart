import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/merchant_shell_screen.dart';

UserProfile _profile({List<String> perms = const []}) => UserProfile(
      id: 'merchant-shell-localization',
      status: 'ACTIVE',
      activeOrgId: 'org-1',
      perms: perms,
      createdAt: '2027-01-01T00:00:00.000Z',
    );

Future<void> _pumpShell(
  WidgetTester tester,
  Locale locale, {
  List<String> perms = const [],
}) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        profileProvider.overrideWith((ref) async => _profile(perms: perms)),
      ],
      child: MaterialApp(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: const MerchantShellScreen(initialTab: MerchantTab.account),
      ),
    ),
  );
  // Profile screens include indeterminate loading indicators; settle a few frames
  // without waiting for every animation to stop.
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
  await tester.pump();
}

void main() {
  testWidgets('account-only merchant can open shell without invalid NavigationBar',
      (tester) async {
    await _pumpShell(tester, const Locale('ar'));

    expect(find.byType(NavigationBar), findsNothing);
    expect(find.byType(MerchantShellScreen), findsOneWidget);
  });

  testWidgets('merchant shell localizes navigation in Arabic RTL', (tester) async {
    await _pumpShell(
      tester,
      const Locale('ar'),
      perms: const ['merchant:orders:read'],
    );

    expect(find.text('الحساب'), findsOneWidget);
    expect(find.text('الطلبات'), findsOneWidget);
    expect(find.text('لوحة التحكم'), findsNothing);
    expect(find.byType(NavigationDestination), findsNWidgets(2));
    expect(
      Directionality.of(tester.element(find.byType(NavigationBar))),
      TextDirection.rtl,
    );
  });

  testWidgets('merchant shell localizes navigation in English LTR', (tester) async {
    await _pumpShell(
      tester,
      const Locale('en'),
      perms: const ['merchant:orders:read'],
    );

    expect(find.text('Account'), findsOneWidget);
    expect(find.text('Orders'), findsOneWidget);
    expect(find.text('Dashboard'), findsNothing);
    expect(find.byType(NavigationDestination), findsNWidgets(2));
    expect(
      Directionality.of(tester.element(find.byType(NavigationBar))),
      TextDirection.ltr,
    );
  });
}
