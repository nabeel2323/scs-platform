import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../l10n/app_localizations.dart';
import 'app_flavor.dart';
import 'theme.dart';
import '../router/router.dart';
import '../providers/locale_provider.dart';

class ScsApp extends ConsumerWidget {
  const ScsApp({super.key, required this.flavor});
  final AppFlavor flavor;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(routerProvider);
    final locale = ref.watch(localeProvider);
    return MaterialApp.router(
      title: flavor.displayName,
      debugShowCheckedModeBanner: false,
      locale: locale,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.light(flavor.primaryColor),
      routerConfig: router,
    );
  }
}
