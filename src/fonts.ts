import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import font500 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff?url';
import font700 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff?url';

/** Font files for in-scene (WebGL) text. troika-three-text reads .woff, not .woff2. */
export const SCENE_FONT = font500;
export const SCENE_FONT_BOLD = font700;
