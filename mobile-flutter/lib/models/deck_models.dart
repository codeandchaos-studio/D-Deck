import 'dart:convert';

class SubTask {
  final String id;
  final String title;
  final bool completed;

  const SubTask({
    required this.id,
    required this.title,
    this.completed = false,
  });

  SubTask copyWith({String? title, bool? completed}) => SubTask(
        id: id,
        title: title ?? this.title,
        completed: completed ?? this.completed,
      );

  factory SubTask.fromJson(Map<String, dynamic> j) => SubTask(
        id: (j['id'] ?? 'sub-${DateTime.now().millisecondsSinceEpoch}').toString(),
        title: (j['title'] ?? '').toString(),
        completed: j['completed'] == true,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        'completed': completed,
      };
}

class TaskList {
  final String id;
  final String name;
  final String icon;
  final String? color;
  final String createdAt;

  const TaskList({
    required this.id,
    required this.name,
    required this.icon,
    this.color,
    required this.createdAt,
  });

  factory TaskList.fromJson(Map<String, dynamic> j) => TaskList(
        id: (j['id'] ?? 'inbox').toString(),
        name: (j['name'] ?? 'Inbox').toString(),
        icon: (j['icon'] ?? '📥').toString(),
        color: j['color']?.toString(),
        createdAt: (j['createdAt'] ?? DateTime.now().toIso8601String()).toString(),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'icon': icon,
        if (color != null) 'color': color,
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
  final List<SubTask> subTasks;
  final int timeEstimateMs;
  final int timeSpentMs;
  final List<String> tagIds;
  final String boardStatus; // todo | inProgress | done
  final bool inToday;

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
    this.subTasks = const [],
    this.timeEstimateMs = 0,
    this.timeSpentMs = 0,
    this.tagIds = const [],
    this.boardStatus = 'todo',
    this.inToday = false,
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
    List<SubTask>? subTasks,
    int? timeEstimateMs,
    int? timeSpentMs,
    List<String>? tagIds,
    String? boardStatus,
    bool? inToday,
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
        subTasks: subTasks ?? this.subTasks,
        timeEstimateMs: timeEstimateMs ?? this.timeEstimateMs,
        timeSpentMs: timeSpentMs ?? this.timeSpentMs,
        tagIds: tagIds ?? this.tagIds,
        boardStatus: boardStatus ?? this.boardStatus,
        inToday: inToday ?? this.inToday,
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
        subTasks: (j['subTasks'] is List)
            ? (j['subTasks'] as List)
                .whereType<Map<String, dynamic>>()
                .map(SubTask.fromJson)
                .toList()
            : const [],
        timeEstimateMs: (j['timeEstimateMs'] is num) ? (j['timeEstimateMs'] as num).toInt() : 0,
        timeSpentMs: (j['timeSpentMs'] is num) ? (j['timeSpentMs'] as num).toInt() : 0,
        tagIds: (j['tagIds'] is List)
            ? (j['tagIds'] as List).map((e) => e.toString()).toList()
            : const [],
        boardStatus: (j['boardStatus'] ?? (j['completed'] == true ? 'done' : 'todo')).toString(),
        inToday: j['inToday'] == true,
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
        if (subTasks.isNotEmpty) 'subTasks': subTasks.map((e) => e.toJson()).toList(),
        if (timeEstimateMs > 0) 'timeEstimateMs': timeEstimateMs,
        if (timeSpentMs > 0) 'timeSpentMs': timeSpentMs,
        if (tagIds.isNotEmpty) 'tagIds': tagIds,
        'boardStatus': boardStatus,
        'inToday': inToday,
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
        content: (j['content'] ?? j['title'] ?? '').toString(),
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
  final String notificationSound; // fluent | crystal | pulse | custom
  final String? customSoundPath;
  final String? customSoundName;
  final bool soundEnabled;
  final int soundVolume;
  final int snoozeMinutes;
  final bool quietHoursEnabled;
  final String quietHoursStart;
  final String quietHoursEnd;
  final int pomodoroWorkMin;
  final int pomodoroBreakMin;

  const AppSettings({
    this.theme = 'spDark',
    this.displayName = 'Creator',
    this.notificationsEnabled = true,
    this.notificationSound = 'fluent',
    this.customSoundPath,
    this.customSoundName,
    this.soundEnabled = true,
    this.soundVolume = 90,
    this.snoozeMinutes = 10,
    this.quietHoursEnabled = false,
    this.quietHoursStart = '22:30',
    this.quietHoursEnd = '07:30',
    this.pomodoroWorkMin = 25,
    this.pomodoroBreakMin = 5,
  });

  AppSettings copyWith({
    String? theme,
    String? displayName,
    bool? notificationsEnabled,
    String? notificationSound,
    String? customSoundPath,
    String? customSoundName,
    bool clearCustomSound = false,
    bool? soundEnabled,
    int? soundVolume,
    int? snoozeMinutes,
    bool? quietHoursEnabled,
    String? quietHoursStart,
    String? quietHoursEnd,
    int? pomodoroWorkMin,
    int? pomodoroBreakMin,
  }) =>
      AppSettings(
        theme: theme ?? this.theme,
        displayName: displayName ?? this.displayName,
        notificationsEnabled: notificationsEnabled ?? this.notificationsEnabled,
        notificationSound: notificationSound ?? this.notificationSound,
        customSoundPath: clearCustomSound ? null : (customSoundPath ?? this.customSoundPath),
        customSoundName: clearCustomSound ? null : (customSoundName ?? this.customSoundName),
        soundEnabled: soundEnabled ?? this.soundEnabled,
        soundVolume: soundVolume ?? this.soundVolume,
        snoozeMinutes: snoozeMinutes ?? this.snoozeMinutes,
        quietHoursEnabled: quietHoursEnabled ?? this.quietHoursEnabled,
        quietHoursStart: quietHoursStart ?? this.quietHoursStart,
        quietHoursEnd: quietHoursEnd ?? this.quietHoursEnd,
        pomodoroWorkMin: pomodoroWorkMin ?? this.pomodoroWorkMin,
        pomodoroBreakMin: pomodoroBreakMin ?? this.pomodoroBreakMin,
      );

  factory AppSettings.fromJson(Map<String, dynamic> j) => AppSettings(
        theme: (j['theme'] ?? 'spDark').toString(),
        displayName: (j['displayName'] ?? 'Creator').toString(),
        notificationsEnabled: j['notificationsEnabled'] != false,
        notificationSound: (j['notificationSound'] ?? 'fluent').toString(),
        customSoundPath: j['customSoundPath']?.toString(),
        customSoundName: j['customSoundName']?.toString(),
        soundEnabled: j['soundEnabled'] != false,
        soundVolume: (j['soundVolume'] is num) ? (j['soundVolume'] as num).toInt() : 90,
        snoozeMinutes: (j['snoozeMinutes'] is num) ? (j['snoozeMinutes'] as num).toInt() : 10,
        quietHoursEnabled: j['quietHoursEnabled'] == true,
        quietHoursStart: (j['quietHoursStart'] ?? '22:30').toString(),
        quietHoursEnd: (j['quietHoursEnd'] ?? '07:30').toString(),
        pomodoroWorkMin: (j['pomodoroWorkMin'] is num) ? (j['pomodoroWorkMin'] as num).toInt() : 25,
        pomodoroBreakMin: (j['pomodoroBreakMin'] is num) ? (j['pomodoroBreakMin'] as num).toInt() : 5,
      );

  Map<String, dynamic> toJson() => {
        'theme': theme,
        'displayName': displayName,
        'notificationsEnabled': notificationsEnabled,
        'notificationSound': notificationSound,
        if (customSoundPath != null) 'customSoundPath': customSoundPath,
        if (customSoundName != null) 'customSoundName': customSoundName,
        'soundEnabled': soundEnabled,
        'soundVolume': soundVolume,
        'snoozeMinutes': snoozeMinutes,
        'quietHoursEnabled': quietHoursEnabled,
        'quietHoursStart': quietHoursStart,
        'quietHoursEnd': quietHoursEnd,
        'pomodoroWorkMin': pomodoroWorkMin,
        'pomodoroBreakMin': pomodoroBreakMin,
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
            name: 'Inbox',
            icon: '📥',
            color: '#29A1AA',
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

String formatDurationShort(int ms) {
  if (ms <= 0) return '0m';
  final totalSec = ms ~/ 1000;
  final hours = totalSec ~/ 3600;
  final mins = (totalSec % 3600) ~/ 60;
  final secs = totalSec % 60;
  if (hours > 0) return mins > 0 ? '${hours}h ${mins}m' : '${hours}h';
  if (mins > 0) return '${mins}m';
  return '${secs}s';
}

class QuickParsedTask {
  final String title;
  final String? dueDate;
  final String? dueTime;
  final int timeEstimateMs;
  final List<String> tagIds;

  const QuickParsedTask({
    required this.title,
    this.dueDate,
    this.dueTime,
    this.timeEstimateMs = 0,
    this.tagIds = const [],
  });
}

QuickParsedTask parseQuickTaskSyntax(String raw) {
  var working = raw.trim();
  String? dueDate;
  if (RegExp(r'@tomorrow\b', caseSensitive: false).hasMatch(working)) {
    dueDate = formatLocalDate(DateTime.now().add(const Duration(days: 1)));
    working = working.replaceAll(RegExp(r'@tomorrow\b', caseSensitive: false), '').trim();
  } else if (RegExp(r'@today\b', caseSensitive: false).hasMatch(working)) {
    dueDate = formatLocalDate(DateTime.now());
    working = working.replaceAll(RegExp(r'@today\b', caseSensitive: false), '').trim();
  }

  var estMs = 0;
  final estMatch = RegExp(r'~(\d+(?:\.\d+)?)\s*(h|m)\b', caseSensitive: false).firstMatch(working);
  if (estMatch != null) {
    final val = double.tryParse(estMatch.group(1) ?? '') ?? 0;
    final unit = (estMatch.group(2) ?? 'm').toLowerCase();
    estMs = (val * (unit == 'h' ? 3600000 : 60000)).round();
    working = working.replaceFirst(estMatch.group(0)!, '').trim();
  }

  final tags = <String>[];
  for (final m in RegExp(r'(?:^|\s)#([a-zA-Z0-9_-]+)').allMatches(working)) {
    final tg = m.group(1) ?? '';
    if (tg.isNotEmpty && !tags.contains(tg)) tags.add(tg);
  }
  working = working.replaceAll(RegExp(r'(?:^|\s)#[a-zA-Z0-9_-]+'), ' ').trim();

  final dueTime = detectOptionalTime(working);
  final cleanTitle = working.replaceAll(RegExp(r'\s{2,}'), ' ').trim();

  return QuickParsedTask(
    title: cleanTitle.isEmpty ? raw.trim() : cleanTitle,
    dueDate: dueDate,
    dueTime: dueTime,
    timeEstimateMs: estMs,
    tagIds: tags,
  );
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
