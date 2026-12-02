export type BuiltInFontId =
  | 'sans'
  | 'g-code'
  | 'serif'
  | 'gaegu'
  | 'varela-round'
  | 'montserrat'
  | 'crimson-pro'
  | 'fraunces'
  | 'space-grotesk'
  | 'barlow'
  | 'sora'
  | 'instrument-sans'
  | 'fredoka'
  | 'instrument-serif'
  | 'dm-serif-display'
  | 'averia-serif-libre';

export type FontId = BuiltInFontId | (string & {});

export type BuiltInSoundId =
  | 'thock'
  | 'typewriter'
  | 'droplet'
  | '8bit'
  | 'creamy'
  | 'marimba'
  | 'buckling'
  | 'off';

export type SoundId = BuiltInSoundId | (string & {});

export interface CustomSoundPack {
  id: string;
  label: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  sourceUrl?: string;
  createdAt: number;
}

export type BuiltInPaletteId =
  | 'noir'
  | 'hollow-dusk'
  | 'velvet-sunset'
  | 'abyssal-jade'
  | 'coral-tide'
  | 'mauve-ash'
  | 'violet-cyan'
  | 'olive-phosphor'
  | 'ys-neutral-green'
  | 'inabakumori-3'
  | 'tyndustre-220422-01'
  | 'razz-candy'
  | 'simple-mushroom'
  | 'strawberry-sundae'
  | 'plaid'
  | 'taliwan';

export type PaletteId = BuiltInPaletteId | (string & {});

export type AppView = 'editor' | 'menu' | 'library';

export type TextAlignMode = 'left' | 'center' | 'right' | 'justify';

export interface Note {
  id: string;
  title?: string;
  description?: string;
  icon?: string;
  tags?: string[];
  content: string;
  createdAt: number;
  updatedAt: number;
  pinned?: boolean;
  deletedAt?: number;
  passwordHash?: string;
  passwordSalt?: string;
}

export interface ColorPalette {
  id: PaletteId;
  name: string;
  swatches: string[];
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  jewel: string;
  star: string;
  border: string;
  selection: string;
  isCustom?: boolean;
  sourceUrl?: string;
}

export interface FontOption {
  id: FontId;
  label: string;
  familyLabel: string;
  cssFamily: string;
  stylesheetUrl?: string;
  isCustom?: boolean;
}

export interface SoundOption {
  id: SoundId;
  label: string;
  detail: string;
  isCustom?: boolean;
}

export type BuiltInEmojiVendorId =
  | 'native'
  | 'apple'
  | 'google'
  | 'noto-emoji'
  | 'fluent'
  | 'samsung'
  | 'whatsapp'
  | 'twitter'
  | 'blobmoji';

export type EmojiVendorId = BuiltInEmojiVendorId | (string & {});

export interface EmojiVendorOption {
  id: EmojiVendorId;
  label: string;
  source: string;
  urlTemplate?: string;
  fontFamily?: string;
  emojipediaVendor?: string;
  emojipediaRev?: string;
  isCustom?: boolean;
}

export type UiSize = 'small' | 'medium' | 'large';

export type TextSize = 'very-small' | 'small' | 'medium' | 'large' | 'max';

export type LineSpacing = 'compact' | 'default' | 'relaxed';

export type TextWidth = 'default' | 'wide';

export type ScrollbarStyle = 'thin' | 'default' | 'hide';

export type PageDesignPattern =
  | 'none'
  | 'cross'
  | 'polka'
  | 'checkered'
  | 'grain'
  | 'terrazzo'
  | 'honeycomb'
  | 'topographic';

export type PageDesignSize = 'small' | 'medium' | 'large';

export type PixelCanvasSize = 16 | 32 | 64;

export type SoundVolume = 'low' | 'default' | 'loud';

export type HarperDialectId =
  | 'american'
  | 'british'
  | 'canadian'
  | 'australian'
  | 'indian';

export type TimeFormat = '12h' | '24h';

export interface DocumentInsightsPrefs {
  wordCount: boolean;
  characterCount: boolean;
  readingCount: boolean;
  readingTime: boolean;
  date: boolean;
  dateTime: boolean;
}

export interface NeuronPreferences {
  font: FontId;
  sound: SoundId;
  soundVolume: SoundVolume;
  palette: PaletteId;
  uiSize: UiSize;
  textSize: TextSize;
  lineSpacing: LineSpacing;
  textWidth: TextWidth;
  scrollbarStyle: ScrollbarStyle;
  pageDesign: PageDesignPattern;
  pageDesignSize: PageDesignSize;
  timeFormat: TimeFormat;
  showBrandWord: boolean;
  showSearchButton: boolean;
  showLockButton: boolean;
  showHistoryButton: boolean;
  showReaderButton: boolean;
  showNoteIntro: boolean;
  readerMode: boolean;
  boxShortcutEnabled: boolean;
  pixelShortcutEnabled: boolean;
  latexEnabled: boolean;
  pixelCanvasSize: PixelCanvasSize;
  autocorrectEnabled: boolean;
  dyslexicMode: boolean;
  spellcheckEnabled: boolean;
  harperGrammarEnabled: boolean;
  harperDialect: HarperDialectId;
  harperLintConfig: Record<string, boolean>;
  emojiVendor: EmojiVendorId;
  uiEmojisEnabled: boolean;
  userName: string;
  insights: DocumentInsightsPrefs;
}
