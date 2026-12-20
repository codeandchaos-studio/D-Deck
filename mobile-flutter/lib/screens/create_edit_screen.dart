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
  final bool defaultInToday;
  final TaskItem? existingTask;
  final NoteItem? existingNote;

  const CreateEditScreen({
    super.key,
    required this.theme,
    required this.lists,
    required this.defaultListId,
    this.initialTab = 0,
    this.defaultInToday = false,
    this.existingTask,
    this.existingNote,
  });

  @override
  State<CreateEditScreen> createState() => _CreateEditScreenState();
}

class _CreateEditScreenState extends State<CreateEditScreen> {
  late int _tabIndex;
  late TextEditingController _taskCtrl;
  late TextEditingController _notesBodyCtrl;
  late TextEditingController _subCtrl;
  late TextEditingController _tagCtrl;
  late TextEditingController _noteCtrl;

  late String _selectedListId;
  DateTime? _dueDate;
  TimeOfDay? _dueTime;
  bool _pinned = false;
  bool _inToday = false;
  int _estimateMs = 0;
  List<SubTask> _subTasks = [];
  List<String> _tags = [];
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
    _notesBodyCtrl = TextEditingController(text: widget.existingTask?.notes ?? '');
    _subCtrl = TextEditingController();
    _tagCtrl = TextEditingController();
    _noteCtrl = TextEditingController(text: widget.existingNote?.content ?? '');

    _selectedListId = widget.existingTask?.listId ??
        (widget.lists.any((l) => l.id == widget.defaultListId)
            ? widget.defaultListId
            : widget.lists.first.id);
    _pinned = widget.existingTask?.pinned ?? false;
    _inToday = widget.existingTask?.inToday ?? widget.defaultInToday;
    _estimateMs = widget.existingTask?.timeEstimateMs ?? 0;
    _subTasks = List<SubTask>.from(widget.existingTask?.subTasks ?? const []);
    _tags = List<String>.from(widget.existingTask?.tagIds ?? const []);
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
    _notesBodyCtrl.dispose();
    _subCtrl.dispose();
    _tagCtrl.dispose();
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
    if (picked != null) setState(() => _dueDate = picked);
  }

  Future<void> _pickTime() async {
    final picked = await showTimePicker(
      context: context,
      initialTime: _dueTime ?? TimeOfDay.now(),
    );
    if (picked != null) setState(() => _dueTime = picked);
  }

  void _save() {
    if (_tabIndex == 0) {
      final raw = _taskCtrl.text.trim();
      if (raw.isEmpty) return;

      String title = raw;
      String? dateStr = _dueDate != null ? formatLocalDate(_dueDate!) : null;
      String? timeStr = _dueTime != null
          ? '${_dueTime!.hour.toString().padLeft(2, '0')}:${_dueTime!.minute.toString().padLeft(2, '0')}'
          : null;
      var est = _estimateMs;
      final tags = List<String>.from(_tags);

      if (widget.existingTask == null) {
        final parsed = parseQuickTaskSyntax(raw);
        title = parsed.title;
        dateStr ??= parsed.dueDate;
        timeStr ??= parsed.dueTime;
        if (est == 0 && parsed.timeEstimateMs > 0) est = parsed.timeEstimateMs;
        for (final tg in parsed.tagIds) {
          if (!tags.contains(tg)) tags.add(tg);
        }
      }

      if (timeStr != null && dateStr == null) {
        dateStr = formatLocalDate(DateTime.now());
      }
      final hasSched = dateStr != null || timeStr != null;
      final taskNotes = _notesBodyCtrl.text.trim();

      final result = widget.existingTask != null
          ? widget.existingTask!.copyWith(
              listId: _selectedListId,
              title: title,
              notes: taskNotes.isEmpty ? null : taskNotes,
              pinned: _pinned,
              inToday: _inToday,
              dueDate: dateStr,
              dueTime: timeStr,
              clearSchedule: !hasSched,
              reminderEnabled: hasSched,
              subTasks: _subTasks,
              timeEstimateMs: est,
              tagIds: tags,
            )
          : TaskItem(
              id: 'task-${DateTime.now().millisecondsSinceEpoch}',
              listId: _selectedListId,
              title: title,
              notes: taskNotes.isEmpty ? null : taskNotes,
              pinned: _pinned,
              inToday: _inToday || dateStr == formatLocalDate(DateTime.now()),
              createdAt: DateTime.now().toIso8601String(),
              dueDate: dateStr,
              dueTime: timeStr,
              reminderEnabled: hasSched,
              subTasks: _subTasks,
              timeEstimateMs: est,
              tagIds: tags,
            );

      Navigator.pop(context, CreateEditResult(task: result));
    } else {
      final raw = _noteCtrl.text.trim();
      if (raw.isEmpty) return;
      final result = widget.existingNote != null
          ? widget.existingNote!.copyWith(content: raw, colorIndex: _noteColorIndex)
          : NoteItem(
              id: 'note-${DateTime.now().millisecondsSinceEpoch}',
              content: raw,
              colorIndex: _noteColorIndex,
              createdAt: DateTime.now().toIso8601String(),
            );
      Navigator.pop(context, CreateEditResult(note: result));
    }
  }

  @override
  Widget build(BuildContext context) {
    final th = widget.theme;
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
                    icon: Icon(Icons.close_rounded, color: th.text),
                  ),
                  const SizedBox(width: 10),
                  Text(
                    _isEditing ? 'Edit Item' : 'Quick Capture',
                    style: TextStyle(color: th.text, fontSize: 18, fontWeight: FontWeight.w700),
                  ),
                  const Spacer(),
                  if (_isEditing)
                    IconButton(
                      onPressed: () => Navigator.pop(
                        context,
                        CreateEditResult(
                          task: widget.existingTask,
                          note: widget.existingNote,
                          deleted: true,
                        ),
                      ),
                      icon: const Icon(Icons.delete_outline_rounded, color: Color(0xFFFB7185)),
                    ),
                ],
              ),
            ),

            if (!_isEditing)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                child: Container(
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(
                    color: th.surface,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: th.border),
                  ),
                  child: Row(
                    children: [
                      _segButton(0, 'Task', th),
                      _segButton(1, 'Note Card', th),
                    ],
                  ),
                ),
              ),

            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(16),
                child: _tabIndex == 0 ? _buildTaskForm(th) : _buildNoteForm(th),
              ),
            ),

            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
              child: SizedBox(
                width: double.infinity,
                height: 52,
                child: FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: th.accent,
                    foregroundColor: th.accentText,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  ),
                  onPressed: _save,
                  child: Text(
                    _isEditing ? 'Save Changes' : 'Create',
                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _segButton(int idx, String label, DeckThemeSpec th) {
    final active = _tabIndex == idx;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _tabIndex = idx),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: BoxDecoration(
            color: active ? th.accent : Colors.transparent,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: active ? th.accentText : th.muted,
              fontWeight: FontWeight.w700,
              fontSize: 13,
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildTaskForm(DeckThemeSpec th) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextField(
          controller: _taskCtrl,
          autofocus: !_isEditing,
          maxLines: 2,
          minLines: 1,
          style: TextStyle(color: th.text, fontSize: 16, fontWeight: FontWeight.w600),
          decoration: InputDecoration(
            hintText: 'Task title (e.g. Deploy @tomorrow 3pm ~30m #dev)',
            hintStyle: TextStyle(color: th.muted.withValues(alpha: 0.7), fontSize: 13),
            filled: true,
            fillColor: th.card,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: th.border)),
            enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: th.border)),
            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: th.accent)),
          ),
        ),
        const SizedBox(height: 14),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            FilterChip(
              label: const Text('Today'),
              selected: _inToday,
              selectedColor: th.todayColor,
              backgroundColor: th.card,
              labelStyle: TextStyle(color: _inToday ? Colors.white : th.text, fontSize: 12),
              avatar: Icon(Icons.wb_sunny_outlined, size: 15, color: _inToday ? Colors.white : th.todayColor),
              onSelected: (v) => setState(() => _inToday = v),
            ),
            FilterChip(
              label: const Text('Pin'),
              selected: _pinned,
              selectedColor: th.accent,
              backgroundColor: th.card,
              labelStyle: TextStyle(color: _pinned ? th.accentText : th.text, fontSize: 12),
              avatar: Icon(Icons.star_outline_rounded, size: 15, color: _pinned ? th.accentText : th.accent),
              onSelected: (v) => setState(() => _pinned = v),
            ),
          ],
        ),
        const SizedBox(height: 14),
        Text('Project / List', style: TextStyle(color: th.muted, fontSize: 12, fontWeight: FontWeight.w600)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: widget.lists.map((l) {
            final sel = _selectedListId == l.id;
            return ChoiceChip(
              label: Text('${l.icon} ${l.name}'),
              selected: sel,
              selectedColor: th.accent,
              backgroundColor: th.card,
              labelStyle: TextStyle(color: sel ? th.accentText : th.text, fontSize: 12),
              onSelected: (_) => setState(() => _selectedListId = l.id),
            );
          }).toList(),
        ),
        const SizedBox(height: 16),
        Text('Time Estimate', style: TextStyle(color: th.muted, fontSize: 12, fontWeight: FontWeight.w600)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 8,
          children: [15, 30, 60, 120].map((min) {
            final ms = min * 60000;
            final sel = _estimateMs == ms;
            return ChoiceChip(
              label: Text(min >= 60 ? '${min ~/ 60}h' : '${min}m'),
              selected: sel,
              selectedColor: th.accent,
              backgroundColor: th.card,
              labelStyle: TextStyle(color: sel ? th.accentText : th.text, fontSize: 12),
              onSelected: (_) => setState(() => _estimateMs = sel ? 0 : ms),
            );
          }).toList(),
        ),
        const SizedBox(height: 16),
        Text('Schedule & 3-Stage Alert (Optional)', style: TextStyle(color: th.muted, fontSize: 12, fontWeight: FontWeight.w600)),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(side: BorderSide(color: th.border), backgroundColor: th.card),
                onPressed: _pickDate,
                icon: Icon(Icons.calendar_today_rounded, size: 16, color: th.todayColor),
                label: Text(_dueDate != null ? formatLocalDate(_dueDate!) : 'Date', style: TextStyle(color: th.text, fontSize: 12.5)),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(side: BorderSide(color: th.border), backgroundColor: th.card),
                onPressed: _pickTime,
                icon: Icon(Icons.notifications_active_outlined, size: 16, color: th.accent),
                label: Text(_dueTime != null ? _dueTime!.format(context) : 'Time', style: TextStyle(color: th.text, fontSize: 12.5)),
              ),
            ),
            if (_dueDate != null || _dueTime != null)
              IconButton(
                onPressed: () => setState(() {
                  _dueDate = null;
                  _dueTime = null;
                }),
                icon: Icon(Icons.clear_rounded, color: th.muted),
              ),
          ],
        ),
        const SizedBox(height: 16),
        Text('Subtasks (${_subTasks.length})', style: TextStyle(color: th.muted, fontSize: 12, fontWeight: FontWeight.w600)),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _subCtrl,
                style: TextStyle(color: th.text, fontSize: 13),
                decoration: InputDecoration(
                  hintText: 'Add a subtask...',
                  hintStyle: TextStyle(color: th.muted, fontSize: 12.5),
                  filled: true,
                  fillColor: th.card,
                  isDense: true,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: th.border)),
                ),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.filled(
              style: IconButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
              onPressed: () {
                final t = _subCtrl.text.trim();
                if (t.isEmpty) return;
                setState(() {
                  _subTasks.add(SubTask(id: 'sub-${DateTime.now().millisecondsSinceEpoch}', title: t));
                  _subCtrl.clear();
                });
              },
              icon: const Icon(Icons.add_rounded),
            ),
          ],
        ),
        for (var i = 0; i < _subTasks.length; i++)
          ListTile(
            dense: true,
            contentPadding: EdgeInsets.zero,
            leading: IconButton(
              icon: Icon(
                _subTasks[i].completed ? Icons.check_circle_rounded : Icons.radio_button_unchecked_rounded,
                color: _subTasks[i].completed ? const Color(0xFF4CAF50) : th.muted,
                size: 20,
              ),
              onPressed: () => setState(() {
                _subTasks[i] = _subTasks[i].copyWith(completed: !_subTasks[i].completed);
              }),
            ),
            title: Text(
              _subTasks[i].title,
              style: TextStyle(
                color: th.text,
                fontSize: 13,
                decoration: _subTasks[i].completed ? TextDecoration.lineThrough : null,
              ),
            ),
            trailing: IconButton(
              icon: const Icon(Icons.close_rounded, size: 17, color: Color(0xFFFB7185)),
              onPressed: () => setState(() => _subTasks.removeAt(i)),
            ),
          ),
        const SizedBox(height: 12),
        Text('Tags', style: TextStyle(color: th.muted, fontSize: 12, fontWeight: FontWeight.w600)),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _tagCtrl,
                style: TextStyle(color: th.text, fontSize: 13),
                decoration: InputDecoration(
                  hintText: 'e.g. coding',
                  hintStyle: TextStyle(color: th.muted, fontSize: 12.5),
                  filled: true,
                  fillColor: th.card,
                  isDense: true,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: th.border)),
                ),
              ),
            ),
            const SizedBox(width: 8),
            TextButton(
              onPressed: () {
                final clean = _tagCtrl.text.trim().replaceFirst(RegExp(r'^#'), '');
                if (clean.isEmpty || _tags.contains(clean)) return;
                setState(() {
                  _tags.add(clean);
                  _tagCtrl.clear();
                });
              },
              child: Text('+ Tag', style: TextStyle(color: th.accent, fontWeight: FontWeight.w700)),
            ),
          ],
        ),
        if (_tags.isNotEmpty)
          Wrap(
            spacing: 6,
            children: _tags
                .map((tg) => Chip(
                      label: Text('#$tg', style: TextStyle(color: th.text, fontSize: 11.5)),
                      backgroundColor: const Color(0xFFA05DB1).withValues(alpha: 0.25),
                      onDeleted: () => setState(() => _tags.remove(tg)),
                    ))
                .toList(),
          ),
        const SizedBox(height: 14),
        Text('Task Notes', style: TextStyle(color: th.muted, fontSize: 12, fontWeight: FontWeight.w600)),
        const SizedBox(height: 6),
        TextField(
          controller: _notesBodyCtrl,
          maxLines: 4,
          style: TextStyle(color: th.text, fontSize: 13),
          decoration: InputDecoration(
            hintText: 'Links, steps, or notes...',
            hintStyle: TextStyle(color: th.muted, fontSize: 12.5),
            filled: true,
            fillColor: th.card,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: th.border)),
          ),
        ),
      ],
    );
  }

  Widget _buildNoteForm(DeckThemeSpec th) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Card Color', style: TextStyle(color: th.muted, fontSize: 12, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        Row(
          children: List.generate(kNoteCardPalette.length, (i) {
            final c = kNoteCardPalette[i];
            final sel = _noteColorIndex == i;
            return GestureDetector(
              onTap: () => setState(() => _noteColorIndex = i),
              child: Container(
                width: 32,
                height: 32,
                margin: const EdgeInsets.only(right: 10),
                decoration: BoxDecoration(
                  color: c,
                  shape: BoxShape.circle,
                  border: Border.all(color: sel ? th.accent : th.border, width: sel ? 3 : 1),
                ),
              ),
            );
          }),
        ),
        const SizedBox(height: 14),
        TextField(
          controller: _noteCtrl,
          autofocus: !_isEditing,
          maxLines: 8,
          minLines: 4,
          style: TextStyle(color: th.text, fontSize: 14.5),
          decoration: InputDecoration(
            hintText: 'Write a quick note card with #tags...',
            hintStyle: TextStyle(color: th.muted),
            filled: true,
            fillColor: th.card,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: th.border)),
          ),
        ),
      ],
    );
  }
}
