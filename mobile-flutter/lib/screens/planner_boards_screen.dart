import 'package:flutter/material.dart';
import '../models/deck_models.dart';
import '../theme/deck_themes.dart';

class PlannerBoardsView extends StatelessWidget {
  final String mode; // 'planner' | 'boards' | 'schedule'
  final DeckThemeSpec theme;
  final List<TaskItem> tasks;
  final List<TaskList> lists;
  final void Function(TaskItem task) onTapTask;
  final void Function(String taskId) onToggleTask;
  final void Function(TaskItem updated) onUpdateTask;

  const PlannerBoardsView({
    super.key,
    required this.mode,
    required this.theme,
    required this.tasks,
    required this.lists,
    required this.onTapTask,
    required this.onToggleTask,
    required this.onUpdateTask,
  });

  @override
  Widget build(BuildContext context) {
    final th = theme;
    final todayStr = formatLocalDate(DateTime.now());
    final tomorrowStr = formatLocalDate(DateTime.now().add(const Duration(days: 1)));

    if (mode == 'schedule') {
      final scheduled = tasks
          .where((t) => !t.completed && t.dueTime != null && (t.dueDate == null || t.dueDate == todayStr))
          .toList()
        ..sort((a, b) => (a.dueTime ?? '').compareTo(b.dueTime ?? ''));

      return ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
        children: [
          for (var hr = 8; hr <= 21; hr++)
            Builder(builder: (_) {
              final prefix = '${hr.toString().padLeft(2, '0')}:';
              final slot = scheduled.where((t) => (t.dueTime ?? '').startsWith(prefix)).toList();
              return Container(
                padding: const EdgeInsets.symmetric(vertical: 10),
                decoration: BoxDecoration(
                  border: Border(bottom: BorderSide(color: th.border.withValues(alpha: 0.45))),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      width: 52,
                      child: Text(
                        '${prefix}00',
                        style: TextStyle(color: th.muted, fontSize: 11.5, fontFamily: 'monospace'),
                      ),
                    ),
                    Expanded(
                      child: slot.isEmpty
                          ? const SizedBox(height: 18)
                          : Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: slot.map((t) {
                                return GestureDetector(
                                  onTap: () => onTapTask(t),
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                    decoration: BoxDecoration(
                                      color: th.todayColor.withValues(alpha: 0.18),
                                      borderRadius: BorderRadius.circular(10),
                                      border: Border.all(color: th.todayColor.withValues(alpha: 0.5)),
                                    ),
                                    child: Text(
                                      '${t.dueTime}  ${t.title}',
                                      style: TextStyle(color: th.text, fontSize: 12.5, fontWeight: FontWeight.w600),
                                    ),
                                  ),
                                );
                              }).toList(),
                            ),
                    ),
                  ],
                ),
              );
            }),
        ],
      );
    }

    if (mode == 'boards') {
      final cols = [
        ('todo', 'To Do', th.todayColor),
        ('inProgress', 'In Progress', th.trackAccent),
        ('done', 'Done', const Color(0xFF4CAF50)),
      ];
      return ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
        children: cols.map((col) {
          final items = tasks.where((t) {
            final st = t.completed ? 'done' : (t.boardStatus == 'inProgress' ? 'inProgress' : 'todo');
            return st == col.$1;
          }).toList();
          return Container(
            margin: const EdgeInsets.only(bottom: 14),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: th.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: th.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(width: 9, height: 9, decoration: BoxDecoration(color: col.$3, shape: BoxShape.circle)),
                    const SizedBox(width: 8),
                    Text(col.$2, style: TextStyle(color: th.text, fontWeight: FontWeight.w700, fontSize: 13.5)),
                    const Spacer(),
                    Text('${items.length}', style: TextStyle(color: th.muted, fontSize: 12)),
                  ],
                ),
                const SizedBox(height: 8),
                if (items.isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Text('Empty column', style: TextStyle(color: th.muted, fontSize: 12)),
                  )
                else
                  ...items.map((t) => Container(
                        margin: const EdgeInsets.only(top: 6),
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                        decoration: BoxDecoration(
                          color: th.card,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: th.border),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: GestureDetector(
                                onTap: () => onTapTask(t),
                                child: Text(
                                  t.title,
                                  style: TextStyle(
                                    color: th.text,
                                    fontSize: 13,
                                    decoration: t.completed ? TextDecoration.lineThrough : null,
                                  ),
                                ),
                              ),
                            ),
                            if (col.$1 != 'inProgress')
                              TextButton(
                                onPressed: () => onUpdateTask(
                                  t.copyWith(boardStatus: 'inProgress', completed: false),
                                ),
                                child: Text('Doing', style: TextStyle(color: th.trackAccent, fontSize: 11)),
                              ),
                            if (col.$1 != 'done')
                              TextButton(
                                onPressed: () => onUpdateTask(
                                  t.copyWith(
                                    boardStatus: 'done',
                                    completed: true,
                                    completedAt: DateTime.now().toIso8601String(),
                                  ),
                                ),
                                child: const Text('Done', style: TextStyle(color: Color(0xFF4CAF50), fontSize: 11)),
                              ),
                          ],
                        ),
                      )),
              ],
            ),
          );
        }).toList(),
      );
    }

    // Default: Planner Buckets
    final pending = tasks.where((t) => !t.completed).toList();
    final buckets = [
      ('Today', pending.where((t) => t.inToday || t.dueDate == todayStr).toList(), th.todayColor, false),
      ('Tomorrow', pending.where((t) => t.dueDate == tomorrowStr && !t.inToday).toList(), th.accent, true),
      ('Backlog', pending.where((t) => t.dueDate == null && !t.inToday).toList(), th.muted, true),
    ];

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
      children: buckets.map((b) {
        return Container(
          margin: const EdgeInsets.only(bottom: 14),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: th.surface,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: th.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(width: 9, height: 9, decoration: BoxDecoration(color: b.$3, shape: BoxShape.circle)),
                  const SizedBox(width: 8),
                  Text(b.$1, style: TextStyle(color: th.text, fontWeight: FontWeight.w700, fontSize: 13.5)),
                  const Spacer(),
                  Text('${b.$2.length}', style: TextStyle(color: th.muted, fontSize: 12)),
                ],
              ),
              const SizedBox(height: 8),
              if (b.$2.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Text('Nothing planned', style: TextStyle(color: th.muted, fontSize: 12)),
                )
              else
                ...b.$2.map((t) => ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      leading: IconButton(
                        icon: Icon(Icons.radio_button_unchecked_rounded, color: th.muted, size: 20),
                        onPressed: () => onToggleTask(t.id),
                      ),
                      title: Text(t.title, style: TextStyle(color: th.text, fontSize: 13.5)),
                      trailing: b.$4
                          ? TextButton(
                              onPressed: () => onUpdateTask(t.copyWith(inToday: true, dueDate: todayStr)),
                              child: Text('+ Today', style: TextStyle(color: th.todayColor, fontSize: 11.5)),
                            )
                          : (t.dueTime != null
                              ? Text(t.dueTime!, style: TextStyle(color: th.accent, fontSize: 11.5))
                              : null),
                      onTap: () => onTapTask(t),
                    )),
            ],
          ),
        );
      }).toList(),
    );
  }
}
