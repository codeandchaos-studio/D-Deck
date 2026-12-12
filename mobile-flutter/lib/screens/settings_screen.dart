import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../models/deck_models.dart';
import '../services/native_bridge.dart';
import '../services/updater_service.dart';
import '../theme/deck_themes.dart';
import '../widgets/update_dialog.dart';

class SettingsScreen extends StatefulWidget {
  final DeckData data;
  final String appVersion;
  final void Function(AppSettings nextSettings) onUpdateSettings;
  final void Function(DeckData restored) onRestoreData;

  const SettingsScreen({
    super.key,
    required this.data,
    required this.appVersion,
    required this.onUpdateSettings,
    required this.onRestoreData,
  });

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  late TextEditingController _nameCtrl;
  String _statusMsg = '';
  bool _checking = false;

  @override
  void initState() {
    super.initState();
    _nameCtrl = TextEditingController(text: widget.data.settings.displayName);
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  Future<void> _checkUpdates() async {
    setState(() {
      _checking = true;
      _statusMsg = 'Checking GitHub releases...';
    });
    final info = await UpdaterService.checkUpdates();
    if (!mounted) return;
    setState(() => _checking = false);

    if (info.available) {
      setState(() => _statusMsg = 'D-Deck v${info.latestVersion} is ready!');
      showDialog<void>(
        context: context,
        builder: (_) => UpdateDialog(
          updateInfo: info,
          theme: themeByKey(widget.data.settings.theme),
        ),
      );
    } else {
      setState(() => _statusMsg = 'You are on the latest version (v${widget.appVersion}).');
    }
  }

  Future<void> _importJsonDialog() async {
    final ctrl = TextEditingController();
    final th = themeByKey(widget.data.settings.theme);
    await showDialog<void>(
      context: context,
      builder: (_) => AlertDialog(
        backgroundColor: th.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: BorderSide(color: th.border),
        ),
        title: Text('Restore JSON Backup', style: TextStyle(color: th.text, fontWeight: FontWeight.w700)),
        content: TextField(
          controller: ctrl,
          maxLines: 6,
          style: TextStyle(color: th.text, fontSize: 12),
          decoration: InputDecoration(
            hintText: 'Paste exported D-Deck JSON here...',
            hintStyle: TextStyle(color: th.muted),
            filled: true,
            fillColor: th.card,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text('Cancel', style: TextStyle(color: th.muted)),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
            onPressed: () {
              try {
                final imported = DeckData.fromJsonString(ctrl.text);
                widget.onRestoreData(imported);
                Navigator.pop(context);
                setState(() => _statusMsg = 'Restored ${imported.tasks.length} tasks & ${imported.notes.length} notes.');
              } catch (_) {
                setState(() => _statusMsg = 'Invalid JSON backup.');
              }
            },
            child: const Text('Restore'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.data.settings;
    final th = themeByKey(s.theme);

    return Scaffold(
      backgroundColor: th.bg,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
              child: Row(
                children: [
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    style: IconButton.styleFrom(
                      backgroundColor: th.surface,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    icon: Icon(Icons.arrow_back_ios_new_rounded, size: 18, color: th.text),
                  ),
                  const SizedBox(width: 12),
                  Text('D-Deck Settings', style: TextStyle(color: th.text, fontSize: 18, fontWeight: FontWeight.w700)),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  if (_statusMsg.isNotEmpty)
                    Container(
                      margin: const EdgeInsets.only(bottom: 14),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: th.accent.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: th.accent),
                      ),
                      child: Text(_statusMsg, style: TextStyle(color: th.text, fontSize: 12.5, fontWeight: FontWeight.w600)),
                    ),

                  _SectionCard(
                    theme: th,
                    title: 'Your Greeting Name',
                    child: Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _nameCtrl,
                            style: TextStyle(color: th.text, fontSize: 14),
                            decoration: InputDecoration(
                              hintText: 'Your name',
                              filled: true,
                              fillColor: th.bg,
                              isDense: true,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                                borderSide: BorderSide(color: th.border),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        FilledButton(
                          style: FilledButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
                          onPressed: () {
                            final name = _nameCtrl.text.trim().isEmpty ? 'Creator' : _nameCtrl.text.trim();
                            widget.onUpdateSettings(s.copyWith(displayName: name));
                            setState(() => _statusMsg = 'Greeting updated!');
                          },
                          child: const Text('Save'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  _SectionCard(
                    theme: th,
                    title: 'App & Widget Themes',
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: kDeckThemes.map((item) {
                        final active = item.key == s.theme;
                        return ChoiceChip(
                          label: Text(item.name),
                          selected: active,
                          selectedColor: item.accent,
                          backgroundColor: th.bg,
                          side: BorderSide(color: active ? item.accent : th.border),
                          labelStyle: TextStyle(
                            color: active ? item.accentText : th.text,
                            fontWeight: FontWeight.w600,
                            fontSize: 12,
                          ),
                          onSelected: (_) => widget.onUpdateSettings(s.copyWith(theme: item.key)),
                        );
                      }).toList(),
                    ),
                  ),
                  const SizedBox(height: 14),

                  _SectionCard(
                    theme: th,
                    title: 'Home & Lock Screen Widget + Alarms',
                    child: Wrap(
                      spacing: 10,
                      runSpacing: 10,
                      children: [
                        FilledButton.icon(
                          style: FilledButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
                          onPressed: () async {
                            await NativeBridge.requestPermissions();
                            final pinned = await NativeBridge.pinWidget();
                            setState(() {
                              _statusMsg = pinned
                                  ? 'Widget prompt opened! Confirm to place on Home/Lock screen.'
                                  : 'Long-press your Home Screen → Widgets → D-Deck.';
                            });
                          },
                          icon: const Icon(Icons.widgets_outlined, size: 18),
                          label: const Text('Add Home Widget'),
                        ),
                        OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            foregroundColor: th.text,
                            side: BorderSide(color: th.border),
                          ),
                          onPressed: () async {
                            final ok = await NativeBridge.requestPermissions();
                            setState(() {
                              _statusMsg = ok
                                  ? 'Notification & Exact Alarm permissions active!'
                                  : 'Enable Alarms & Reminders in Android Settings.';
                            });
                          },
                          icon: const Icon(Icons.notifications_active_outlined, size: 18),
                          label: const Text('Alarm Permissions'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  _SectionCard(
                    theme: th,
                    title: 'JSON Backup & Updates',
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 10,
                          runSpacing: 10,
                          children: [
                            OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(foregroundColor: th.text, side: BorderSide(color: th.border)),
                              onPressed: () async {
                                await Clipboard.setData(ClipboardData(text: widget.data.toPrettyJson()));
                                setState(() => _statusMsg = 'Full JSON backup copied to clipboard!');
                              },
                              icon: const Icon(Icons.copy_rounded, size: 17),
                              label: const Text('Copy JSON Backup'),
                            ),
                            OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(foregroundColor: th.text, side: BorderSide(color: th.border)),
                              onPressed: _importJsonDialog,
                              icon: const Icon(Icons.restore_rounded, size: 17),
                              label: const Text('Restore JSON'),
                            ),
                            FilledButton.icon(
                              style: FilledButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
                              onPressed: _checking ? null : _checkUpdates,
                              icon: const Icon(Icons.system_update_rounded, size: 17),
                              label: Text(_checking ? 'Checking...' : 'Check Updates (v${widget.appVersion})'),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        Divider(color: th.border),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            ClipRRect(
                              borderRadius: BorderRadius.circular(10),
                              child: Image.asset('assets/icon.png', width: 34, height: 34),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text('D-Deck v${widget.appVersion}', style: TextStyle(color: th.text, fontWeight: FontWeight.w700)),
                                  Text('Built by Code & Chaos • 100% Offline', style: TextStyle(color: th.muted, fontSize: 12)),
                                ],
                              ),
                            ),
                            TextButton(
                              onPressed: () => NativeBridge.openUrl('https://codeandchaos.dpdns.org/'),
                              child: Text('Website', style: TextStyle(color: th.accent, fontWeight: FontWeight.w700)),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  final DeckThemeSpec theme;
  final String title;
  final Widget child;

  const _SectionCard({
    required this.theme,
    required this.title,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: theme.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: theme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: TextStyle(color: theme.text, fontSize: 14, fontWeight: FontWeight.w700)),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}
