import 'dart:convert';

class TaskList {
  final String id;
  final String name;
  final String icon;
  final String createdAt;

  const TaskList({
    required this.id,
    required this.name,
    required this.icon,
    required this.createdAt,
  });

  factory TaskList.fromJson(Map<String, dynamic> j) => TaskList(
        id: (j['id'] ?? 'inbox').toString(),
        name: (j['name'] ?? 'Quick Tasks').toString(),
        icon: (j['icon'] ?? '📋').toString(),
        createdAt: (j['createdAt'] ?? DateTime.now().toIso8601String()).toString(),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'icon': icon,
        'createdAt': createdAt,
      };
}

class TaskItem {
  final String id;
  final String listId;
  final String title;
  final String? notes;
  final bool completed;
  final bool pinned;
  final String createdAt;
  final String? completedAt;
  final String? dueDate;
  final String? dueTime;
  final bool reminderEnabled;

  const TaskItem({
    required this.id,
    required this.listId,
    required this.title,
    this.notes,
    this.completed = false,
    this.pinned = false,
    required this.createdAt,
    this.completedAt,
    this.dueDate,
    this.dueTime,
    this.reminderEnabled = false,
  });

  TaskItem copyWith({
    String? listId,
    String? title,
    String? notes,
    bool? completed,
    bool? pinned,
    String? completedAt,
    String? dueDate,
    String? dueTime,
    bool clearSchedule = false,
    bool? reminderEnabled,
  }) =>
      TaskItem(
        id: id,
        listId: listId ?? this.listId,
        title: title ?? this.title,
        notes: notes ?? this.notes,
        completed: completed ?? this.completed,
        pinned: pinned ?? this.pinned,
        createdAt: createdAt,
        completedAt: completed == false ? null : (completedAt ?? this.completedAt),
        dueDate: clearSchedule ? null : (dueDate ?? this.dueDate),
        dueTime: clearSchedule ? null : (dueTime ?? this.dueTime),
        reminderEnabled:
            clearSchedule ? false : (reminderEnabled ?? this.reminderEnabled),
      );

  factory TaskItem.fromJson(Map<String, dynamic> j) => TaskItem(
        id: (j['id'] ?? 'task-${DateTime.now().millisecondsSinceEpoch}').toString(),
        listId: (j['listId'] ?? 'inbox').toString(),
        title: (j['title'] ?? '').toString(),
        notes: j['notes']?.toString(),
        completed: j['completed'] == true,
        pinned: j['pinned'] == true,
        createdAt: (j['createdAt'] ?? DateTime.now().toIso8601String()).toString(),
        completedAt: j['completedAt']?.toString(),
        dueDate: j['dueDate']?.toString().isNotEmpty == true ? j['dueDate'].toString() : null,
        dueTime: j['dueTime']?.toString().isNotEmpty == true ? j['dueTime'].toString() : null,
        reminderEnabled: j['reminderEnabled'] == true ||
            (j['dueTime']?.toString().isNotEmpty == true),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'listId': listId,
        'title': title,
        if (notes != null) 'notes': notes,
        'completed': completed,
        'pinned': pinned,
        'createdAt': createdAt,
        if (completedAt != null) 'completedAt': completedAt,
        if (dueDate != null) 'dueDate': dueDate,
        if (dueTime != null) 'dueTime': dueTime,
        'reminderEnabled': reminderEnabled,
      };
}

class NoteItem {
  final String id;
  final String content;
  final int colorIndex;
  final String createdAt;

  const NoteItem({
    required this.id,
    required this.content,
    this.colorIndex = 0,
    required this.createdAt,
  });

  NoteItem copyWith({String? content, int? colorIndex}) => NoteItem(
        id: id,
        content: content ?? this.content,
        colorIndex: colorIndex ?? this.colorIndex,
        createdAt: createdAt,
      );

  factory NoteItem.fromJson(Map<String, dynamic> j) => NoteItem(
        id: (j['id'] ?? 'note-${DateTime.now().millisecondsSinceEpoch}').toString(),
        content: (j['content'] ?? '').toString(),
        colorIndex: (j['colorIndex'] is num) ? (j['colorIndex'] as num).toInt() : 0,
        createdAt: (j['createdAt'] ?? DateTime.now().toIso8601String()).toString(),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'content': content,
        'colorIndex': colorIndex,
        'createdAt': createdAt,
      };
}

class AppSettings {
  final String theme;
  final String displayName;
  final bool notificationsEnabled;
  final int snoozeMinutes;
  final bool quietHoursEnabled;
  final String quietHoursStart;
  final String quietHoursEnd;

  const AppSettings({
    this.theme = 'taskeeLime',
    this.displayName = 'Creator',
    this.notificationsEnabled = true,
    this.snoozeMinutes = 10,
    this.quietHoursEnabled = false,
    this.quietHoursStart = '22:30',
    this.quietHoursEnd = '07:30',
  });

  AppSettings copyWith({
    String? theme,
    String? displayName,
    bool? notificationsEnabled,
    int? snoozeMinutes,
    bool? quietHoursEnabled,
    String? quietHoursStart,
    String? quietHoursEnd,
  }) =>
      AppSettings(
        theme: theme ?? this.theme,
        displayName: displayName ?? this.displayName,
        notificationsEnabled: notificationsEnabled ?? this.notificationsEnabled,
        snoozeMinutes: snoozeMinutes ?? this.snoozeMinutes,
        quietHoursEnabled: quietHoursEnabled ?? this.quietHoursEnabled,
        quietHoursStart: quietHoursStart ?? this.quietHoursStart,
        quietHoursEnd: quietHoursEnd ?? this.quietHoursEnd,
      );

  factory AppSettings.fromJson(Map<String, dynamic> j) => AppSettings(
        theme: (j['theme'] ?? 'taskeeLime').toString(),
        displayName: (j['displayName'] ?? 'Creator').toString(),
        notificationsEnabled: j['notificationsEnabled'] != false,
        snoozeMinutes: (j['snoozeMinutes'] is num) ? (j['snoozeMinutes'] as num).toInt() : 10,
        quietHoursEnabled: j['quietHoursEnabled'] == true,
        quietHoursStart: (j['quietHoursStart'] ?? '22:30').toString(),
        quietHoursEnd: (j['quietHoursEnd'] ?? '07:30').toString(),
      );

  Map<String, dynamic> toJson() => {
        'theme': theme,
        'displayName': displayName,
        'notificationsEnabled': notificationsEnabled,
        'snoozeMinutes': snoozeMinutes,
        'quietHoursEnabled': quietHoursEnabled,
        'quietHoursStart': quietHoursStart,
        'quietHoursEnd': quietHoursEnd,
      };
}

class DeckData {
  final int schemaVersion;
  final List<TaskList> lists;
  final List<TaskItem> tasks;
  final List<NoteItem> notes;
  final AppSettings settings;

  const DeckData({
    this.schemaVersion = 4,
    required this.lists,
    required this.tasks,
    required this.notes,
    required this.settings,
  });

  factory DeckData.initial() => DeckData(
        schemaVersion: 4,
        lists: const [
          TaskList(
            id: 'inbox',
            name: 'Quick Tasks',
            icon: '⚡',
            createdAt: '2026-01-01T00:00:00.000Z',
          ),
        ],
        tasks: const [],
        notes: const [],
        settings: const AppSettings(),
      );

  DeckData copyWith({
    List<TaskList>? lists,
    List<TaskItem>? tasks,
    List<NoteItem>? notes,
    AppSettings? settings,
  }) =>
      DeckData(
        schemaVersion: schemaVersion,
        lists: lists ?? this.lists,
        tasks: tasks ?? this.tasks,
        notes: notes ?? this.notes,
        settings: settings ?? this.settings,
      );

  factory DeckData.fromJsonString(String raw) {
    final decoded = jsonDecode(raw);
    if (decoded is! Map<String, dynamic>) return DeckData.initial();
    return DeckData.fromJson(decoded);
  }

  factory DeckData.fromJson(Map<String, dynamic> j) {
    final listsRaw = j['lists'];
    final parsedLists = (listsRaw is List && listsRaw.isNotEmpty)
        ? listsRaw.whereType<Map<String, dynamic>>().map(TaskList.fromJson).toList()
        : DeckData.initial().lists;

    final tasksRaw = j['tasks'];
    final parsedTasks = (tasksRaw is List)
        ? tasksRaw.whereType<Map<String, dynamic>>().map(TaskItem.fromJson).toList()
        : <TaskItem>[];

    final notesRaw = j['notes'];
    final parsedNotes = (notesRaw is List)
        ? notesRaw.whereType<Map<String, dynamic>>().map(NoteItem.fromJson).toList()
        : <NoteItem>[];

    final settingsRaw = j['settings'];
    final parsedSettings = (settingsRaw is Map<String, dynamic>)
        ? AppSettings.fromJson(settingsRaw)
        : const AppSettings();

    return DeckData(
      schemaVersion: 4,
      lists: parsedLists,
      tasks: parsedTasks,
      notes: parsedNotes,
      settings: parsedSettings,
    );
  }

  Map<String, dynamic> toJson() => {
        'schemaVersion': schemaVersion,
        'lists': lists.map((e) => e.toJson()).toList(),
        'tasks': tasks.map((e) => e.toJson()).toList(),
        'notes': notes.map((e) => e.toJson()).toList(),
        'settings': settings.toJson(),
      };

  String toPrettyJson() => const JsonEncoder.withIndent('  ').convert(toJson());
}

class UpdateInfo {
  final bool available;
  final String currentVersion;
  final String latestVersion;
  final String releaseNotes;
  final String androidApkUrl;
  final String downloadUrl;

  const UpdateInfo({
    required this.available,
    required this.currentVersion,
    required this.latestVersion,
    required this.releaseNotes,
    required this.androidApkUrl,
    required this.downloadUrl,
  });
}

String formatLocalDate(DateTime d) {
  final yyyy = d.year.toString();
  final mm = d.month.toString().padLeft(2, '0');
  final dd = d.day.toString().padLeft(2, '0');
  return '$yyyy-$mm-$dd';
}

String? detectOptionalTime(String text) {
  final colon = RegExp(r'\b(\d{1,2}):([0-5]\d)\s*(am|pm)?\b', caseSensitive: false)
      .firstMatch(text);
  if (colon != null) {
    var hh = int.tryParse(colon.group(1) ?? '') ?? -1;
    final mm = int.tryParse(colon.group(2) ?? '') ?? -1;
    final mer = (colon.group(3) ?? '').toLowerCase();
    if (mer == 'pm' && hh < 12) hh += 12;
    if (mer == 'am' && hh == 12) hh = 0;
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return '${hh.toString().padLeft(2, '0')}:${mm.toString().padLeft(2, '0')}';
    }
  }
  final ampm = RegExp(r'\b(1[0-2]|[1-9])\s*(am|pm)\b', caseSensitive: false)
      .firstMatch(text);
  if (ampm != null) {
    var hh = int.tryParse(ampm.group(1) ?? '') ?? -1;
    final mer = (ampm.group(2) ?? '').toLowerCase();
    if (mer == 'pm' && hh < 12) hh += 12;
    if (mer == 'am' && hh == 12) hh = 0;
    if (hh >= 0 && hh <= 23) {
      return '${hh.toString().padLeft(2, '0')}:00';
    }
  }
  return null;
}
