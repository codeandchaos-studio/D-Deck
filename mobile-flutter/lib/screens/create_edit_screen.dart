import 'package:flutter/material.dart';
import '../models/deck_models.dart';
import '../theme/deck_themes.dart';

class CreateEditResult {
  final TaskItem? task;
  final NoteItem? note;
  final bool deleted;
  const CreateEditResult({this.task, this.note, this.deleted = false});
}

class CreateEditScreen extends StatefulWidget {
  final DeckThemeSpec theme;
  final List<TaskList> lists;
  final String defaultListId;
  final int initialTab; // 0 = task, 1 = note
  final TaskItem? existingTask;
  final NoteItem? existingNote;

  const CreateEditScreen({
    super.key,
    required this.theme,
    required this.lists,
    required this.defaultListId,
    this.initialTab = 0,
    this.existingTask,
    this.existingNote,
  });

  @override
  State<CreateEditScreen> createState() => _CreateEditScreenState();
}

class _CreateEditScreenState extends State<CreateEditScreen> {
  late int _tabIndex;
  late TextEditingController _taskCtrl;
  late TextEditingController _noteCtrl;
  late String _selectedListId;
  DateTime? _dueDate;
  TimeOfDay? _dueTime;
  bool _pinned = false;
  int _noteColorIndex = 0;

  bool get _isEditing =>
      widget.existingTask != null || widget.existingNote != null;

  @override
  void initState() {
    super.initState();
    if (widget.existingNote != null) {
      _tabIndex = 1;
    } else if (widget.existingTask != null) {
      _tabIndex = 0;
    } else {
      _tabIndex = widget.initialTab;
    }

    _taskCtrl = TextEditingController(text: widget.existingTask?.title ?? '');
    _noteCtrl = TextEditingController(text: widget.existingNote?.content ?? '');
    _selectedListId = widget.existingTask?.listId ??
        (widget.lists.any((l) => l.id == widget.defaultListId)
            ? widget.defaultListId
            : widget.lists.first.id);
    _pinned = widget.existingTask?.pinned ?? false;
    _noteColorIndex = widget.existingNote?.colorIndex ?? 0;

    if (widget.existingTask?.dueDate != null) {
      _dueDate = DateTime.tryParse(widget.existingTask!.dueDate!);
    }
    if (widget.existingTask?.dueTime != null) {
      final parts = widget.existingTask!.dueTime!.split(':');
      if (parts.length == 2) {
        final h = int.tryParse(parts[0]);
        final m = int.tryParse(parts[1]);
        if (h != null && m != null) {
          _dueTime = TimeOfDay(hour: h, minute: m);
        }
      }
    }
  }

  @override
  void dispose() {
    _taskCtrl.dispose();
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _dueDate ?? now,
      firstDate: DateTime(now.year - 1),
      lastDate: DateTime(now.year + 5),
    );
    if (picked != null) {
      setState(() => _dueDate = picked);
    }
  }

  Future<void> _pickTime() async {
    final picked = await showTimePicker(
      context: context,
      initialTime: _dueTime ?? TimeOfDay.now(),
    );
    if (picked != null) {
      setState(() {
        _dueTime = picked;
        _dueDate ??= DateTime.now();
      });
    }
  }

  void _confirmDelete() {
    final th = widget.theme;
    showDialog<void>(
      context: context,
      builder: (_) => AlertDialog(
        backgroundColor: th.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: BorderSide(color: th.border),
        ),
        title: Text(
          widget.existingNote != null ? 'Delete Note' : 'Delete Task',
          style: TextStyle(color: th.text, fontWeight: FontWeight.w700),
        ),
        content: Text(
          'This action can still be undone for 5 seconds on the home screen.',
          style: TextStyle(color: th.muted, fontSize: 13),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text('Cancel', style: TextStyle(color: th.muted)),
          ),
          TextButton(
            onPressed: () {
              Navigator.pop(context);
              Navigator.pop(
                context,
                CreateEditResult(
                  task: widget.existingTask,
                  note: widget.existingNote,
                  deleted: true,
                ),
              );
            },
            child: const Text('Delete', style: TextStyle(color: Color(0xFFCF6679), fontWeight: FontWeight.w700)),
          ),
        ],
      ),
    );
  }

  void _saveTask() {
    final title = _taskCtrl.text.trim();
    if (title.isEmpty) return;

    final String? dateStr =
        _dueDate != null ? formatLocalDate(_dueDate!) : (_dueTime != null ? formatLocalDate(DateTime.now()) : null);
    final String? timeStr = _dueTime != null
        ? '${_dueTime!.hour.toString().padLeft(2, '0')}:${_dueTime!.minute.toString().padLeft(2, '0')}'
        : null;
    final hasSchedule = dateStr != null || timeStr != null;

    final task = widget.existingTask != null
        ? widget.existingTask!.copyWith(
            listId: _selectedListId,
            title: title,
            pinned: _pinned,
            dueDate: dateStr,
            dueTime: timeStr,
            clearSchedule: !hasSchedule,
            reminderEnabled: hasSchedule,
          )
        : TaskItem(
            id: 'task-${DateTime.now().millisecondsSinceEpoch}',
            listId: _selectedListId,
            title: title,
            pinned: _pinned,
            createdAt: DateTime.now().toIso8601String(),
            dueDate: dateStr,
            dueTime: timeStr,
            reminderEnabled: hasSchedule,
          );

    Navigator.pop(context, CreateEditResult(task: task));
  }

  void _saveNote() {
    final content = _noteCtrl.text.trim();
    if (content.isEmpty) return;

    final note = widget.existingNote != null
        ? widget.existingNote!.copyWith(content: content, colorIndex: _noteColorIndex)
        : NoteItem(
            id: 'note-${DateTime.now().millisecondsSinceEpoch}',
            content: content,
            colorIndex: _noteColorIndex,
            createdAt: DateTime.now().toIso8601String(),
          );

    Navigator.pop(context, CreateEditResult(note: note));
  }

  @override
  Widget build(BuildContext context) {
    final th = widget.theme;
    final smartTime = _dueTime == null ? detectOptionalTime(_taskCtrl.text) : null;

    return Scaffold(
      backgroundColor: th.bg,
      body: Container(
        decoration: BoxDecoration(
          gradient: RadialGradient(
            center: const Alignment(-0.75, -0.85),
            radius: 1.1,
            colors: [th.glowTop, th.bg],
          ),
        ),
        child: SafeArea(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Top Bar
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    IconButton(
                      onPressed: () => Navigator.pop(context),
                      style: IconButton.styleFrom(
                        backgroundColor: th.surface,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      icon: Icon(Icons.arrow_back_ios_new_rounded, size: 18, color: th.text),
                    ),
                    Text(
                      _isEditing ? 'Update' : 'Create',
                      style: TextStyle(color: th.text, fontSize: 18, fontWeight: FontWeight.w700),
                    ),
                    if (_isEditing)
                      IconButton(
                        onPressed: _confirmDelete,
                        style: IconButton.styleFrom(
                          backgroundColor: th.surface,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                        ),
                        icon: const Icon(Icons.delete_outline_rounded, color: Color(0xFFCF6679)),
                      )
                    else
                      const SizedBox(width: 44),
                  ],
                ),
              ),

              if (!_isEditing)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
                  child: Container(
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                      color: th.surface,
                      borderRadius: BorderRadius.circular(30),
                      border: Border.all(color: th.border),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: ['TASK', 'NOTE'].asMap().entries.map((e) {
                        final selected = _tabIndex == e.key;
                        return GestureDetector(
                          onTap: () => setState(() => _tabIndex = e.key),
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 180),
                            padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 9),
                            decoration: BoxDecoration(
                              color: selected ? th.muted.withValues(alpha: 0.25) : Colors.transparent,
                              borderRadius: BorderRadius.circular(24),
                            ),
                            child: Text(
                              e.value,
                              style: TextStyle(
                                color: selected ? th.text : th.muted,
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 0.7,
                              ),
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                ),

              Expanded(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(20),
                  child: _tabIndex == 0
                      ? Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Title', style: TextStyle(color: th.muted, fontSize: 13, fontWeight: FontWeight.w600)),
                            const SizedBox(height: 8),
                            TextField(
                              controller: _taskCtrl,
                              autofocus: !_isEditing,
                              onChanged: (_) => setState(() {}),
                              style: TextStyle(color: th.text, fontSize: 15),
                              decoration: InputDecoration(
                                hintText: 'e.g. Interstellar, Go to Gym 18:00...',
                                hintStyle: TextStyle(color: th.muted.withValues(alpha: 0.6)),
                                filled: true,
                                fillColor: th.card,
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(16),
                                  borderSide: BorderSide(color: th.border),
                                ),
                                enabledBorder: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(16),
                                  borderSide: BorderSide(color: th.border),
                                ),
                                focusedBorder: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(16),
                                  borderSide: BorderSide(color: th.accent, width: 1.5),
                                ),
                              ),
                            ),
                            if (smartTime != null) ...[
                              const SizedBox(height: 10),
                              ActionChip(
                                avatar: Icon(Icons.alarm_add, size: 16, color: th.accent),
                                backgroundColor: th.card,
                                side: BorderSide(color: th.accent),
                                label: Text(
                                  'Attach reminder at $smartTime',
                                  style: TextStyle(color: th.accent, fontWeight: FontWeight.w600, fontSize: 12),
                                ),
                                onPressed: () {
                                  final parts = smartTime.split(':');
                                  setState(() {
                                    _dueDate ??= DateTime.now();
                                    _dueTime = TimeOfDay(
                                      hour: int.parse(parts[0]),
                                      minute: int.parse(parts[1]),
                                    );
                                  });
                                },
                              ),
                            ],
                            const SizedBox(height: 20),
                            Text('List', style: TextStyle(color: th.muted, fontSize: 13, fontWeight: FontWeight.w600)),
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: widget.lists.map((l) {
                                final sel = l.id == _selectedListId;
                                return ChoiceChip(
                                  label: Text('${l.icon} ${l.name}'),
                                  selected: sel,
                                  selectedColor: th.accent,
                                  backgroundColor: th.card,
                                  side: BorderSide(color: sel ? th.accent : th.border),
                                  labelStyle: TextStyle(
                                    color: sel ? th.accentText : th.text,
                                    fontWeight: FontWeight.w600,
                                    fontSize: 12.5,
                                  ),
                                  onSelected: (_) => setState(() => _selectedListId = l.id),
                                );
                              }).toList(),
                            ),
                            const SizedBox(height: 20),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  'Reminder Date & Time (optional)',
                                  style: TextStyle(color: th.muted, fontSize: 13, fontWeight: FontWeight.w600),
                                ),
                                if (_dueDate != null || _dueTime != null)
                                  TextButton(
                                    onPressed: () => setState(() {
                                      _dueDate = null;
                                      _dueTime = null;
                                    }),
                                    child: Text('Clear', style: TextStyle(color: th.accent, fontSize: 12)),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                Expanded(
                                  child: InkWell(
                                    onTap: _pickDate,
                                    borderRadius: BorderRadius.circular(16),
                                    child: Container(
                                      padding: const EdgeInsets.all(14),
                                      decoration: BoxDecoration(
                                        color: th.card,
                                        borderRadius: BorderRadius.circular(16),
                                        border: Border.all(color: th.border),
                                      ),
                                      child: Row(
                                        children: [
                                          Container(
                                            padding: const EdgeInsets.all(8),
                                            decoration: BoxDecoration(
                                              color: th.accent,
                                              borderRadius: BorderRadius.circular(10),
                                            ),
                                            child: Icon(Icons.calendar_today_rounded, size: 16, color: th.accentText),
                                          ),
                                          const SizedBox(width: 10),
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text('DATE', style: TextStyle(color: th.muted, fontSize: 10, fontWeight: FontWeight.w700)),
                                                Text(
                                                  _dueDate != null ? formatLocalDate(_dueDate!) : 'No date',
                                                  style: TextStyle(color: th.text, fontSize: 13, fontWeight: FontWeight.w600),
                                                ),
                                              ],
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: InkWell(
                                    onTap: _pickTime,
                                    borderRadius: BorderRadius.circular(16),
                                    child: Container(
                                      padding: const EdgeInsets.all(14),
                                      decoration: BoxDecoration(
                                        color: th.card,
                                        borderRadius: BorderRadius.circular(16),
                                        border: Border.all(color: th.border),
                                      ),
                                      child: Row(
                                        children: [
                                          Container(
                                            padding: const EdgeInsets.all(8),
                                            decoration: BoxDecoration(
                                              color: th.accent,
                                              borderRadius: BorderRadius.circular(10),
                                            ),
                                            child: Icon(Icons.access_time_rounded, size: 16, color: th.accentText),
                                          ),
                                          const SizedBox(width: 10),
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text('TIME', style: TextStyle(color: th.muted, fontSize: 10, fontWeight: FontWeight.w700)),
                                                Text(
                                                  _dueTime != null ? _dueTime!.format(context) : 'No time',
                                                  style: TextStyle(color: th.text, fontSize: 13, fontWeight: FontWeight.w600),
                                                ),
                                              ],
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 16),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                              decoration: BoxDecoration(
                                color: th.card,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(color: th.border),
                              ),
                              child: SwitchListTile(
                                contentPadding: EdgeInsets.zero,
                                activeThumbColor: th.accent,
                                title: Text('Pin to Top (★)', style: TextStyle(color: th.text, fontSize: 14, fontWeight: FontWeight.w600)),
                                subtitle: Text('Shows at top of list & Home Widget', style: TextStyle(color: th.muted, fontSize: 12)),
                                value: _pinned,
                                onChanged: (v) => setState(() => _pinned = v),
                              ),
                            ),
                            const SizedBox(height: 24),
                            SizedBox(
                              width: double.infinity,
                              height: 52,
                              child: FilledButton(
                                style: FilledButton.styleFrom(
                                  backgroundColor: th.accent,
                                  foregroundColor: th.accentText,
                                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                                ),
                                onPressed: _saveTask,
                                child: Text(
                                  _isEditing ? 'Update Task' : 'Create Task',
                                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                                ),
                              ),
                            ),
                          ],
                        )
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Note Card Color', style: TextStyle(color: th.muted, fontSize: 13, fontWeight: FontWeight.w600)),
                            const SizedBox(height: 10),
                            Row(
                              children: List.generate(kNoteCardPalette.length, (i) {
                                final selected = _noteColorIndex == i;
                                return GestureDetector(
                                  onTap: () => setState(() => _noteColorIndex = i),
                                  child: Container(
                                    width: 34,
                                    height: 34,
                                    margin: const EdgeInsets.only(right: 10),
                                    decoration: BoxDecoration(
                                      color: kNoteCardPalette[i],
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                        color: selected ? th.accent : Colors.white24,
                                        width: selected ? 3 : 1,
                                      ),
                                    ),
                                  ),
                                );
                              }),
                            ),
                            const SizedBox(height: 18),
                            Container(
                              padding: const EdgeInsets.all(18),
                              decoration: BoxDecoration(
                                color: kNoteCardPalette[_noteColorIndex % kNoteCardPalette.length],
                                borderRadius: BorderRadius.circular(22),
                              ),
                              child: TextField(
                                controller: _noteCtrl,
                                autofocus: !_isEditing,
                                maxLines: 8,
                                style: const TextStyle(color: Color(0xFF1A1A18), fontSize: 16, height: 1.5),
                                decoration: InputDecoration(
                                  hintText: 'Write a quick note... Add #tags anytime.',
                                  hintStyle: TextStyle(color: const Color(0xFF1A1A18).withValues(alpha: 0.45)),
                                  border: InputBorder.none,
                                ),
                              ),
                            ),
                            const SizedBox(height: 24),
                            SizedBox(
                              width: double.infinity,
                              height: 52,
                              child: FilledButton(
                                style: FilledButton.styleFrom(
                                  backgroundColor: th.accent,
                                  foregroundColor: th.accentText,
                                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                                ),
                                onPressed: _saveNote,
                                child: Text(
                                  _isEditing ? 'Update Note' : 'Save Note',
                                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                                ),
                              ),
                            ),
                          ],
                        ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
