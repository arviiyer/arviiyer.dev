// Icons for the Lab tools: one file per tool in src/assets/tool-icons/, named after
// the tool's key in lab.yaml. See the README in that folder.
const files = import.meta.glob<string>('../assets/tool-icons/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

// A flat icon: one path in one brand color. It is drawn as part of the page, so
// its color can follow the theme.
export interface FlatIcon {
  kind: 'flat';
  path: string;
  color: string;
  // Draw the icon in the text color in this theme; its brand color would disappear.
  inkInLight: boolean;
  inkInDark: boolean;
}

// A project's own logo file, shown unchanged as an image.
export interface LogoIcon {
  kind: 'logo';
  src: string;
}

export type ToolIcon = FlatIcon | LogoIcon;

const FLAT =
  /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24" fill="(#[0-9A-Fa-f]{6})"><path d="([-0-9a-zA-Z., ]+)"\/><\/svg>\s*$/;

// A logo is shown through an <img>, where a browser runs no code and loads no
// outside files. These checks keep such content out of the repository anyway.
const FORBIDDEN: [RegExp, string][] = [
  [/<script/i, 'a <script> element'],
  [/<foreignObject/i, 'a <foreignObject> element'],
  [/\son[a-z]+\s*=/i, 'an event handler attribute'],
  [/(?:href|src)\s*=\s*["'](?!#)/i, 'a link to an outside file'],
  [/url\(\s*["']?(?!#)/i, 'a link to an outside file'],
];

// The tile behind an icon: --accent-soft in src/styles/global.css.
const TILE = { light: '#fbeedb', dark: '#2a2010' };
// Below this contrast with the tile, a brand color is too hard to see.
const MIN_CONTRAST = 1.8;

// Relative luminance and contrast ratio as defined by WCAG 2.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function read(file: string, svg: string): ToolIcon {
  const flat = FLAT.exec(svg);
  if (flat) {
    const [, color, path] = flat;
    return {
      kind: 'flat',
      path,
      color,
      inkInLight: contrast(color, TILE.light) < MIN_CONTRAST,
      inkInDark: contrast(color, TILE.dark) < MIN_CONTRAST,
    };
  }

  if (!svg.trimStart().startsWith('<svg')) throw new Error(`${file} is not an SVG file.`);
  for (const [pattern, what] of FORBIDDEN) {
    if (pattern.test(svg)) throw new Error(`${file} contains ${what}, which is not allowed in an icon.`);
  }
  return { kind: 'logo', src: `data:image/svg+xml,${encodeURIComponent(svg.trim())}` };
}

const icons = new Map<string, ToolIcon>();
for (const [file, svg] of Object.entries(files)) {
  const id = file.slice(file.lastIndexOf('/') + 1, -'.svg'.length);
  icons.set(id, read(file, svg));
}

// The icon stored under a tool's key in lab.yaml. Undefined when there is none.
export function toolIcon(id: string): ToolIcon | undefined {
  return icons.get(id);
}
