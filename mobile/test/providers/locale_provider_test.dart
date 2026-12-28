import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:scs_platform/providers/locale_provider.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  test('defaults to Arabic when no saved locale exists', () async {
    final container = ProviderContainer();
    expect(container.read(localeProvider), const Locale('ar'));
    await container.read(localeProvider.notifier).restorationComplete;
    expect(container.read(localeProvider), const Locale('ar'));
    container.dispose();
  });

  test('persists a user-selected English locale', () async {
    final container = ProviderContainer();
    await container.read(localeProvider.notifier).setLocale('en');
    expect(container.read(localeProvider), const Locale('en'));
    final preferences = await SharedPreferences.getInstance();
    expect(preferences.getString(localePreferenceKey), 'en');
    container.dispose();
  });

  test('restores a previously saved Arabic or English locale', () async {
    SharedPreferences.setMockInitialValues({localePreferenceKey: 'en'});
    final container = ProviderContainer();
    await container.read(localeProvider.notifier).restorationComplete;
    expect(container.read(localeProvider), const Locale('en'));
    container.dispose();
  });

  test('ignores unsupported locale values', () async {
    final container = ProviderContainer();
    await container.read(localeProvider.notifier).setLocale('fr');
    expect(container.read(localeProvider), const Locale('ar'));
    container.dispose();
  });
}