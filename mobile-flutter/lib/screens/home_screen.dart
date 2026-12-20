import 'dart:async';
import 'package:flutter/material.dart';
import '../models/deck_models.dart';
import '../services/deck_storage.dart';
import '../services/native_bridge.dart';
import '../services/updater_service.dart';
import '../theme/deck_themes.dart';
import '../widgets/note_deck.dart';
import '../widgets/update_dialog.dart';
import 'create_edit_screen.dart';
import 'focus_screen.dart';
import 'planner_boards_screen.dart';
import 'settings_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final GlobalKey<ScaffoldState> _scaffoldKey = GlobalKey<ScaffoldState>();

  DeckData _data = DeckData.initial();
  bool _loaded = false;
  String _activeView = '__today'; // __today | __planner | __schedule | __boards | __notes | __focus | __tag:x | listId
  bool _showSearch = false;
  bool _completedExpanded = false;
  String _appVersion = '3.2.0';
  final TextEditingController _searchCtrl = TextEditingController();

  String? _activeTaskId;
  bool _isTracking = false;
  Timer? _trackTimer;
  int _trackSaveCounter = 0;

  DeckData? _undoSnapshot;
  int _undoSec = 0;
  String _undoLabel = '';
  Timer? _undoTimer;

  @override
  void initState() {
    super.initState();
    _initApp();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    _undoTimer?.cancel();
    _trackTimer?.cancel();
    super.dispose();
  }

  Future<void> _initApp() async {
    NativeBridge.registerCallbacks(
      onDataChanged: _reloadFromDisk,
      onQuickAdd: () {
        if (mounted) _openCreateOrEdit(initialTab: _activeView == '__notes' ? 1 : 0);
      },
      onUpdateEvent: (_) {},
    );

    final ver = await NativeBridge.getAppVersion();
    final loaded = await DeckStorage.load();
    final quickAddFlag = await NativeBridge.consumeQuickAddExtra();

    if (!mounted) return;
    setState(() {
      _appVersion = ver;
      _data = loaded;
      _loaded = true;
    });

    if (quickAddFlag) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _openCreateOrEdit());
    }

    Future.delayed(const Duration(seconds: 6), () async {
      final info = await UpdaterService.checkUpdates();
      if (mounted && info.available) {
        showDialog<void>(
          context: context,
          builder: (_) => UpdateDialog(
            updateInfo: info,
            theme: themeByKey(_data.settings.theme),
          ),
        );
      }
    });
  }

  Future<void> _reloadFromDisk() async {
    final fresh = await DeckStorage.load();
    if (!mounted) return;
    setState(() => _data = fresh);
  }

  Future<void> _commit(DeckData next) async {
    setState(() => _data = next);
    await DeckStorage.save(next);
  }

  void _togglePlayTask(String taskId) {
    if (_activeTaskId == taskId && _isTracking) {
      _trackTimer?.cancel();
      setState(() => _isTracking = false);
      DeckStorage.save(_data);
      return;
    }

    _trackTimer?.cancel();
    setState(() {
      _activeTaskId = taskId;
      _isTracking = true;
    });
    _trackTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted || !_isTracking || _activeTaskId == null) return;
      _addTrackedTime(_activeTaskId!, 1000);
      _trackSaveCounter++;
      if (_trackSaveCounter % 10 == 0) {
        DeckStorage.save(_data);
      }
    });
  }

  void _addTrackedTime(String taskId, int deltaMs) {
    setState(() {
      _data = _data.copyWith(
        tasks: _data.tasks
            .map((t) => t.id == taskId
                ? t.copyWith(timeSpentMs: t.timeSpentMs + deltaMs)
                : t)
            .toList(),
      );
    });
  }

  void _triggerUndoBanner(DeckData previous, String label) {
    _undoTimer?.cancel();
    setState(() {
      _undoSnapshot = previous;
      _undoLabel = label;
      _undoSec = 5;
    });
    _undoTimer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) {
        t.cancel();
        return;
      }
      if (_undoSec <= 1) {
        t.cancel();
        setState(() {
          _undoSnapshot = null;
          _undoSec = 0;
        });
      } else {
        setState(() => _undoSec--);
      }
    });
  }

  void _restoreUndo() {
    final snap = _undoSnapshot;
    if (snap == null) return;
    _undoTimer?.cancel();
    setState(() {
      _undoSnapshot = null;
      _undoSec = 0;
    });
    _commit(snap);
  }

  Future<void> _openCreateOrEdit({
    int? initialTab,
    TaskItem? task,
    NoteItem? note,
  }) async {
    final th = themeByKey(_data.settings.theme);
    final defList = _data.lists.any((l) => l.id == _activeView)
        ? _activeView
        : _data.lists.first.id;
    final res = await Navigator.push<CreateEditResult>(
      context,
      MaterialPageRoute(
        builder: (_) => CreateEditScreen(
          theme: th,
          lists: _data.lists,
          defaultListId: defList,
          initialTab: initialTab ?? (_activeView == '__notes' ? 1 : 0),
          defaultInToday: _activeView == '__today',
          existingTask: task,
          existingNote: note,
        ),
      ),
    );
    if (res == null) return;

    if (res.deleted) {
      final prev = _data;
      if (res.task != null) {
        _triggerUndoBanner(prev, 'Deleted "${res.task!.title}"');
        await _commit(_data.copyWith(
          tasks: _data.tasks.where((t) => t.id != res.task!.id).toList(),
        ));
      } else if (res.note != null) {
        _triggerUndoBanner(prev, 'Deleted note');
        await _commit(_data.copyWith(
          notes: _data.notes.where((n) => n.id != res.note!.id).toList(),
        ));
      }
      return;
    }

    if (res.task != null) {
      final incoming = res.task!;
      final exists = _data.tasks.any((t) => t.id == incoming.id);
      final nextTasks = exists
          ? _data.tasks.map((t) => t.id == incoming.id ? incoming : t).toList()
          : [incoming, ..._data.tasks];
      await _commit(_data.copyWith(tasks: nextTasks));
    } else if (res.note != null) {
      final incoming = res.note!;
      final exists = _data.notes.any((n) => n.id == incoming.id);
      final nextNotes = exists
          ? _data.notes.map((n) => n.id == incoming.id ? incoming : n).toList()
          : [incoming, ..._data.notes];
      setState(() => _activeView = '__notes');
      await _commit(_data.copyWith(notes: nextNotes));
    }
  }

  Future<void> _promptAddList() async {
    final ctrl = TextEditingController();
    var chosenIcon = '📁';
    const icons = ['📁', '🎬', '📚', '🛒', '💼', '🎯', '🎵', '🏠'];
    final th = themeByKey(_data.settings.theme);

    await showDialog<void>(
      context: context,
      builder: (_) => StatefulBuilder(
        builder: (ctx, setModalState) => AlertDialog(
          backgroundColor: th.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: BorderSide(color: th.border),
          ),
          title: Text('New Project', style: TextStyle(color: th.text, fontWeight: FontWeight.w700)),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Wrap(
                spacing: 6,
                children: icons.map((ic) {
                  final sel = ic == chosenIcon;
                  return GestureDetector(
                    onTap: () => setModalState(() => chosenIcon = ic),
                    child: Container(
                      padding: const EdgeInsets.all(6),
                      decoration: BoxDecoration(
                        color: sel ? th.accent : th.card,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(ic, style: const TextStyle(fontSize: 16)),
                    ),
                  );
                }).toList(),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: ctrl,
                autofocus: true,
                style: TextStyle(color: th.text),
                decoration: InputDecoration(
                  hintText: 'e.g. Movies, Work, Coding',
                  hintStyle: TextStyle(color: th.muted),
                  filled: true,
                  fillColor: th.card,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: Text('Cancel', style: TextStyle(color: th.muted)),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
              onPressed: () {
                final name = ctrl.text.trim();
                if (name.isEmpty) return;
                final newList = TaskList(
                  id: 'list-${DateTime.now().millisecondsSinceEpoch}',
                  name: name,
                  icon: chosenIcon,
                  color: '#29A1AA',
                  createdAt: DateTime.now().toIso8601String(),
                );
                Navigator.pop(ctx);
                _commit(_data.copyWith(lists: [..._data.lists, newList]));
                setState(() => _activeView = newList.id);
              },
              child: const Text('Create'),
            ),
          ],
        ),
      ),
    );
  }

  void _openDailySummary() {
    final th = themeByKey(_data.settings.theme);
    final todayStr = formatLocalDate(DateTime.now());
    final doneToday = _data.tasks
        .where((t) => t.completed && (t.completedAt?.startsWith(todayStr) == true || t.inToday))
        .toList();
    final totalMs = _data.tasks.fold<int>(0, (acc, t) => acc + t.timeSpentMs);

    showDialog<void>(
      context: context,
      builder: (_) => AlertDialog(
        backgroundColor: th.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: BorderSide(color: th.border),
        ),
        title: Text('Daily Summary', style: TextStyle(color: th.text, fontWeight: FontWeight.w700)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('${doneToday.length} completed today • ${formatDurationShort(totalMs)} tracked',
                style: TextStyle(color: th.todayColor, fontWeight: FontWeight.w600, fontSize: 13)),
            const SizedBox(height: 10),
            if (doneToday.isEmpty)
              Text('Finish tasks or run Focus Mode sessions to build your daily log.',
                  style: TextStyle(color: th.muted, fontSize: 12.5))
            else
              ...doneToday.take(6).map((t) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 3),
                    child: Text('✓ ${t.title}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(color: th.text, fontSize: 12.5)),
                  )),
          ],
        ),
        actions: [
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: th.accent, foregroundColor: th.accentText),
            onPressed: () => Navigator.pop(context),
            child: const Text('Done for Today'),
          ),
        ],
      ),
    );
  }

  Future<void> _openSettings() async {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => SettingsScreen(
          data: _data,
          appVersion: _appVersion,
          onUpdateSettings: (nextSettings) => _commit(_data.copyWith(settings: nextSettings)),
          onRestoreData: (restored) => _commit(restored),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final th = themeByKey(_data.settings.theme);
    final todayStr = formatLocalDate(DateTime.now());

    if (!_loaded) {
      return Scaffold(
        backgroundColor: th.bg,
        body: Center(child: CircularProgressIndicator(color: th.accent)),
      );
    }

    final activeTask = _activeTaskId != null
        ? _data.tasks.cast<TaskItem?>().firstWhere((t) => t?.id == _activeTaskId, orElse: () => null)
        : null;

    final viewTitle = switch (_activeView) {
      '__today' => 'Today',
      '__planner' => 'Planner',
      '__schedule' => 'Schedule',
      '__boards' => 'Boards',
      '__notes' => 'Notes Deck',
      '__focus' => 'Focus Mode',
      _ when _activeView.startsWith('__tag:') => '#${_activeView.substring(6)}',
      _ => _data.lists.firstWhere((l) => l.id == _activeView, orElse: () => _data.lists.first).name,
    };

    return Scaffold(
      key: _scaffoldKey,
      backgroundColor: th.bg,
      drawer: _buildDrawer(th, todayStr),
      body: SafeArea(
        child: Stack(
          children: [
            Column(
              children: [
                // Top Super Productivity Header Bar
                Container(
                  padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
                  decoration: BoxDecoration(
                    color: th.surface,
                    border: Border(bottom: BorderSide(color: th.border)),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              viewTitle,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(color: th.text, fontSize: 18, fontWeight: FontWeight.w800),
                            ),
                            if (activeTask != null)
                              Text(
                                '${_isTracking ? '● ' : '❚❚ '}${activeTask.title} • ${formatDurationShort(activeTask.timeSpentMs)}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  color: _isTracking ? th.trackAccent : th.muted,
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                          ],
                        ),
                      ),
                      if (activeTask != null)
                        IconButton(
                          onPressed: () => _togglePlayTask(activeTask.id),
                          icon: Icon(
                            _isTracking ? Icons.pause_circle_filled_rounded : Icons.play_circle_filled_rounded,
                            color: th.trackAccent,
                          ),
                        ),
                      IconButton(
                        onPressed: _openDailySummary,
                        icon: Icon(Icons.auto_awesome_outlined, color: th.todayColor, size: 20),
                        tooltip: 'Finish Day',
                      ),
                      IconButton(
                        onPressed: () {
                          setState(() {
                            _showSearch = !_showSearch;
                            if (!_showSearch) _searchCtrl.clear();
                          });
                        },
                        icon: Icon(_showSearch ? Icons.close_rounded : Icons.search_rounded, color: th.text, size: 20),
                      ),
                      IconButton(
                        onPressed: _openSettings,
                        icon: Icon(Icons.settings_outlined, color: th.text, size: 20),
                      ),
                    ],
                  ),
                ),

                if (_showSearch)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 8, 14, 4),
                    child: TextField(
                      controller: _searchCtrl,
                      onChanged: (_) => setState(() {}),
                      style: TextStyle(color: th.text, fontSize: 13.5),
                      decoration: InputDecoration(
                        hintText: 'Search tasks or notes...',
                        hintStyle: TextStyle(color: th.muted),
                        prefixIcon: Icon(Icons.search_rounded, color: th.muted, size: 18),
                        filled: true,
                        fillColor: th.card,
                        isDense: true,
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: th.border)),
                      ),
                    ),
                  ),

                Expanded(child: _buildBodyContent(th, todayStr)),
              ],
            ),

            if (_undoSnapshot != null)
              Positioned(
                left: 16,
                right: 16,
                bottom: 12,
                child: Material(
                  color: th.surface,
                  elevation: 10,
                  borderRadius: BorderRadius.circular(16),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: th.accent),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            _undoLabel,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(color: th.text, fontSize: 12.5, fontWeight: FontWeight.w500),
                          ),
                        ),
                        TextButton(
                          onPressed: _restoreUndo,
                          child: Text('UNDO (${_undoSec}s)', style: TextStyle(color: th.accent, fontWeight: FontWeight.w800)),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),

      // Super Productivity Style Bottom Nav Bar
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: th.surface,
          border: Border(top: BorderSide(color: th.border)),
        ),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 60,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _bottomNavBtn(Icons.wb_sunny_outlined, 'Today', _activeView == '__today', th.todayColor, th,
                    () => setState(() => _activeView = '__today')),
                _bottomNavBtn(Icons.calendar_view_day_outlined, 'Planner', _activeView == '__planner', th.accent, th,
                    () => setState(() => _activeView = '__planner')),
                GestureDetector(
                  onTap: () => _openCreateOrEdit(),
                  child: Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: th.accent,
                      shape: BoxShape.circle,
                    ),
                    child: Icon(Icons.add_rounded, color: th.accentText, size: 26),
                  ),
                ),
                _bottomNavBtn(Icons.rocket_launch_outlined, 'Focus', _activeView == '__focus', th.trackAccent, th,
                    () => setState(() => _activeView = '__focus')),
                _bottomNavBtn(Icons.menu_rounded, 'Menu', false, th.text, th,
                    () => _scaffoldKey.currentState?.openDrawer()),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _bottomNavBtn(
    IconData icon,
    String label,
    bool active,
    Color activeColor,
    DeckThemeSpec th,
    VoidCallback onTap,
  ) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 21, color: active ? activeColor : th.muted),
            const SizedBox(height: 2),
            Text(
              label,
              style: TextStyle(
                color: active ? activeColor : th.muted,
                fontSize: 10.5,
                fontWeight: active ? FontWeight.w700 : FontWeight.w500,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildDrawer(DeckThemeSpec th, String todayStr) {
    final todayCount = _data.tasks.where((t) => !t.completed && (t.inToday || t.dueDate == todayStr)).length;
    final tagSet = <String>{};
    for (final t in _data.tasks) {
      tagSet.addAll(t.tagIds);
    }

    return Drawer(
      backgroundColor: th.surface,
      child: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 24),
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              child: Row(
                children: [
                  Image.asset('assets/icon.png', width: 26, height: 26),
                  const SizedBox(width: 10),
                  Text('D-Deck', style: TextStyle(color: th.text, fontSize: 17, fontWeight: FontWeight.w800)),
                  const Spacer(),
                  Text('v$_appVersion', style: TextStyle(color: th.muted, fontSize: 11)),
                ],
              ),
            ),
            const Divider(),
            _drawerTile(Icons.wb_sunny_outlined, 'Today', th.todayColor, _activeView == '__today', th,
                count: todayCount, onTap: () { Navigator.pop(context); setState(() => _activeView = '__today'); }),
            _drawerTile(Icons.calendar_view_day_outlined, 'Planner', th.todayColor, _activeView == '__planner', th,
                onTap: () { Navigator.pop(context); setState(() => _activeView = '__planner'); }),
            _drawerTile(Icons.schedule_rounded, 'Schedule', const Color(0xFF29A1AA), _activeView == '__schedule', th,
                onTap: () { Navigator.pop(context); setState(() => _activeView = '__schedule'); }),
            _drawerTile(Icons.view_kanban_outlined, 'Boards', th.trackAccent, _activeView == '__boards', th,
                onTap: () { Navigator.pop(context); setState(() => _activeView = '__boards'); }),
            _drawerTile(Icons.sticky_note_2_outlined, 'Notes Deck', const Color(0xFFA05DB1), _activeView == '__notes', th,
                count: _data.notes.length, onTap: () { Navigator.pop(context); setState(() => _activeView = '__notes'); }),
            _drawerTile(Icons.rocket_launch_outlined, 'Focus Mode', th.trackAccent, _activeView == '__focus', th,
                onTap: () { Navigator.pop(context); setState(() => _activeView = '__focus'); }),
            const Divider(),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              child: Row(
                children: [
                  Text('PROJECTS', style: TextStyle(color: th.muted, fontSize: 11, fontWeight: FontWeight.w700)),
                  const Spacer(),
                  IconButton(
                    icon: Icon(Icons.add_rounded, size: 18, color: th.accent),
                    onPressed: () {
                      Navigator.pop(context);
                      _promptAddList();
                    },
                  ),
                ],
              ),
            ),
            ..._data.lists.map((l) {
              final cnt = _data.tasks.where((t) => t.listId == l.id && !t.completed).length;
              return _drawerTile(Icons.folder_outlined, '${l.icon} ${l.name}', const Color(0xFF29A1AA), _activeView == l.id, th,
                  count: cnt, onTap: () { Navigator.pop(context); setState(() => _activeView = l.id); });
            }),
            if (tagSet.isNotEmpty) ...[
              const Divider(),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                child: Text('TAGS', style: TextStyle(color: th.muted, fontSize: 11, fontWeight: FontWeight.w700)),
              ),
              ...tagSet.map((tg) => _drawerTile(
                    Icons.tag_rounded,
                    '#$tg',
                    const Color(0xFFA05DB1),
                    _activeView == '__tag:$tg',
                    th,
                    onTap: () {
                      Navigator.pop(context);
                      setState(() => _activeView = '__tag:$tg');
                    },
                  )),
            ],
            const Divider(),
            _drawerTile(Icons.settings_outlined, 'Settings & Audio', th.muted, false, th, onTap: () {
              Navigator.pop(context);
              _openSettings();
            }),
          ],
        ),
      ),
    );
  }

  Widget _drawerTile(
    IconData icon,
    String label,
    Color iconColor,
    bool active,
    DeckThemeSpec th, {
    int? count,
    required VoidCallback onTap,
  }) {
    return ListTile(
      dense: true,
      selected: active,
      selectedTileColor: th.accent.withValues(alpha: 0.16),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      leading: Icon(icon, size: 19, color: iconColor),
      title: Text(label, style: TextStyle(color: th.text, fontSize: 13.5, fontWeight: active ? FontWeight.w700 : FontWeight.w500)),
      trailing: count != null ? Text('$count', style: TextStyle(color: th.muted, fontSize: 12)) : null,
      onTap: onTap,
    );
  }

  Widget _buildBodyContent(DeckThemeSpec th, String todayStr) {
    if (_activeView == '__focus') {
      return FocusView(
        theme: th,
        settings: _data.settings,
        tasks: _data.tasks,
        activeTaskId: _activeTaskId,
        onSelectTask: (id) => setState(() => _activeTaskId = id),
        onLogTime: _addTrackedTime,
      );
    }

    if (_activeView == '__planner' || _activeView == '__boards' || _activeView == '__schedule') {
      return PlannerBoardsView(
        mode: _activeView.substring(2),
        theme: th,
        tasks: _data.tasks,
        lists: _data.lists,
        onTapTask: (t) => _openCreateOrEdit(task: t),
        onToggleTask: (id) {
          _commit(_data.copyWith(
            tasks: _data.tasks
                .map((t) => t.id == id
                    ? t.copyWith(
                        completed: !t.completed,
                        boardStatus: !t.completed ? 'done' : 'todo',
                        completedAt: !t.completed ? DateTime.now().toIso8601String() : null,
                      )
                    : t)
                .toList(),
          ));
        },
        onUpdateTask: (updated) => _commit(_data.copyWith(
          tasks: _data.tasks.map((t) => t.id == updated.id ? updated : t).toList(),
        )),
      );
    }

    if (_activeView == '__notes') {
      final q = _searchCtrl.text.trim().toLowerCase();
      final filteredNotes = q.isEmpty
          ? _data.notes
          : _data.notes.where((n) => n.content.toLowerCase().contains(q)).toList();
      return Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
        child: NoteDeck(
          notes: filteredNotes,
          theme: th,
          onTapNote: (n) => _openCreateOrEdit(note: n),
        ),
      );
    }

    // Flat Super Productivity Task Rows
    final q = _searchCtrl.text.trim().toLowerCase();
    final filtered = _data.tasks.where((t) {
      if (_activeView == '__today') {
        if (!t.inToday && t.dueDate != todayStr) return false;
      } else if (_activeView.startsWith('__tag:')) {
        if (!t.tagIds.contains(_activeView.substring(6))) return false;
      } else {
        if (t.listId != _activeView) return false;
      }
      if (q.isNotEmpty) return t.title.toLowerCase().contains(q);
      return true;
    }).toList();

    final pending = filtered.where((t) => !t.completed).toList()
      ..sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
    final done = filtered.where((t) => t.completed).toList();

    if (filtered.isEmpty) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.wb_sunny_outlined, size: 46, color: th.todayColor.withValues(alpha: 0.55)),
            const SizedBox(height: 10),
            Text('Nothing here yet', style: TextStyle(color: th.text, fontSize: 16, fontWeight: FontWeight.w700)),
            const SizedBox(height: 4),
            Text('Tap + below to add a task.', style: TextStyle(color: th.muted, fontSize: 13)),
          ],
        ),
      );
    }

    return ListView(
      padding: const EdgeInsets.only(bottom: 90),
      children: [
        ...pending.map((task) => _taskRow(task, th, todayStr)),
        if (done.isNotEmpty) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
            child: Row(
              children: [
                GestureDetector(
                  onTap: () => setState(() => _completedExpanded = !_completedExpanded),
                  child: Text(
                    '${_completedExpanded ? '▾' : '▸'} Done (${done.length})',
                    style: TextStyle(color: th.muted, fontSize: 12.5, fontWeight: FontWeight.w700),
                  ),
                ),
                const Spacer(),
                TextButton(
                  onPressed: () {
                    final prev = _data;
                    final removeIds = done.map((e) => e.id).toSet();
                    _triggerUndoBanner(prev, 'Cleared ${done.length} done item(s)');
                    _commit(_data.copyWith(
                      tasks: _data.tasks.where((t) => !removeIds.contains(t.id)).toList(),
                    ));
                  },
                  child: const Text('Clear Done', style: TextStyle(color: Color(0xFFFB7185), fontSize: 12)),
                ),
              ],
            ),
          ),
          if (_completedExpanded) ...done.map((task) => _taskRow(task, th, todayStr)),
        ],
      ],
    );
  }

  Widget _taskRow(TaskItem task, DeckThemeSpec th, String todayStr) {
    final trackingThis = _activeTaskId == task.id && _isTracking;
    final subDone = task.subTasks.where((s) => s.completed).length;

    return Dismissible(
      key: ValueKey(task.id),
      direction: DismissDirection.endToStart,
      background: Container(
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.only(right: 20),
        color: const Color(0xFFCF6679).withValues(alpha: 0.25),
        child: const Icon(Icons.delete_outline_rounded, color: Color(0xFFFB7185)),
      ),
      onDismissed: (_) {
        final prev = _data;
        _triggerUndoBanner(prev, 'Deleted "${task.title}"');
        _commit(_data.copyWith(tasks: _data.tasks.where((t) => t.id != task.id).toList()));
      },
      child: InkWell(
        onTap: () => _openCreateOrEdit(task: task),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
          decoration: BoxDecoration(
            color: trackingThis ? th.trackAccent.withValues(alpha: 0.14) : Colors.transparent,
            border: Border(
              left: BorderSide(
                color: trackingThis ? th.trackAccent : (task.pinned ? th.accent : Colors.transparent),
                width: 3,
              ),
              bottom: BorderSide(color: th.border.withValues(alpha: 0.5)),
            ),
          ),
          child: Row(
            children: [
              GestureDetector(
                onTap: () {
                  if (trackingThis) _togglePlayTask(task.id);
                  _commit(_data.copyWith(
                    tasks: _data.tasks
                        .map((t) => t.id == task.id
                            ? t.copyWith(
                                completed: !t.completed,
                                boardStatus: !t.completed ? 'done' : 'todo',
                                completedAt: !t.completed ? DateTime.now().toIso8601String() : null,
                              )
                            : t)
                        .toList(),
                  ));
                },
                child: Container(
                  width: 22,
                  height: 22,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: task.completed ? const Color(0xFF4CAF50) : Colors.transparent,
                    border: Border.all(
                      color: task.completed ? const Color(0xFF4CAF50) : th.muted,
                      width: 1.6,
                    ),
                  ),
                  child: task.completed ? const Icon(Icons.check_rounded, size: 14, color: Colors.white) : null,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      task.title,
                      style: TextStyle(
                        color: th.text,
                        fontSize: 14.5,
                        fontWeight: FontWeight.w500,
                        decoration: task.completed ? TextDecoration.lineThrough : null,
                      ),
                    ),
                    if (task.dueTime != null ||
                        task.timeSpentMs > 0 ||
                        task.timeEstimateMs > 0 ||
                        task.subTasks.isNotEmpty ||
                        task.tagIds.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Wrap(
                          spacing: 8,
                          children: [
                            if (task.dueTime != null || task.dueDate != null)
                              Text(
                                '🔔 ${task.dueDate == todayStr ? 'Today' : (task.dueDate ?? '')} ${task.dueTime ?? ''}',
                                style: TextStyle(color: th.accent, fontSize: 11, fontWeight: FontWeight.w600),
                              ),
                            if (task.subTasks.isNotEmpty)
                              Text('☑ $subDone/${task.subTasks.length}', style: TextStyle(color: th.muted, fontSize: 11)),
                            if (task.timeSpentMs > 0 || task.timeEstimateMs > 0)
                              Text(
                                '${formatDurationShort(task.timeSpentMs)}${task.timeEstimateMs > 0 ? ' / ${formatDurationShort(task.timeEstimateMs)}' : ''}',
                                style: TextStyle(
                                  color: trackingThis ? th.trackAccent : th.muted,
                                  fontSize: 11,
                                  fontFamily: 'monospace',
                                ),
                              ),
                            ...task.tagIds.map((tg) => Text('#$tg', style: const TextStyle(color: Color(0xFFA05DB1), fontSize: 11))),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
              if (!task.completed)
                IconButton(
                  onPressed: () => _togglePlayTask(task.id),
                  icon: Icon(
                    trackingThis ? Icons.pause_circle_filled_rounded : Icons.play_arrow_rounded,
                    color: trackingThis ? th.trackAccent : th.muted,
                    size: 22,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
