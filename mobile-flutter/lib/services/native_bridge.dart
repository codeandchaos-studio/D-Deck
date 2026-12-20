import 'package:flutter/services.dart';

class NativeBridge {
  static const _channel = MethodChannel('com.codeandchaos.ddeck/native');

  static void registerCallbacks({
    required void Function() onDataChanged,
    required void Function() onQuickAdd,
    required void Function(Map<String, dynamic> event) onUpdateEvent,
  }) {
    _channel.setMethodCallHandler((call) async {
      switch (call.method) {
        case 'onDataChanged':
          onDataChanged();
          break;
        case 'onQuickAdd':
          onQuickAdd();
          break;
        case 'onUpdateEvent':
          if (call.arguments is Map) {
            onUpdateEvent(Map<String, dynamic>.from(call.arguments as Map));
          }
          break;
      }
    });
  }

  static Future<String> getAppVersion() async {
    try {
      final v = await _channel.invokeMethod<String>('getAppVersion');
      return (v ?? '3.0.2').trim();
    } catch (_) {
      return '3.0.2';
    }
  }

  static Future<String?> loadNativeDataJson() async {
    try {
      return await _channel.invokeMethod<String>('loadNativeDataJson');
    } catch (_) {
      return null;
    }
  }

  static Future<void> syncDataAndAlarms(String json) async {
    try {
      await _channel.invokeMethod('syncDataAndAlarms', {'json': json});
    } catch (_) {}
  }

  static Future<bool> pinWidget() async {
    try {
      return await _channel.invokeMethod<bool>('pinWidget') ?? false;
    } catch (_) {
      return false;
    }
  }

  static Future<bool> requestPermissions() async {
    try {
      return await _channel.invokeMethod<bool>('requestPermissions') ?? false;
    } catch (_) {
      return false;
    }
  }

  static Future<bool> downloadUpdateApk(String url) async {
    try {
      return await _channel.invokeMethod<bool>('downloadUpdateApk', {'url': url}) ?? false;
    } catch (_) {
      return false;
    }
  }

  static Future<bool> installDownloadedApk() async {
    try {
      return await _channel.invokeMethod<bool>('installDownloadedApk') ?? false;
    } catch (_) {
      return false;
    }
  }

  static Future<void> openUrl(String url) async {
    try {
      await _channel.invokeMethod('openUrl', {'url': url});
    } catch (_) {}
  }

  static Future<bool> consumeQuickAddExtra() async {
    try {
      return await _channel.invokeMethod<bool>('consumeQuickAddExtra') ?? false;
    } catch (_) {
      return false;
    }
  }

  static Future<Map<String, String>?> pickCustomAudio() async {
    try {
      final res = await _channel.invokeMethod<dynamic>('pickCustomAudio');
      if (res is Map) {
        return {
          'path': (res['path'] ?? '').toString(),
          'name': (res['name'] ?? 'Custom Audio').toString(),
        };
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  static Future<void> playChime({
    required String preset,
    required int volume,
    String? customPath,
  }) async {
    try {
      await _channel.invokeMethod('playChime', {
        'preset': preset,
        'volume': volume,
        'customPath': customPath,
      });
    } catch (_) {}
  }

  static Future<void> clearCustomAudio() async {
    try {
      await _channel.invokeMethod('clearCustomAudio');
    } catch (_) {}
  }
}
