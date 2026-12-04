// Turns a Markdown image that stands alone on a line into a figure:
//
//   ![What the image shows](./flow.svg "Optional caption")
//
// - An .svg file is a diagram. It is placed inline in the page, so its text uses the
//   site's fonts and its shapes follow the light or dark theme (d-* classes, global.css).
// - Any other image is a screenshot. Astro still optimizes it; this only adds the
//   <figure> and the caption.
//
// This is a plugin for Sätteri, the Markdown processor Astro uses. It runs at build time.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const escape = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// A piece of HTML to put into the document as it is.
const html = (raw) => ({ raw, mdxExpressions: false });

// An inline SVG becomes part of the page, so it must not bring code or outside files.
const FORBIDDEN = [
  [/<script/i, 'a <script> element'],
  [/<style/i, 'a <style> element (use the d-* classes instead)'],
  [/<foreignObject/i, 'a <foreignObject> element'],
  [/\son[a-z]+\s*=/i, 'an event handler attribute'],
  [/(?:href|src)\s*=\s*["'](?!#)/i, 'a link to an outside file'],
];

function inlineSvg(file, alt) {
  let svg = readFileSync(file, 'utf8');
  const start = svg.indexOf('<svg');
  if (start === -1) throw new Error(`${file} is not an SVG file.`);
  svg = svg.slice(start).replace(/<!--[\s\S]*?-->/g, '');

  for (const [pattern, what] of FORBIDDEN) {
    if (pattern.test(svg)) {
      throw new Error(`${file} contains ${what}, which is not allowed in a diagram.`);
    }
  }

  // Keep it on one line: a blank line would end the HTML block in Markdown.
  svg = svg.replace(/\s*\n\s*/g, ' ').trim();
  return svg.replace('<svg', `<svg role="img" aria-label="${escape(alt)}"`);
}

export const figures = {
  name: 'figures',
  paragraph(node, ctx) {
    if (node.children.length !== 1 || node.children[0].type !== 'image') return;

    const image = node.children[0];
    const url = decodeURI(image.url ?? '');
    // Only images stored next to the writeup. Remote and /public images are left alone.
    if (!url || URL.canParse(url) || url.startsWith('/')) return;

    const writeup = ctx.fileURL ? fileURLToPath(ctx.fileURL) : undefined;
    if (!image.alt?.trim()) {
      throw new Error(`${writeup ?? 'A writeup'}: the image ${url} needs alt text that describes it.`);
    }
    const caption = image.title ? `<figcaption>${escape(image.title)}</figcaption>` : '';

    if (url.toLowerCase().endsWith('.svg')) {
      if (!writeup) throw new Error(`Cannot locate ${url}: the writeup's path is unknown.`);
      const svg = inlineSvg(path.resolve(path.dirname(writeup), url), image.alt);
      ctx.replaceNode(node, html(`<figure class="diagram">${svg}${caption}</figure>`));
      return;
    }

    // The caption is shown under the image, so drop the duplicate hover tooltip.
    if (image.title) ctx.setProperty(image, 'title', null);
    ctx.replaceNode(node, [html('<figure class="shot">'), node, html(`${caption}</figure>`)]);
  },
};
