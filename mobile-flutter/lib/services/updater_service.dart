import 'dart:convert';
import 'dart:io';
import '../models/deck_models.dart';
import 'native_bridge.dart';

class UpdaterService {
  static const _repo = 'codeandchaos-studio/D-Deck';

  static int compareSemver(String v1, String v2) {
    final p1 = v1.replaceFirst(RegExp(r'^v'), '').split('.').map((e) => int.tryParse(e) ?? 0).toList();
    final p2 = v2.replaceFirst(RegExp(r'^v'), '').split('.').map((e) => int.tryParse(e) ?? 0).toList();
    for (var i = 0; i < 3; i++) {
      final a = i < p1.length ? p1[i] : 0;
      final b = i < p2.length ? p2[i] : 0;
      if (a > b) return 1;
      if (a < b) return -1;
    }
    return 0;
  }

  static Future<UpdateInfo> checkUpdates() async {
    final current = await NativeBridge.getAppVersion();
    final fallbackUrl = 'https://github.com/$_repo/releases/latest';
    try {
      final client = HttpClient();
      client.connectionTimeout = const Duration(seconds: 10);
      final req = await client.getUrl(Uri.parse('https://api.github.com/repos/$_repo/releases/latest'));
      req.headers.set('Accept', 'application/vnd.github.v3+json');
      req.headers.set('User-Agent', 'D-Deck-Android');
      final res = await req.close();
      if (res.statusCode != 200) {
        client.close();
        return UpdateInfo(
          available: false,
          currentVersion: current,
          latestVersion: current,
          releaseNotes: '',
          androidApkUrl: fallbackUrl,
          downloadUrl: fallbackUrl,
        );
      }

      final body = await res.transform(utf8.decoder).join();
      client.close();
      final data = jsonDecode(body) as Map<String, dynamic>;
      final latest = (data['tag_name'] ?? '').toString().replaceFirst(RegExp(r'^v'), '');
      final isNewer = compareSemver(latest, current) > 0;

      var apkUrl = '';
      final assets = data['assets'];
      if (assets is List) {
        for (final asset in assets) {
          if (asset is Map<String, dynamic>) {
            final name = (asset['name'] ?? '').toString().toLowerCase();
            if (name.endsWith('.apk')) {
              apkUrl = (asset['browser_download_url'] ?? '').toString();
              break;
            }
          }
        }
      }

      final htmlUrl = (data['html_url'] ?? fallbackUrl).toString();
      return UpdateInfo(
        available: isNewer,
        currentVersion: current,
        latestVersion: latest.isNotEmpty ? latest : current,
        releaseNotes: (data['body'] ?? 'Bug fixes and improvements.').toString(),
        androidApkUrl: apkUrl.isNotEmpty ? apkUrl : htmlUrl,
        downloadUrl: htmlUrl,
      );
    } catch (_) {
      return UpdateInfo(
        available: false,
        currentVersion: current,
        latestVersion: current,
        releaseNotes: '',
        androidApkUrl: fallbackUrl,
        downloadUrl: fallbackUrl,
      );
    }
  }
}
