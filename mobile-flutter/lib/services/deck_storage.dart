import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/deck_models.dart';
import 'native_bridge.dart';

class DeckStorage {
  static const _prefsDataKey = 'd_deck_data_json';
  static const _prefsTabKey = 'd_deck_active_tab';

  static Future<DeckData> load() async {
    // 1. Prefer native JSON file so Home Widget toggles / Notification actions stay synced
    final nativeRaw = await NativeBridge.loadNativeDataJson();
    if (nativeRaw != null && nativeRaw.trim().isNotEmpty) {
      try {
        final parsed = DeckData.fromJsonString(nativeRaw);
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(_prefsDataKey, jsonEncode(parsed.toJson()));
        return parsed;
      } catch (_) {}
    }

    // 2. Fallback to SharedPreferences cache
    final prefs = await SharedPreferences.getInstance();
    final cached = prefs.getString(_prefsDataKey);
    if (cached != null && cached.trim().isNotEmpty) {
      try {
        final parsed = DeckData.fromJsonString(cached);
        await NativeBridge.syncDataAndAlarms(jsonEncode(parsed.toJson()));
        return parsed;
      } catch (_) {}
    }

    final initial = DeckData.initial();
    await save(initial);
    return initial;
  }

  static Future<void> save(DeckData data) async {
    final encoded = jsonEncode(data.toJson());
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefsDataKey, encoded);
    await NativeBridge.syncDataAndAlarms(encoded);
  }

  static Future<int> loadSavedTab() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getInt(_prefsTabKey) ?? 0;
  }

  static Future<void> saveTab(int tab) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(_prefsTabKey, tab);
  }
}
