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

  Future<void> _pickAudio() async {
    final chosen = await NativeBridge.pickCustomAudio();
    if (!mounted || chosen == null) return;
    final path = chosen['path'] ?? '';
    final name = chosen['name'] ?? 'Custom Audio';
    if (path.isEmpty) return;

    widget.onUpdateSettings(widget.data.settings.copyWith(
      notificationSound: 'custom',
      customSoundPath: path,
      customSoundName: name,
    ));
    setState(() => _statusMsg = 'Saved custom reminder audio: $name');
    await NativeBridge.playChime(
      preset: 'custom',
      volume: widget.data.settings.soundVolume,
      customPath: path,
    );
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
                padding: const EdgeInsets.fromLTRB(16, 6, 16, 28),
                children: [
                  if (_statusMsg.isNotEmpty)
                    Container(
                      margin: const EdgeInsets.only(bottom: 12),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: th.accent.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: th.accent),
                      ),
                      child: Text(_statusMsg, style: TextStyle(color: th.text, fontSize: 12.5, fontWeight: FontWeight.w600)),
                    ),

                  _sectionCard(
                    th,
                    'Themes',
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Super Productivity Inspired Themes', style: TextStyle(color: th.muted, fontSize: 12)),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: kDeckThemes.map((t) {
                            final active = t.key == s.theme;
                            return ChoiceChip(
                              selected: active,
                              selectedColor: t.accent,
                              backgroundColor: th.card,
                              side: BorderSide(color: active ? t.accent : th.border),
                              avatar: CircleAvatar(backgroundColor: t.bg, radius: 7),
                              label: Text(
                                t.name,
                                style: TextStyle(
                                  color: active ? t.accentText : th.text,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              onSelected: (_) => widget.onUpdateSettings(s.copyWith(theme: t.key)),
                            );
                          }).toList(),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 14),
                  _sectionCard(
                    th,
                    'D-Deck Alerts & Custom Audio',
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SwitchListTile.adaptive(
                          contentPadding: EdgeInsets.zero,
                          activeThumbColor: th.accent,
                          title: Text('Enable Task Reminders', style: TextStyle(color: th.text, fontSize: 14, fontWeight: FontWeight.w600)),
                          subtitle: Text('3-stage background alarms & snooze actions', style: TextStyle(color: th.muted, fontSize: 12)),
                          value: s.notificationsEnabled,
                          onChanged: (v) => widget.onUpdateSettings(s.copyWith(notificationsEnabled: v)),
                        ),
                        SwitchListTile.adaptive(
                          contentPadding: EdgeInsets.zero,
                          activeThumbColor: th.accent,
                          title: Text('Sound Chimes', style: TextStyle(color: th.text, fontSize: 14, fontWeight: FontWeight.w600)),
                          value: s.soundEnabled,
                          onChanged: (v) => widget.onUpdateSettings(s.copyWith(soundEnabled: v)),
                        ),
                        const SizedBox(height: 8),
                        Text('Audio Tone / File', style: TextStyle(color: th.muted, fontSize: 12)),
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            ('fluent', 'Fluent'),
                            ('crystal', 'Crystal'),
                            ('pulse', 'Pulse'),
                            ('custom', 'Custom File'),
                          ].map((p) {
                            final sel = s.notificationSound == p.$1;
                            return ChoiceChip(
                              selected: sel,
                              selectedColor: th.accent,
                              backgroundColor: th.card,
                              label: Text(
                                p.$2,
                                style: TextStyle(color: sel ? th.accentText : th.text, fontSize: 12, fontWeight: FontWeight.w600),
                              ),
                              onSelected: (_) async {
                                if (p.$1 == 'custom' && (s.customSoundPath == null || s.customSoundPath!.isEmpty)) {
                                  await _pickAudio();
                                  return;
                                }
                                widget.onUpdateSettings(s.copyWith(notificationSound: p.$1));
                                await NativeBridge.playChime(
                                  preset: p.$1,
                                  volume: s.soundVolume,
                                  customPath: s.customSoundPath,
                                );
                              },
                            );
                          }).toList(),
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: OutlinedButton.icon(
                                style: OutlinedButton.styleFrom(side: BorderSide(color: th.border)),
                                onPressed: _pickAudio,
                                icon: Icon(Icons.music_note_rounded, size: 17, color: th.accent),
                                label: Text(
                                  s.customSoundName?.isNotEmpty == true ? s.customSoundName! : 'Pick Any Audio File',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(color: th.text, fontSize: 12),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            FilledButton(
                              style: FilledButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
                              onPressed: () => NativeBridge.playChime(
                                preset: s.notificationSound,
                                volume: s.soundVolume,
                                customPath: s.customSoundPath,
                              ),
                              child: const Text('Test'),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Text('Volume ${s.soundVolume}%', style: TextStyle(color: th.muted, fontSize: 12)),
                            Expanded(
                              child: Slider(
                                value: s.soundVolume.toDouble(),
                                min: 0,
                                max: 100,
                                activeColor: th.accent,
                                onChanged: (v) => widget.onUpdateSettings(s.copyWith(soundVolume: v.round())),
                              ),
                            ),
                          ],
                        ),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text('Snooze Interval', style: TextStyle(color: th.text, fontSize: 13.5)),
                            DropdownButton<int>(
                              dropdownColor: th.surface,
                              value: [5, 10, 15, 30].contains(s.snoozeMinutes) ? s.snoozeMinutes : 10,
                              style: TextStyle(color: th.accent, fontWeight: FontWeight.w700),
                              items: [5, 10, 15, 30].map((m) => DropdownMenuItem(value: m, child: Text('$m min'))).toList(),
                              onChanged: (v) {
                                if (v != null) widget.onUpdateSettings(s.copyWith(snoozeMinutes: v));
                              },
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 14),
                  _sectionCard(
                    th,
                    'Android Home & Lock Screen Widget',
                    Column(
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: FilledButton.icon(
                                style: FilledButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
                                onPressed: () async {
                                  final ok = await NativeBridge.pinWidget();
                                  if (mounted) {
                                    setState(() => _statusMsg = ok
                                        ? 'Home screen widget prompt opened!'
                                        : 'Long-press Home Screen -> Widgets -> D-Deck.');
                                  }
                                },
                                icon: const Icon(Icons.widgets_outlined, size: 18),
                                label: const Text('Add Widget'),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: OutlinedButton(
                                style: OutlinedButton.styleFrom(side: BorderSide(color: th.border)),
                                onPressed: () async {
                                  await NativeBridge.requestPermissions();
                                  if (mounted) setState(() => _statusMsg = 'Notification & alarm permissions verified.');
                                },
                                child: Text('Grant Alarms', style: TextStyle(color: th.text)),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 14),
                  _sectionCard(
                    th,
                    'Offline JSON Backup',
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton.icon(
                            style: FilledButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
                            onPressed: () {
                              Clipboard.setData(ClipboardData(text: widget.data.toPrettyJson()));
                              setState(() => _statusMsg = 'Copied D-Deck JSON backup to clipboard!');
                            },
                            icon: const Icon(Icons.copy_all_rounded, size: 18),
                            label: const Text('Copy JSON'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(side: BorderSide(color: th.border)),
                            onPressed: _importJsonDialog,
                            icon: Icon(Icons.restore_rounded, size: 18, color: th.text),
                            label: Text('Restore JSON', style: TextStyle(color: th.text)),
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 14),
                  _sectionCard(
                    th,
                    'Updates & Studio',
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('D-Deck v${widget.appVersion} • 100% Offline', style: TextStyle(color: th.text, fontWeight: FontWeight.w700)),
                        const SizedBox(height: 4),
                        Text('Built by Code & Chaos • codeandchaos.dpdns.org', style: TextStyle(color: th.muted, fontSize: 12)),
                        const SizedBox(height: 12),
                        SizedBox(
                          width: double.infinity,
                          child: FilledButton.icon(
                            style: FilledButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
                            onPressed: _checking ? null : _checkUpdates,
                            icon: const Icon(Icons.system_update_rounded, size: 18),
                            label: Text(_checking ? 'Checking...' : 'Check for Updates'),
                          ),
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

  Widget _sectionCard(DeckThemeSpec th, String title, Widget child) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: th.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: th.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: TextStyle(color: th.text, fontSize: 15, fontWeight: FontWeight.w700)),
          const SizedBox(height: 10),
          child,
        ],
      ),
    );
  }
}
