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
  final Color todayColor;
  final Color trackAccent;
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
    this.todayColor = const Color(0xFF6495ED),
    this.trackAccent = const Color(0xFFFF4081),
    this.isLight = false,
  });
}

const List<Color> kNoteCardPalette = [
  Color(0xFFDCE8FC), // Cornflower tint
  Color(0xFFD4F0F2), // Soft teal tint
  Color(0xFFFCE0EA), // Soft rose accent tint
  Color(0xFFE8ECC8), // Pastel olive
  Color(0xFFF6E7C1), // Warm cream
];

const List<DeckThemeSpec> kDeckThemes = [
  DeckThemeSpec(
    key: 'spDark',
    name: 'Default Dark',
    bg: Color(0xFF131314),
    glowTop: Color(0xFF1E222B),
    surface: Color(0xFF1C1C1E),
    card: Color(0xFF242424),
    border: Color(0xFF333336),
    text: Color(0xFFE6E6E6),
    muted: Color(0xFFA0A0A6),
    accent: Color(0xFF6495ED),
    accentText: Color(0xFFFFFFFF),
    todayColor: Color(0xFF6495ED),
    trackAccent: Color(0xFFFF4081),
  ),
  DeckThemeSpec(
    key: 'spLight',
    name: 'Default Light',
    bg: Color(0xFFF8F8F7),
    glowTop: Color(0xFFEBEBEB),
    surface: Color(0xFFFFFFFF),
    card: Color(0xFFFFFFFF),
    border: Color(0xFFD0D0D0),
    text: Color(0xFF2C2C2C),
    muted: Color(0xFF6B6B6B),
    accent: Color(0xFF6495ED),
    accentText: Color(0xFFFFFFFF),
    todayColor: Color(0xFF6495ED),
    trackAccent: Color(0xFFFF4081),
    isLight: true,
  ),
  DeckThemeSpec(
    key: 'darkBase',
    name: 'Dark Base',
    bg: Color(0xFF0A0A0A),
    glowTop: Color(0xFF1A1016),
    surface: Color(0xFF141414),
    card: Color(0xFF1A1A1A),
    border: Color(0xFF2A2A2A),
    text: Color(0xFFE0E0E0),
    muted: Color(0xFF8C8C8C),
    accent: Color(0xFFFF4081),
    accentText: Color(0xFFFFFFFF),
    todayColor: Color(0xFF6495ED),
    trackAccent: Color(0xFFFF4081),
  ),
  DeckThemeSpec(
    key: 'glass',
    name: 'Glass',
    bg: Color(0xFF131314),
    glowTop: Color(0xFF1A2538),
    surface: Color(0xFF1E2026),
    card: Color(0xFF232326),
    border: Color(0xFF3A3D45),
    text: Color(0xFFE6E6E6),
    muted: Color(0xFFA0A8B8),
    accent: Color(0xFF4A9EFF),
    accentText: Color(0xFFFFFFFF),
    todayColor: Color(0xFF4A9EFF),
    trackAccent: Color(0xFFFF4081),
  ),
  DeckThemeSpec(
    key: 'velvet',
    name: 'Velvet',
    bg: Color(0xFF131013),
    glowTop: Color(0xFF251A28),
    surface: Color(0xFF1A171A),
    card: Color(0xFF221F22),
    border: Color(0xFF322F32),
    text: Color(0xFFF2EEF5),
    muted: Color(0xFFB3A9BA),
    accent: Color(0xFFA05DB1),
    accentText: Color(0xFFFFFFFF),
    todayColor: Color(0xFF6495ED),
    trackAccent: Color(0xFFFF4081),
  ),
  DeckThemeSpec(
    key: 'catppuccin',
    name: 'Catppuccin Mocha',
    bg: Color(0xFF1E1E2E),
    glowTop: Color(0xFF28263C),
    surface: Color(0xFF181825),
    card: Color(0xFF313244),
    border: Color(0xFF45475A),
    text: Color(0xFFCDD6F4),
    muted: Color(0xFFA6ADC8),
    accent: Color(0xFFCBA6F7),
    accentText: Color(0xFF11111B),
    todayColor: Color(0xFF89B4FA),
    trackAccent: Color(0xFFF38BA8),
  ),
  DeckThemeSpec(
    key: 'dracula',
    name: 'Dracula',
    bg: Color(0xFF282A36),
    glowTop: Color(0xFF343248),
    surface: Color(0xFF21222C),
    card: Color(0xFF343746),
    border: Color(0xFF44475A),
    text: Color(0xFFF8F8F2),
    muted: Color(0xFFBDC5E0),
    accent: Color(0xFFFF79C6),
    accentText: Color(0xFF282A36),
    todayColor: Color(0xFF8BE9FD),
    trackAccent: Color(0xFF50FA7B),
  ),
  DeckThemeSpec(
    key: 'nord',
    name: 'Nord Polar',
    bg: Color(0xFF242933),
    glowTop: Color(0xFF2E3847),
    surface: Color(0xFF2E3440),
    card: Color(0xFF3B4252),
    border: Color(0xFF4C566A),
    text: Color(0xFFECEFF4),
    muted: Color(0xFFD8DEE9),
    accent: Color(0xFF88C0D0),
    accentText: Color(0xFF1F242D),
    todayColor: Color(0xFF81A1C1),
    trackAccent: Color(0xFFBF616A),
  ),
  DeckThemeSpec(
    key: 'everforest',
    name: 'Everforest Light',
    bg: Color(0xFFFDF6E3),
    glowTop: Color(0xFFF2EFDF),
    surface: Color(0xFFF4F0D9),
    card: Color(0xFFEFEBD4),
    border: Color(0xFFBDC3AF),
    text: Color(0xFF5C6A72),
    muted: Color(0xFF708089),
    accent: Color(0xFF29A1AA),
    accentText: Color(0xFFFFFFFF),
    todayColor: Color(0xFF3A94C5),
    trackAccent: Color(0xFFF85552),
    isLight: true,
  ),
  DeckThemeSpec(
    key: 'plainspace',
    name: 'Plainspace Paper',
    bg: Color(0xFFFAF0EB),
    glowTop: Color(0xFFF1DDD4),
    surface: Color(0xFFFFFFFF),
    card: Color(0xFFFFFFFF),
    border: Color(0xFFE7C2B4),
    text: Color(0xFF3B2822),
    muted: Color(0xFF7E574A),
    accent: Color(0xFFC87154),
    accentText: Color(0xFFFFFFFF),
    todayColor: Color(0xFF29A1AA),
    trackAccent: Color(0xFFC87154),
    isLight: true,
  ),
  DeckThemeSpec(
    key: 'zen',
    name: 'Zen Minimal',
    bg: Color(0xFF131314),
    glowTop: Color(0xFF131314),
    surface: Color(0xFF18181A),
    card: Color(0xFF131314),
    border: Color(0xFF242428),
    text: Color(0xFFE6E6E6),
    muted: Color(0xFF8C8C94),
    accent: Color(0xFF6495ED),
    accentText: Color(0xFFFFFFFF),
    todayColor: Color(0xFF6495ED),
    trackAccent: Color(0xFFFF4081),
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
];

DeckThemeSpec themeByKey(String key) {
  return kDeckThemes.firstWhere(
    (t) => t.key == key,
    orElse: () => kDeckThemes.first,
  );
}
