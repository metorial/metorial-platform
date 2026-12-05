import { SaxesParser } from 'saxes';
import { ImageRejectedError } from './imageProbe';
import { MAX_SVG_BYTES } from './limits';

let svgNamespace = 'http://www.w3.org/2000/svg';
let xlinkNamespace = 'http://www.w3.org/1999/xlink';
let xmlnsNamespace = 'http://www.w3.org/2000/xmlns/';

let elements = new Set(
  `svg g defs symbol use path rect circle ellipse line polyline polygon
  title desc text tspan textPath clipPath mask marker pattern linearGradient radialGradient stop`.split(
    /\s+/
  )
);

let attributes = new Set(
  `id class version role aria-label aria-labelledby aria-hidden
  viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry fx fy fr dx dy rotate
  d points pathLength transform opacity fill-opacity fill-rule clip-rule stroke-width
  stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset
  vector-effect color stop-color stop-opacity offset gradientUnits gradientTransform spreadMethod
  clipPathUnits maskUnits maskContentUnits markerWidth markerHeight markerUnits orient refX refY
  patternUnits patternContentUnits patternTransform font-family font-size font-weight font-style
  text-anchor dominant-baseline textLength lengthAdjust startOffset`.split(/\s+/)
);

let referenceAttributes = new Set([
  'clip-path',
  'mask',
  'marker-start',
  'marker-mid',
  'marker-end'
]);
let localReference = /^#[\w.:-]+$/;
let localUrl = /^url\(\s*(["']?)#[\w.:-]+\1\s*\)$/i;
let color =
  /^(?:[a-z]+|#[\da-f]+|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([\w\s.,%+/-]+\))$/i;

let rejectSvg = () => {
  throw new ImageRejectedError('not_an_image');
};

let escapeXml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export let normalizeStaticSvg = (bytes: Uint8Array): Uint8Array => {
  if (bytes.length > MAX_SVG_BYTES) throw new ImageRejectedError('svg_too_large');

  let parser = new SaxesParser({
    xmlns: true,
    defaultXMLVersion: '1.0',
    forceXMLVersion: true
  });
  let output: string[] = [];
  let namespace: string | undefined;
  let depth = 0;
  let metadataDepth = 0;

  parser.on('doctype', rejectSvg);
  parser.on('processinginstruction', rejectSvg);
  parser.on('opentag', tag => {
    depth++;
    if (depth == 1) {
      if (tag.local != 'svg' || (tag.uri && tag.uri != svgNamespace)) rejectSvg();
      namespace = tag.uri;
    }

    if (metadataDepth || (tag.local == 'metadata' && tag.uri == namespace)) {
      metadataDepth++;
      return;
    }
    if (tag.uri != namespace || !elements.has(tag.local)) rejectSvg();

    // Serialize the validated names and values so consumers receive the same XML we checked.
    output.push(`<${tag.local}`);
    if (depth == 1) output.push(` xmlns="${svgNamespace}" xmlns:xlink="${xlinkNamespace}"`);

    for (let attr of Object.values(tag.attributes)) {
      if (attr.uri == xmlnsNamespace) continue;

      let value = attr.value.trim();
      let name = attr.local;
      if (name == 'href' && (!attr.uri || attr.uri == xlinkNamespace)) {
        if (!localReference.test(value)) rejectSvg();
        if (attr.uri) name = 'xlink:href';
      } else if (attr.uri) {
        rejectSvg();
      } else if (name == 'fill' || name == 'stroke') {
        if (!color.test(value) && !localUrl.test(value)) rejectSvg();
      } else if (referenceAttributes.has(name)) {
        if (value != 'none' && !localUrl.test(value)) rejectSvg();
      } else if (!attributes.has(name)) {
        rejectSvg();
      }

      output.push(` ${name}="${escapeXml(attr.value)}"`);
    }

    output.push(tag.isSelfClosing ? '/>' : '>');
  });

  let appendText = (value: string) => {
    if (depth && !metadataDepth) output.push(escapeXml(value));
  };
  parser.on('text', appendText);
  parser.on('cdata', appendText);
  parser.on('closetag', tag => {
    depth--;
    if (metadataDepth) {
      metadataDepth--;
      return;
    }
    if (!tag.isSelfClosing) output.push(`</${tag.local}>`);
  });

  try {
    parser.write(new TextDecoder('utf-8', { fatal: true }).decode(bytes)).close();
  } catch {
    rejectSvg();
  }

  let normalized = new TextEncoder().encode(output.join(''));
  if (normalized.length > MAX_SVG_BYTES) throw new ImageRejectedError('svg_too_large');

  return normalized;
};
