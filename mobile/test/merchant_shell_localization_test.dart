import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:scs_platform/l10n/app_localizations.dart';
import 'package:scs_platform/models/models.dart';
import 'package:scs_platform/providers/providers.dart';
import 'package:scs_platform/screens/merchant/merchant_shell_screen.dart';

UserProfile _accountOnlyProfile() => UserProfile(
      id: 'merchant-shell-localization',
      status: 'ACTIVE',
      activeOrgId: 'org-1',
      perms: const [],
      createdAt: '2027-01-01T00:00:00.000Z',
    );

Future<void> _pumpShell(WidgetTester tester, Locale locale) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        profileProvider.overrideWith((ref) async => _accountOnlyProfile()),
      ],
      child: MaterialApp(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: const MerchantShellScreen(initialTab: MerchantTab.account),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('merchant shell localizes account-only navigation in Arabic RTL',
      (tester) async {
    await _pumpShell(tester, const Locale('ar'));

    expect(find.text('الحساب'), findsOneWidget);
    expect(find.text('لوحة التحكم'), findsNothing);
    expect(find.byType(NavigationDestination), findsOneWidget);
    expect(
      Directionality.of(tester.element(find.byType(NavigationBar))),
      TextDirection.rtl,
    );
  });

  testWidgets('merchant shell localizes account-only navigation in English LTR',
      (tester) async {
    await _pumpShell(tester, const Locale('en'));

    expect(find.text('Account'), findsOneWidget);
    expect(find.text('Dashboard'), findsNothing);
    expect(find.byType(NavigationDestination), findsOneWidget);
    expect(
      Directionality.of(tester.element(find.byType(NavigationBar))),
      TextDirection.ltr,
    );
  });
}
