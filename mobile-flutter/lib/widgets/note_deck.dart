import 'package:flutter/material.dart';
import '../models/deck_models.dart';
import '../theme/deck_themes.dart';

class NoteDeck extends StatefulWidget {
  final List<NoteItem> notes;
  final DeckThemeSpec theme;
  final void Function(NoteItem note) onTapNote;

  const NoteDeck({
    super.key,
    required this.notes,
    required this.theme,
    required this.onTapNote,
  });

  @override
  State<NoteDeck> createState() => _NoteDeckState();
}

class _NoteDeckState extends State<NoteDeck> {
  int _topIndex = 0;
  double _dragX = 0;

  void _cycleNext() {
    if (widget.notes.isEmpty) return;
    setState(() {
      _topIndex = (_topIndex + 1) % widget.notes.length;
      _dragX = 0;
    });
  }

  List<String> _extractTags(String content) {
    return RegExp(r'#\w+')
        .allMatches(content)
        .map((m) => m.group(0)!)
        .take(3)
        .toList();
  }

  String _formatDateLabel(String iso) {
    final parsed = DateTime.tryParse(iso)?.toLocal();
    if (parsed == null) return 'Today';
    final now = DateTime.now();
    if (parsed.year == now.year && parsed.month == now.month && parsed.day == now.day) {
      return 'Today';
    }
    return '${parsed.day}/${parsed.month}/${parsed.year}';
  }

  @override
  Widget build(BuildContext context) {
    final notes = widget.notes;
    if (notes.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.sticky_note_2_outlined, size: 54, color: widget.theme.muted.withValues(alpha: 0.5)),
              const SizedBox(height: 12),
              Text(
                'No notes yet',
                style: TextStyle(color: widget.theme.text, fontSize: 16, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 6),
              Text(
                'Tap + below to capture a quick note card.',
                textAlign: TextAlign.center,
                style: TextStyle(color: widget.theme.muted, fontSize: 13),
              ),
            ],
          ),
        ),
      );
    }

    final safeTop = _topIndex % notes.length;
    final visibleCount = notes.length.clamp(1, 3);

    return LayoutBuilder(
      builder: (context, constraints) {
        final cardHeight = (constraints.maxHeight * 0.72).clamp(240.0, 390.0);
        return Center(
          child: SizedBox(
            height: cardHeight + 36,
            width: double.infinity,
            child: Stack(
              alignment: Alignment.topCenter,
              children: List.generate(visibleCount, (rev) {
                final layer = visibleCount - 1 - rev; // 0 = front card
                final note = notes[(safeTop + layer) % notes.length];
                final cardColor = kNoteCardPalette[note.colorIndex % kNoteCardPalette.length];
                final tags = _extractTags(note.content);
                final isFront = layer == 0;

                return AnimatedPositioned(
                  duration: _dragX == 0 ? const Duration(milliseconds: 220) : Duration.zero,
                  curve: Curves.easeOutCubic,
                  top: 12.0 + (layer * 14.0),
                  left: 22.0 + (isFront ? _dragX : layer * 8.0),
                  right: 22.0 + (isFront ? -_dragX : layer * 8.0),
                  child: Transform.rotate(
                    angle: isFront ? (_dragX / 620.0) : (layer == 1 ? 0.025 : -0.02),
                    child: GestureDetector(
                      onTap: isFront ? () => widget.onTapNote(note) : null,
                      onHorizontalDragUpdate: isFront
                          ? (d) => setState(() => _dragX += d.delta.dx)
                          : null,
                      onHorizontalDragEnd: isFront
                          ? (d) {
                              if (_dragX.abs() > 75 || (d.primaryVelocity ?? 0).abs() > 450) {
                                _cycleNext();
                              } else {
                                setState(() => _dragX = 0);
                              }
                            }
                          : null,
                      child: Container(
                        height: cardHeight,
                        padding: const EdgeInsets.all(24),
                        decoration: BoxDecoration(
                          color: cardColor.withValues(alpha: isFront ? 1.0 : (0.9 - layer * 0.12)),
                          borderRadius: BorderRadius.circular(26),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.28),
                              blurRadius: 20,
                              offset: const Offset(0, 10),
                            ),
                          ],
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: Colors.black.withValues(alpha: 0.08),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: const Icon(
                                Icons.sticky_note_2_outlined,
                                color: Color(0xFF1A1A18),
                                size: 18,
                              ),
                            ),
                            const SizedBox(height: 18),
                            Expanded(
                              child: Text(
                                note.content,
                                maxLines: 7,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 17,
                                  height: 1.5,
                                  color: Color(0xFF1A1A18),
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ),
                            if (tags.isNotEmpty) ...[
                              const SizedBox(height: 10),
                              Wrap(
                                spacing: 6,
                                children: tags
                                    .map(
                                      (tag) => Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                        decoration: BoxDecoration(
                                          color: Colors.black.withValues(alpha: 0.1),
                                          borderRadius: BorderRadius.circular(20),
                                        ),
                                        child: Text(
                                          tag,
                                          style: const TextStyle(
                                            fontSize: 12,
                                            color: Color(0xFF1A1A18),
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                      ),
                                    )
                                    .toList(),
                              ),
                            ],
                            const SizedBox(height: 14),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  _formatDateLabel(note.createdAt),
                                  style: TextStyle(
                                    fontSize: 13,
                                    color: const Color(0xFF1A1A18).withValues(alpha: 0.55),
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                GestureDetector(
                                  onTap: _cycleNext,
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                    decoration: BoxDecoration(
                                      color: Colors.white.withValues(alpha: 0.35),
                                      borderRadius: BorderRadius.circular(20),
                                      border: Border.all(color: Colors.black.withValues(alpha: 0.18)),
                                    ),
                                    child: const Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Icon(Icons.swipe_left_alt_rounded, size: 14, color: Color(0xFF1A1A18)),
                                        SizedBox(width: 4),
                                        Text(
                                          'swipe',
                                          style: TextStyle(
                                            fontSize: 12,
                                            color: Color(0xFF1A1A18),
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                );
              }),
            ),
          ),
        );
      },
    );
  }
}
