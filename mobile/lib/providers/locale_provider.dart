import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

const localePreferenceKey = 'scs_locale';

/// App locale state. Arabic is the first-run default; an explicit profile or
/// device selection is persisted locally and restored on the next launch.
class LocaleController extends StateNotifier<Locale> {
  LocaleController() : super(const Locale('ar')) {
    restorationComplete = _restore();
  }

  late final Future<void> restorationComplete;

  int _revision = 0;

  Future<void> _restore() async {
    final revision = _revision;
    final preferences = await SharedPreferences.getInstance();
    final saved = preferences.getString(localePreferenceKey);
    if (revision == _revision && _isSupported(saved)) {
      state = Locale(saved!);
    }
  }

  Future<void> setLocale(String languageCode) async {
    if (!_isSupported(languageCode)) return;
    _revision++;
    state = Locale(languageCode);
    final preferences = await SharedPreferences.getInstance();
    await preferences.setString(localePreferenceKey, languageCode);
  }

  bool _isSupported(String? languageCode) =>
      languageCode == 'ar' || languageCode == 'en';
}

final localeProvider =
    StateNotifierProvider<LocaleController, Locale>((ref) => LocaleController());