export const APP_NAME = 'StH';
export const APP_TAGLINE = 'Stickers que se escuchan.';
export const STICKER_SIZE = 512;
export const STICKER_FPS = 30;
export const WEBP_MAX_BYTES = 500 * 1024;
export const MAX_STICKER_DURATION = 10;
export const MIN_STICKER_DURATION = 0.5;
export const MAX_VIDEO_BYTES = 150 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 40 * 1024 * 1024;
export const MAX_SOURCE_DURATION = 10 * 60;
export const MAX_AUDIO_DURATION = 10 * 60;
export const DEFAULT_VOLUME = 0.9;
export const DEFAULT_STICKER_SECONDS = 6;
export const DB_NAME = 'sth-studio';
export const DB_VERSION = 1;

export const VIDEO_TYPES = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
  'video/3gpp',
];

export const AUDIO_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/webm',
];

export const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.m4v', '.webm', '.3gp'];
export const AUDIO_EXTENSIONS = ['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.oga', '.opus'];

export const BACKGROUND_OPTIONS = [
  { label: 'Negro', value: '#000000' },
  { label: 'Crema', value: '#f3f0e6' },
  { label: 'Verde', value: '#072117' },
  { label: 'Blanco', value: '#ffffff' },
];

export const WHATSAPP_FAQ_URL =
  'https://faq.whatsapp.com/1056840314992666?cms_platform=iphone&lang=en';
export const WABETAINFO_URL =
  'https://wabetainfo.com/whatsapp-is-rolling-out-sticker-messages-with-audio-on-ios';
