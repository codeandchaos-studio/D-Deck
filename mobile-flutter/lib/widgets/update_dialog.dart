import 'package:flutter/material.dart';
import '../models/deck_models.dart';
import '../services/native_bridge.dart';
import '../theme/deck_themes.dart';

class UpdateDialog extends StatefulWidget {
  final UpdateInfo updateInfo;
  final DeckThemeSpec theme;

  const UpdateDialog({
    super.key,
    required this.updateInfo,
    required this.theme,
  });

  @override
  State<UpdateDialog> createState() => _UpdateDialogState();
}

class _UpdateDialogState extends State<UpdateDialog> {
  String _stage = 'prompt'; // prompt | downloading | ready | permission | error
  int _percent = 0;
  String _dlMb = '0.0';
  String _totalMb = '16.0';
  String _message = '';

  @override
  void initState() {
    super.initState();
    NativeBridge.registerCallbacks(
      onDataChanged: () {},
      onQuickAdd: () {},
      onUpdateEvent: _handleUpdateEvent,
    );
  }

  void _handleUpdateEvent(Map<String, dynamic> ev) {
    if (!mounted) return;
    final st = (ev['stage'] ?? '').toString();
    setState(() {
      if (st == 'downloading') {
        _stage = 'downloading';
        _percent = (ev['percent'] is num) ? (ev['percent'] as num).toInt() : 0;
        _dlMb = (ev['downloadedMb'] ?? '0.0').toString();
        _totalMb = (ev['totalMb'] ?? '16.0').toString();
      } else if (st == 'ready') {
        _stage = 'ready';
        _percent = 100;
        _dlMb = (ev['downloadedMb'] ?? _totalMb).toString();
        _totalMb = (ev['totalMb'] ?? _totalMb).toString();
      } else if (st == 'permission') {
        _stage = 'permission';
        _message = (ev['message'] ?? '').toString();
      } else if (st == 'error') {
        _stage = 'error';
        _message = (ev['message'] ?? 'Update download failed.').toString();
      }
    });
  }

  Future<void> _startDownload() async {
    setState(() {
      _stage = 'downloading';
      _percent = 2;
      _message = '';
    });
    final ok = await NativeBridge.downloadUpdateApk(widget.updateInfo.androidApkUrl);
    if (!ok && mounted) {
      setState(() {
        _stage = 'error';
        _message = 'Could not start download.';
      });
    }
  }

  Future<void> _installNow() async {
    await NativeBridge.installDownloadedApk();
  }

  @override
  Widget build(BuildContext context) {
    final th = widget.theme;
    return Dialog(
      backgroundColor: th.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(22),
        side: BorderSide(color: th.border),
      ),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: Image.asset('assets/icon.png', width: 38, height: 38),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'D-Deck Update v${widget.updateInfo.latestVersion}',
                        style: TextStyle(
                          color: th.text,
                          fontWeight: FontWeight.w700,
                          fontSize: 15,
                        ),
                      ),
                      Text(
                        'Code & Chaos • Current: v${widget.updateInfo.currentVersion}',
                        style: TextStyle(color: th.muted, fontSize: 12),
                      ),
                    ],
                  ),
                ),
                if (_stage != 'downloading')
                  IconButton(
                    icon: Icon(Icons.close, color: th.muted, size: 20),
                    onPressed: () => Navigator.pop(context),
                  ),
              ],
            ),
            const SizedBox(height: 14),
            Container(
              width: double.infinity,
              constraints: const BoxConstraints(maxHeight: 150),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: th.card,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: th.border),
              ),
              child: SingleChildScrollView(
                child: Text(
                  widget.updateInfo.releaseNotes,
                  style: TextStyle(color: th.text.withValues(alpha: 0.88), fontSize: 12.5, height: 1.45),
                ),
              ),
            ),
            const SizedBox(height: 14),
            if (_stage == 'downloading')
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: th.card,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: th.accent),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Downloading APK...', style: TextStyle(color: th.text, fontSize: 12, fontWeight: FontWeight.w600)),
                        Text('$_percent%', style: TextStyle(color: th.accent, fontSize: 12, fontWeight: FontWeight.w700)),
                      ],
                    ),
                    const SizedBox(height: 8),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(99),
                      child: LinearProgressIndicator(
                        value: _percent / 100.0,
                        minHeight: 7,
                        backgroundColor: Colors.black26,
                        valueColor: AlwaysStoppedAnimation(th.accent),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text('$_dlMb MB / $_totalMb MB', style: TextStyle(color: th.muted, fontSize: 11)),
                  ],
                ),
              ),
            if (_stage == 'ready' || _stage == 'permission')
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: (_stage == 'permission' ? Colors.amber : const Color(0xFF10B981)).withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: _stage == 'permission' ? Colors.amber : const Color(0xFF34D399),
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _stage == 'permission'
                          ? 'One-time permission needed'
                          : 'APK downloaded & ready!',
                      style: TextStyle(
                        color: th.text,
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      _stage == 'permission' && _message.isNotEmpty
                          ? _message
                          : 'Tap Install Now below to update seamlessly.',
                      style: TextStyle(color: th.muted, fontSize: 12),
                    ),
                  ],
                ),
              ),
            if (_stage == 'error')
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFCF6679).withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFFCF6679)),
                ),
                child: Text(
                  _message.isNotEmpty ? _message : 'Unable to download update.',
                  style: TextStyle(color: th.text, fontSize: 12),
                ),
              ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                if (_stage != 'downloading')
                  TextButton(
                    onPressed: () => Navigator.pop(context),
                    child: Text('Later', style: TextStyle(color: th.muted)),
                  ),
                const SizedBox(width: 8),
                if (_stage == 'ready' || _stage == 'permission')
                  FilledButton.icon(
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFF34D399),
                      foregroundColor: const Color(0xFF09090B),
                    ),
                    onPressed: _installNow,
                    icon: const Icon(Icons.system_update, size: 18),
                    label: const Text('Install Now', style: TextStyle(fontWeight: FontWeight.w700)),
                  )
                else if (_stage == 'downloading')
                  FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor: th.accent.withValues(alpha: 0.6),
                      foregroundColor: th.accentText,
                    ),
                    onPressed: null,
                    child: Text('Downloading ($_percent%)'),
                  )
                else
                  FilledButton.icon(
                    style: FilledButton.styleFrom(
                      backgroundColor: th.accent,
                      foregroundColor: th.accentText,
                    ),
                    onPressed: _startDownload,
                    icon: const Icon(Icons.download_rounded, size: 18),
                    label: const Text('Download Now', style: TextStyle(fontWeight: FontWeight.w700)),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
