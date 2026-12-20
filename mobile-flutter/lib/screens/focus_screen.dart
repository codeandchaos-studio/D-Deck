import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../models/deck_models.dart';
import '../services/native_bridge.dart';
import '../theme/deck_themes.dart';

class FocusView extends StatefulWidget {
  final DeckThemeSpec theme;
  final AppSettings settings;
  final List<TaskItem> tasks;
  final String? activeTaskId;
  final void Function(String? taskId) onSelectTask;
  final void Function(String taskId, int deltaMs) onLogTime;

  const FocusView({
    super.key,
    required this.theme,
    required this.settings,
    required this.tasks,
    required this.activeTaskId,
    required this.onSelectTask,
    required this.onLogTime,
  });

  @override
  State<FocusView> createState() => _FocusViewState();
}

class _FocusViewState extends State<FocusView> {
  String _mode = 'pomodoro'; // pomodoro | countdown | flowtime
  bool _isBreak = false;
  bool _running = false;
  int _countdownMin = 25;
  int _remainingSec = 1500;
  int _elapsedSec = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _remainingSec = widget.settings.pomodoroWorkMin * 60;
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _toggleRun() {
    if (_running) {
      _timer?.cancel();
      setState(() => _running = false);
      return;
    }

    setState(() => _running = true);
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      if (_mode == 'flowtime') {
        setState(() => _elapsedSec++);
        if (widget.activeTaskId != null) {
          widget.onLogTime(widget.activeTaskId!, 1000);
        }
        return;
      }

      if (!_isBreak && widget.activeTaskId != null) {
        widget.onLogTime(widget.activeTaskId!, 1000);
      }

      if (_remainingSec <= 1) {
        if (widget.settings.soundEnabled) {
          NativeBridge.playChime(
            preset: widget.settings.notificationSound,
            volume: widget.settings.soundVolume,
            customPath: widget.settings.customSoundPath,
          );
        }
        if (_mode == 'pomodoro') {
          setState(() {
            _isBreak = !_isBreak;
            if (!_isBreak) _running = false;
            _remainingSec = (_isBreak
                    ? widget.settings.pomodoroBreakMin
                    : widget.settings.pomodoroWorkMin) *
                60;
          });
          if (!_running) _timer?.cancel();
        } else {
          _timer?.cancel();
          setState(() {
            _running = false;
            _remainingSec = _countdownMin * 60;
          });
        }
      } else {
        setState(() => _remainingSec--);
      }
    });
  }

  void _reset() {
    _timer?.cancel();
    setState(() {
      _running = false;
      _elapsedSec = 0;
      _remainingSec = _mode == 'pomodoro'
          ? (_isBreak ? widget.settings.pomodoroBreakMin : widget.settings.pomodoroWorkMin) * 60
          : _countdownMin * 60;
    });
  }

  @override
  Widget build(BuildContext context) {
    final th = widget.theme;
    final pending = widget.tasks.where((t) => !t.completed).toList();
    final totalTarget = _mode == 'pomodoro'
        ? (_isBreak ? widget.settings.pomodoroBreakMin : widget.settings.pomodoroWorkMin) * 60
        : _mode == 'countdown'
            ? _countdownMin * 60
            : 3600;
    final displaySec = _mode == 'flowtime' ? _elapsedSec : _remainingSec;
    final mm = (displaySec ~/ 60).toString().padLeft(2, '0');
    final ss = (displaySec % 60).toString().padLeft(2, '0');
    final progress = _mode == 'flowtime'
        ? (_elapsedSec % 3600) / 3600.0
        : (1.0 - _remainingSec / math.max(1, totalTarget)).clamp(0.0, 1.0);
    final ringColor = _isBreak ? const Color(0xFF4CAF50) : th.accent;

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 100),
      child: Column(
        children: [
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: th.surface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: th.border),
            ),
            child: Row(
              children: ['pomodoro', 'countdown', 'flowtime'].map((m) {
                final sel = _mode == m;
                return Expanded(
                  child: GestureDetector(
                    onTap: () {
                      _timer?.cancel();
                      setState(() {
                        _running = false;
                        _mode = m;
                        _isBreak = false;
                        _elapsedSec = 0;
                        _remainingSec = m == 'pomodoro'
                            ? widget.settings.pomodoroWorkMin * 60
                            : _countdownMin * 60;
                      });
                    },
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      decoration: BoxDecoration(
                        color: sel ? th.accent : Colors.transparent,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        m[0].toUpperCase() + m.substring(1),
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: sel ? th.accentText : th.muted,
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 28),
          SizedBox(
            width: 228,
            height: 228,
            child: Stack(
              alignment: Alignment.center,
              children: [
                CustomPaint(
                  size: const Size(228, 228),
                  painter: _RingPainter(
                    progress: progress,
                    trackColor: th.border,
                    ringColor: ringColor,
                  ),
                ),
                Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      '$mm:$ss',
                      style: TextStyle(
                        color: th.text,
                        fontSize: 44,
                        fontWeight: FontWeight.w800,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      _mode == 'flowtime'
                          ? 'Flowtime Session'
                          : _isBreak
                              ? 'Break (${widget.settings.pomodoroBreakMin}m)'
                              : 'Focus (${_mode == 'pomodoro' ? widget.settings.pomodoroWorkMin : _countdownMin}m)',
                      style: TextStyle(color: th.muted, fontSize: 12.5),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          if (_mode == 'countdown' && !_running)
            Wrap(
              spacing: 8,
              children: [15, 25, 45, 60].map((m) {
                final sel = _countdownMin == m;
                return ChoiceChip(
                  label: Text('${m}m'),
                  selected: sel,
                  selectedColor: th.accent,
                  backgroundColor: th.card,
                  labelStyle: TextStyle(
                    color: sel ? th.accentText : th.text,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                  onSelected: (_) => setState(() {
                    _countdownMin = m;
                    _remainingSec = m * 60;
                  }),
                );
              }).toList(),
            ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            decoration: BoxDecoration(
              color: th.card,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: th.border),
            ),
            child: DropdownButtonHideUnderline(
              child: DropdownButton<String?>(
                isExpanded: true,
                dropdownColor: th.surface,
                value: pending.any((t) => t.id == widget.activeTaskId) ? widget.activeTaskId : null,
                hint: Text('Link a task to log time...', style: TextStyle(color: th.muted, fontSize: 13)),
                items: [
                  DropdownMenuItem<String?>(
                    value: null,
                    child: Text('Free focus (no task)', style: TextStyle(color: th.muted, fontSize: 13)),
                  ),
                  ...pending.map((t) => DropdownMenuItem<String?>(
                        value: t.id,
                        child: Text(
                          t.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(color: th.text, fontSize: 13),
                        ),
                      )),
                ],
                onChanged: widget.onSelectTask,
              ),
            ),
          ),
          const SizedBox(height: 22),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              IconButton.filledTonal(
                onPressed: _reset,
                style: IconButton.styleFrom(backgroundColor: th.card),
                icon: Icon(Icons.refresh_rounded, color: th.text),
              ),
              const SizedBox(width: 16),
              FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: ringColor,
                  foregroundColor: _isBreak ? Colors.white : th.accentText,
                  padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 14),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(30)),
                ),
                onPressed: _toggleRun,
                icon: Icon(_running ? Icons.pause_rounded : Icons.play_arrow_rounded),
                label: Text(_running ? 'Pause' : 'Start Focus', style: const TextStyle(fontWeight: FontWeight.w700)),
              ),
              if (_mode == 'pomodoro') ...[
                const SizedBox(width: 16),
                IconButton.filledTonal(
                  onPressed: () {
                    _timer?.cancel();
                    setState(() {
                      _running = false;
                      _isBreak = !_isBreak;
                      _remainingSec = (_isBreak
                              ? widget.settings.pomodoroBreakMin
                              : widget.settings.pomodoroWorkMin) *
                          60;
                    });
                  },
                  style: IconButton.styleFrom(backgroundColor: th.card),
                  icon: Icon(Icons.skip_next_rounded, color: th.text),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  final double progress;
  final Color trackColor;
  final Color ringColor;

  _RingPainter({required this.progress, required this.trackColor, required this.ringColor});

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.width / 2 - 10;
    final trackPaint = Paint()
      ..color = trackColor
      ..strokeWidth = 9
      ..style = PaintingStyle.stroke;
    final ringPaint = Paint()
      ..color = ringColor
      ..strokeWidth = 9
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;

    canvas.drawCircle(center, radius, trackPaint);
    canvas.drawArc(
      Rect.fromCircle(center: center, radius: radius),
      -math.pi / 2,
      math.pi * 2 * progress,
      false,
      ringPaint,
    );
  }

  @override
  bool shouldRepaint(covariant _RingPainter old) =>
      old.progress != progress || old.ringColor != ringColor || old.trackColor != trackColor;
}
