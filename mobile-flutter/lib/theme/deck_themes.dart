import 'package:flutter/material.dart';

class DeckThemeSpec {
  final String key;
  final String name;
  final Color bg;
  final Color glowTop;
  final Color surface;
  final Color card;
  final Color border;
  final Color text;
  final Color muted;
  final Color accent;
  final Color accentText;
  final bool isLight;

  const DeckThemeSpec({
    required this.key,
    required this.name,
    required this.bg,
    required this.glowTop,
    required this.surface,
    required this.card,
    required this.border,
    required this.text,
    required this.muted,
    required this.accent,
    required this.accentText,
    this.isLight = false,
  });
}

const List<Color> kNoteCardPalette = [
  Color(0xFFE8ECC8), // Taskee pastel lime
  Color(0xFFF6E7C1), // Warm cream
  Color(0xFFCDEEE0), // Soft mint
  Color(0xFFD5E6FA), // Ice blue
  Color(0xFFFADAD5), // Soft coral
];

const List<DeckThemeSpec> kDeckThemes = [
  DeckThemeSpec(
    key: 'taskeeLime',
    name: 'Studio Lime',
    bg: Color(0xFF1A1A18),
    glowTop: Color(0xFF2B2219),
    surface: Color(0xFF242420),
    card: Color(0xFF1E1E1E),
    border: Color(0xFF2F2F2B),
    text: Color(0xFFF0F0EC),
    muted: Color(0xFFAAADA0),
    accent: Color(0xFFD4E157),
    accentText: Color(0xFF1A1A18),
  ),
  DeckThemeSpec(
    key: 'obsidian',
    name: 'Obsidian',
    bg: Color(0xFF0C0D11),
    glowTop: Color(0xFF1F1912),
    surface: Color(0xFF14161D),
    card: Color(0xFF1A1D26),
    border: Color(0xFF2B2F3C),
    text: Color(0xFFF8FAFC),
    muted: Color(0xFF94A3B8),
    accent: Color(0xFFF59E0B),
    accentText: Color(0xFF09090B),
  ),
  DeckThemeSpec(
    key: 'graphite',
    name: 'Graphite',
    bg: Color(0xFF141619),
    glowTop: Color(0xFF17222D),
    surface: Color(0xFF1B1D22),
    card: Color(0xFF22252B),
    border: Color(0xFF323640),
    text: Color(0xFFF3F4F6),
    muted: Color(0xFF9CA3AF),
    accent: Color(0xFF38BDF8),
    accentText: Color(0xFF082F49),
  ),
  DeckThemeSpec(
    key: 'slate',
    name: 'Slate',
    bg: Color(0xFF0F151F),
    glowTop: Color(0xFF1A2840),
    surface: Color(0xFF151C28),
    card: Color(0xFF1C2536),
    border: Color(0xFF2E3C54),
    text: Color(0xFFF1F5F9),
    muted: Color(0xFF94A3B8),
    accent: Color(0xFF60A5FA),
    accentText: Color(0xFF09090B),
  ),
  DeckThemeSpec(
    key: 'nord',
    name: 'Nord',
    bg: Color(0xFF242933),
    glowTop: Color(0xFF2E3847),
    surface: Color(0xFF2E3440),
    card: Color(0xFF3B4252),
    border: Color(0xFF4C566A),
    text: Color(0xFFECEFF4),
    muted: Color(0xFFD8DEE9),
    accent: Color(0xFF88C0D0),
    accentText: Color(0xFF1F242D),
  ),
  DeckThemeSpec(
    key: 'evergreen',
    name: 'Evergreen',
    bg: Color(0xFF091410),
    glowTop: Color(0xFF102A20),
    surface: Color(0xFF0D1B16),
    card: Color(0xFF13261F),
    border: Color(0xFF244538),
    text: Color(0xFFECFDF5),
    muted: Color(0xFFA7F3D0),
    accent: Color(0xFF10B981),
    accentText: Color(0xFF022C22),
  ),
  DeckThemeSpec(
    key: 'espresso',
    name: 'Espresso',
    bg: Color(0xFF150F0D),
    glowTop: Color(0xFF2D1E16),
    surface: Color(0xFF1D1512),
    card: Color(0xFF271C18),
    border: Color(0xFF3E2D26),
    text: Color(0xFFFEF3C7),
    muted: Color(0xFFD6B89C),
    accent: Color(0xFFFBBF24),
    accentText: Color(0xFF1C120E),
  ),
  DeckThemeSpec(
    key: 'cobaltIce',
    name: 'Cobalt Ice',
    bg: Color(0xFF0B1222),
    glowTop: Color(0xFF152546),
    surface: Color(0xFF0F172A),
    card: Color(0xFF17233D),
    border: Color(0xFF2A3E68),
    text: Color(0xFFF0F9FF),
    muted: Color(0xFF93C5FD),
    accent: Color(0xFF38BDF8),
    accentText: Color(0xFF082F49),
  ),
  DeckThemeSpec(
    key: 'proClean',
    name: 'Pro Clean',
    bg: Color(0xFFF1F5F9),
    glowTop: Color(0xFFE2E8F0),
    surface: Color(0xFFFFFFFF),
    card: Color(0xFFFFFFFF),
    border: Color(0xFFCBD5E1),
    text: Color(0xFF0F172A),
    muted: Color(0xFF475569),
    accent: Color(0xFF2563EB),
    accentText: Color(0xFFFFFFFF),
    isLight: true,
  ),
  DeckThemeSpec(
    key: 'light',
    name: 'Light',
    bg: Color(0xFFF4F4F5),
    glowTop: Color(0xFFE4E4E7),
    surface: Color(0xFFFFFFFF),
    card: Color(0xFFFFFFFF),
    border: Color(0xFFD4D4D8),
    text: Color(0xFF18181B),
    muted: Color(0xFF52525B),
    accent: Color(0xFF18181B),
    accentText: Color(0xFFFFFFFF),
    isLight: true,
  ),
];

DeckThemeSpec themeByKey(String key) {
  return kDeckThemes.firstWhere(
    (t) => t.key == key,
    orElse: () => kDeckThemes.first,
  );
}
