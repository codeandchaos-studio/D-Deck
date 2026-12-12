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
import 'settings_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  DeckData _data = DeckData.initial();
  bool _loaded = false;
  int _activeTab = 0; // 0 = TASKS, 1 = NOTES
  String _selectedListId = '__all';
  bool _showSearch = false;
  bool _completedExpanded = false;
  String _appVersion = '3.0.2';
  UpdateInfo? _pendingUpdate;
  final TextEditingController _searchCtrl = TextEditingController();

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
    super.dispose();
  }

  Future<void> _initApp() async {
    NativeBridge.registerCallbacks(
      onDataChanged: _reloadFromDisk,
      onQuickAdd: () {
        if (mounted) _openCreateOrEdit(initialTab: _activeTab);
      },
      onUpdateEvent: (_) {},
    );

    final ver = await NativeBridge.getAppVersion();
    final savedTab = await DeckStorage.loadSavedTab();
    final loaded = await DeckStorage.load();
    final quickAddFlag = await NativeBridge.consumeQuickAddExtra();

    if (!mounted) return;
    setState(() {
      _appVersion = ver;
      _activeTab = savedTab.clamp(0, 1);
      _data = loaded;
      _loaded = true;
    });

    if (quickAddFlag) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _openCreateOrEdit());
    }

    Future.delayed(const Duration(seconds: 6), () async {
      final info = await UpdaterService.checkUpdates();
      if (mounted && info.available) {
        setState(() => _pendingUpdate = info);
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

  String _greeting() {
    final h = DateTime.now().hour;
    if (h < 12) return 'Hi, Good Morning';
    if (h < 17) return 'Hi, Good Afternoon';
    return 'Hi, Good Evening';
  }

  Future<void> _openCreateOrEdit({
    int? initialTab,
    TaskItem? task,
    NoteItem? note,
  }) async {
    final th = themeByKey(_data.settings.theme);
    final res = await Navigator.push<CreateEditResult>(
      context,
      MaterialPageRoute(
        builder: (_) => CreateEditScreen(
          theme: th,
          lists: _data.lists,
          defaultListId: _selectedListId == '__all' ? _data.lists.first.id : _selectedListId,
          initialTab: initialTab ?? _activeTab,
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
      setState(() => _activeTab = 1);
      await DeckStorage.saveTab(1);
      await _commit(_data.copyWith(notes: nextNotes));
    }
  }

  Future<void> _promptAddList() async {
    final ctrl = TextEditingController();
    var chosenIcon = '🎬';
    const icons = ['🎬', '📋', '📚', '🛒', '💼', '🎯', '🎵', '🏠'];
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
          title: Text('New List', style: TextStyle(color: th.text, fontWeight: FontWeight.w700)),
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
                  hintText: 'e.g. Movies, Books, Shopping',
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
                  createdAt: DateTime.now().toIso8601String(),
                );
                Navigator.pop(ctx);
                setState(() => _selectedListId = newList.id);
                _commit(_data.copyWith(lists: [..._data.lists, newList]));
              },
              child: const Text('Create'),
            ),
          ],
        ),
      ),
    );
  }

  String _formatDueLabel(TaskItem t) {
    final parts = <String>[
      if (t.dueDate != null) t.dueDate!,
      if (t.dueTime != null) t.dueTime!,
    ];
    return parts.join(' • ');
  }

  @override
  Widget build(BuildContext context) {
    final th = themeByKey(_data.settings.theme);

    if (!_loaded) {
      return Scaffold(
        backgroundColor: th.bg,
        body: Center(child: CircularProgressIndicator(color: th.accent)),
      );
    }

    final query = _searchCtrl.text.trim().toLowerCase();
    final filteredTasks = _data.tasks.where((t) {
      if (_selectedListId != '__all' && t.listId != _selectedListId) return false;
      if (query.isNotEmpty && !t.title.toLowerCase().contains(query)) return false;
      return true;
    }).toList();

    final pendingTasks = filteredTasks.where((t) => !t.completed).toList()
      ..sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
    final completedTasks = filteredTasks.where((t) => t.completed).toList();

    return Scaffold(
      backgroundColor: th.bg,
      floatingActionButton: FloatingActionButton(
        backgroundColor: th.accent,
        foregroundColor: th.accentText,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        onPressed: () => _openCreateOrEdit(initialTab: _activeTab),
        child: const Icon(Icons.add_rounded, size: 28),
      ),
      body: Container(
        decoration: BoxDecoration(
          gradient: RadialGradient(
            center: const Alignment(-0.75, -0.85),
            radius: 1.1,
            colors: [th.glowTop, th.bg],
          ),
        ),
        child: SafeArea(
          child: Stack(
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Hero Top Greeting Bar (Taskee style + D-Deck Branding)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 16, 16, 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Plan your Day !',
                              style: TextStyle(
                                color: th.text,
                                fontSize: 22,
                                fontWeight: FontWeight.w800,
                                letterSpacing: -0.4,
                              ),
                            ),
                            Row(
                              children: [
                                if (_pendingUpdate != null)
                                  IconButton(
                                    onPressed: () {
                                      showDialog<void>(
                                        context: context,
                                        builder: (_) => UpdateDialog(
                                          updateInfo: _pendingUpdate!,
                                          theme: th,
                                        ),
                                      );
                                    },
                                    icon: Icon(Icons.system_update_rounded, color: th.accent, size: 22),
                                    tooltip: 'Update available',
                                  ),
                                IconButton(
                                  onPressed: () => setState(() => _showSearch = !_showSearch),
                                  icon: Icon(
                                    Icons.search_rounded,
                                    color: _showSearch ? th.accent : th.muted,
                                  ),
                                ),
                                IconButton(
                                  onPressed: () {
                                    Navigator.push<void>(
                                      context,
                                      MaterialPageRoute(
                                        builder: (_) => SettingsScreen(
                                          data: _data,
                                          appVersion: _appVersion,
                                          onUpdateSettings: (s) => _commit(_data.copyWith(settings: s)),
                                          onRestoreData: (d) => _commit(d),
                                        ),
                                      ),
                                    );
                                  },
                                  icon: Icon(Icons.settings_outlined, color: th.muted),
                                ),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            ClipRRect(
                              borderRadius: const BorderRadius.only(
                                topLeft: Radius.circular(24),
                                bottomLeft: Radius.circular(24),
                                bottomRight: Radius.circular(24),
                                topRight: Radius.circular(10),
                              ),
                              child: Image.asset('assets/icon.png', width: 46, height: 46),
                            ),
                            const SizedBox(width: 14),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(_greeting(), style: TextStyle(color: th.muted, fontSize: 13)),
                                Text(
                                  _data.settings.displayName,
                                  style: TextStyle(color: th.text, fontSize: 18, fontWeight: FontWeight.w700),
                                ),
                              ],
                            ),
                            const SizedBox(width: 12),
                            GestureDetector(
                              onTap: () {
                                final nextTab = _activeTab == 0 ? 1 : 0;
                                setState(() => _activeTab = nextTab);
                                DeckStorage.saveTab(nextTab);
                              },
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                decoration: BoxDecoration(
                                  color: th.text.withValues(alpha: 0.08),
                                  borderRadius: BorderRadius.circular(20),
                                ),
                                child: Icon(Icons.arrow_forward_rounded, color: th.muted, size: 16),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),

                  if (_showSearch)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
                      child: TextField(
                        controller: _searchCtrl,
                        autofocus: true,
                        onChanged: (_) => setState(() {}),
                        style: TextStyle(color: th.text, fontSize: 14),
                        decoration: InputDecoration(
                          hintText: 'Search tasks...',
                          hintStyle: TextStyle(color: th.muted),
                          prefixIcon: Icon(Icons.search, color: th.muted, size: 18),
                          suffixIcon: _searchCtrl.text.isNotEmpty
                              ? IconButton(
                                  icon: Icon(Icons.close, color: th.muted, size: 18),
                                  onPressed: () {
                                    _searchCtrl.clear();
                                    setState(() {});
                                  },
                                )
                              : null,
                          filled: true,
                          fillColor: th.card,
                          isDense: true,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: BorderSide(color: th.border),
                          ),
                        ),
                      ),
                    ),

                  // Taskee Pill Tab Switcher (TASKS | NOTES)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 6, 20, 10),
                    child: Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        color: th.surface,
                        borderRadius: BorderRadius.circular(30),
                        border: Border.all(color: th.border),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: ['TASKS', 'NOTES'].asMap().entries.map((e) {
                          final active = _activeTab == e.key;
                          return GestureDetector(
                            onTap: () {
                              setState(() => _activeTab = e.key);
                              DeckStorage.saveTab(e.key);
                            },
                            child: AnimatedContainer(
                              duration: const Duration(milliseconds: 180),
                              padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 9),
                              decoration: BoxDecoration(
                                color: active ? th.muted.withValues(alpha: 0.25) : Colors.transparent,
                                borderRadius: BorderRadius.circular(24),
                              ),
                              child: Text(
                                e.value,
                                style: TextStyle(
                                  color: active ? th.text : th.muted,
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 0.6,
                                ),
                              ),
                            ),
                          );
                        }).toList(),
                      ),
                    ),
                  ),

                  // Main Content Area
                  if (_activeTab == 0) ...[
                    // Custom List Filter Chips (Quick Tasks, Movies, etc.)
                    SizedBox(
                      height: 40,
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        padding: const EdgeInsets.symmetric(horizontal: 20),
                        children: [
                          _ListPill(
                            label: 'All',
                            selected: _selectedListId == '__all',
                            theme: th,
                            onTap: () => setState(() => _selectedListId = '__all'),
                          ),
                          ..._data.lists.map((l) => _ListPill(
                                label: '${l.icon} ${l.name}',
                                selected: _selectedListId == l.id,
                                theme: th,
                                onTap: () => setState(() => _selectedListId = l.id),
                                onDelete: l.id == 'inbox'
                                    ? null
                                    : () {
                                        final prev = _data;
                                        _triggerUndoBanner(prev, 'Deleted list "${l.name}"');
                                        if (_selectedListId == l.id) _selectedListId = '__all';
                                        _commit(_data.copyWith(
                                          lists: _data.lists.where((x) => x.id != l.id).toList(),
                                          tasks: _data.tasks.where((t) => t.listId != l.id).toList(),
                                        ));
                                      },
                              )),
                          Padding(
                            padding: const EdgeInsets.only(left: 4),
                            child: ActionChip(
                              backgroundColor: th.card,
                              side: BorderSide(color: th.border),
                              label: Text('+ List', style: TextStyle(color: th.accent, fontWeight: FontWeight.w700, fontSize: 12)),
                              onPressed: _promptAddList,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),

                    // Tactile Task Cards (Swipe to delete + Tap to edit + Completed Drawer)
                    Expanded(
                      child: pendingTasks.isEmpty && completedTasks.isEmpty
                          ? Center(
                              child: Padding(
                                padding: const EdgeInsets.all(32),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(Icons.check_circle_outline_rounded, size: 52, color: th.muted.withValues(alpha: 0.45)),
                                    const SizedBox(height: 12),
                                    Text('All clear', style: TextStyle(color: th.text, fontSize: 16, fontWeight: FontWeight.w600)),
                                    const SizedBox(height: 4),
                                    Text(
                                      'Tap + below to add a task or movie item.',
                                      style: TextStyle(color: th.muted, fontSize: 13),
                                    ),
                                  ],
                                ),
                              ),
                            )
                          : ListView(
                              padding: const EdgeInsets.fromLTRB(20, 4, 20, 96),
                              children: [
                                ...pendingTasks.map((task) {
                                  final dueText = _formatDueLabel(task);
                                  final stripeColor = task.pinned
                                      ? th.accent
                                      : (dueText.isNotEmpty ? const Color(0xFFCF6679) : th.border);

                                  return Dismissible(
                                    key: Key('task_${task.id}'),
                                    direction: DismissDirection.endToStart,
                                    onDismissed: (_) {
                                      final prev = _data;
                                      _triggerUndoBanner(prev, 'Deleted "${task.title}"');
                                      _commit(_data.copyWith(
                                        tasks: _data.tasks.where((t) => t.id != task.id).toList(),
                                      ));
                                    },
                                    background: Container(
                                      margin: const EdgeInsets.symmetric(vertical: 6),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFCF6679),
                                        borderRadius: BorderRadius.circular(16),
                                      ),
                                      alignment: Alignment.centerRight,
                                      padding: const EdgeInsets.only(right: 20),
                                      child: const Icon(Icons.delete_outline_rounded, color: Colors.white),
                                    ),
                                    child: GestureDetector(
                                      onTap: () => _openCreateOrEdit(task: task),
                                      child: Container(
                                        margin: const EdgeInsets.symmetric(vertical: 6),
                                        decoration: BoxDecoration(
                                          color: th.card,
                                          borderRadius: BorderRadius.circular(16),
                                          border: Border.all(
                                            color: task.pinned ? th.accent : th.border,
                                          ),
                                        ),
                                        child: IntrinsicHeight(
                                          child: Row(
                                            children: [
                                              const SizedBox(width: 10),
                                              Checkbox(
                                                value: task.completed,
                                                activeColor: th.accent,
                                                checkColor: th.accentText,
                                                side: BorderSide(color: th.text.withValues(alpha: 0.7), width: 1.6),
                                                shape: const CircleBorder(),
                                                onChanged: (_) {
                                                  final updated = task.copyWith(
                                                    completed: true,
                                                    completedAt: DateTime.now().toIso8601String(),
                                                  );
                                                  _commit(_data.copyWith(
                                                    tasks: _data.tasks.map((t) => t.id == task.id ? updated : t).toList(),
                                                  ));
                                                },
                                              ),
                                              Expanded(
                                                child: Padding(
                                                  padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
                                                  child: Column(
                                                    crossAxisAlignment: CrossAxisAlignment.start,
                                                    mainAxisAlignment: MainAxisAlignment.center,
                                                    children: [
                                                      Text(
                                                        task.title,
                                                        maxLines: 2,
                                                        overflow: TextOverflow.ellipsis,
                                                        style: TextStyle(
                                                          color: th.text,
                                                          fontSize: 15,
                                                          fontWeight: FontWeight.w600,
                                                        ),
                                                      ),
                                                      if (dueText.isNotEmpty) ...[
                                                        const SizedBox(height: 4),
                                                        Text(
                                                          dueText,
                                                          style: TextStyle(color: th.muted, fontSize: 12),
                                                        ),
                                                      ],
                                                    ],
                                                  ),
                                                ),
                                              ),
                                              IconButton(
                                                onPressed: () {
                                                  final updated = task.copyWith(pinned: !task.pinned);
                                                  _commit(_data.copyWith(
                                                    tasks: _data.tasks.map((t) => t.id == task.id ? updated : t).toList(),
                                                  ));
                                                },
                                                icon: Icon(
                                                  task.pinned ? Icons.star_rounded : Icons.star_border_rounded,
                                                  size: 20,
                                                  color: task.pinned ? th.accent : th.muted.withValues(alpha: 0.6),
                                                ),
                                              ),
                                              Container(
                                                width: 6,
                                                margin: const EdgeInsets.symmetric(vertical: 6),
                                                decoration: BoxDecoration(
                                                  color: stripeColor,
                                                  borderRadius: const BorderRadius.only(
                                                    topRight: Radius.circular(12),
                                                    bottomRight: Radius.circular(12),
                                                  ),
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                    ),
                                  );
                                }),

                                if (completedTasks.isNotEmpty) ...[
                                  const SizedBox(height: 16),
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      InkWell(
                                        onTap: () => setState(() => _completedExpanded = !_completedExpanded),
                                        child: Padding(
                                          padding: const EdgeInsets.symmetric(vertical: 6),
                                          child: Row(
                                            children: [
                                              Icon(
                                                _completedExpanded
                                                    ? Icons.keyboard_arrow_down_rounded
                                                    : Icons.keyboard_arrow_right_rounded,
                                                color: th.muted,
                                              ),
                                              Text(
                                                'Completed (${completedTasks.length})',
                                                style: TextStyle(color: th.muted, fontWeight: FontWeight.w700, fontSize: 13),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                      TextButton(
                                        onPressed: () {
                                          final prev = _data;
                                          final removeIds = completedTasks.map((c) => c.id).toSet();
                                          _triggerUndoBanner(prev, 'Cleared ${completedTasks.length} completed items');
                                          _commit(_data.copyWith(
                                            tasks: _data.tasks.where((t) => !removeIds.contains(t.id)).toList(),
                                          ));
                                        },
                                        child: const Text('Clear Completed', style: TextStyle(color: Color(0xFFCF6679), fontSize: 12)),
                                      ),
                                    ],
                                  ),
                                  if (_completedExpanded)
                                    ...completedTasks.map((task) => GestureDetector(
                                          onTap: () {
                                            final updated = task.copyWith(completed: false);
                                            _commit(_data.copyWith(
                                              tasks: _data.tasks.map((t) => t.id == task.id ? updated : t).toList(),
                                            ));
                                          },
                                          child: Container(
                                            margin: const EdgeInsets.symmetric(vertical: 4),
                                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                                            decoration: BoxDecoration(
                                              color: th.card.withValues(alpha: 0.65),
                                              borderRadius: BorderRadius.circular(14),
                                              border: Border.all(color: th.border),
                                            ),
                                            child: Row(
                                              children: [
                                                Icon(Icons.check_circle_rounded, color: th.accent, size: 20),
                                                const SizedBox(width: 12),
                                                Expanded(
                                                  child: Text(
                                                    task.title,
                                                    maxLines: 1,
                                                    overflow: TextOverflow.ellipsis,
                                                    style: TextStyle(
                                                      color: th.muted,
                                                      decoration: TextDecoration.lineThrough,
                                                      fontSize: 14,
                                                    ),
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                        )),
                                ],
                              ],
                            ),
                    ),
                  ] else
                    Expanded(
                      child: NoteDeck(
                        notes: _data.notes,
                        theme: th,
                        onTapNote: (note) => _openCreateOrEdit(note: note),
                      ),
                    ),
                ],
              ),

              // 5-Second Undo Snackbar
              if (_undoSnapshot != null)
                Positioned(
                  left: 16,
                  right: 84,
                  bottom: 20,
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
                          const SizedBox(width: 8),
                          FilledButton(
                            style: FilledButton.styleFrom(
                              backgroundColor: th.accent,
                              foregroundColor: th.accentText,
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                              minimumSize: Size.zero,
                            ),
                            onPressed: _restoreUndo,
                            child: Text('Undo ($_undoSec)', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                          ),
                        ],
                      ),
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

class _ListPill extends StatelessWidget {
  final String label;
  final bool selected;
  final DeckThemeSpec theme;
  final VoidCallback onTap;
  final VoidCallback? onDelete;

  const _ListPill({
    required this.label,
    required this.selected,
    required this.theme,
    required this.onTap,
    this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          decoration: BoxDecoration(
            color: selected ? theme.accent : theme.card,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: selected ? theme.accent : theme.border),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                label,
                style: TextStyle(
                  color: selected ? theme.accentText : theme.text,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (onDelete != null) ...[
                const SizedBox(width: 6),
                GestureDetector(
                  onTap: onDelete,
                  child: Icon(
                    Icons.close_rounded,
                    size: 14,
                    color: selected ? theme.accentText : theme.muted,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
