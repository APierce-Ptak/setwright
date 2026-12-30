// Writing DXF files (AutoCAD's exchange format, release 12), which Vectorworks, AutoCAD and
// SketchUp Pro read. A DXF file is pairs of lines: a group code, then a value. Units are inches.
// Text is reduced to plain ASCII. No DOM.

// A whole DXF file: the layers as [name, color number] and the entities (polylines, text).
export const dxf = (layers, entities) =>
  [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$ACADVER',
    '1',
    'AC1009',
    '9',
    '$INSUNITS',
    '70',
    '1',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '70',
    String(layers.length),
    ...layers.flatMap(([name, color]) => [
      '0',
      'LAYER',
      '2',
      name,
      '70',
      '0',
      '62',
      String(color),
      '6',
      'CONTINUOUS',
    ]),
    '0',
    'ENDTAB',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
    ...entities.flat(),
    '0',
    'ENDSEC',
    '0',
    'EOF',
    '',
  ].join('\r\n');
// A number to 1/10,000 in.
export const dxfNumber = value => (+value).toFixed(4);
// Text as plain ASCII: curly apostrophes become straight, anything else outside ASCII a hyphen.
export const ascii = text =>
  String(text)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^\x20-\x7e]/g, '-');
// A closed outline through points [x, y] on a layer.
export const dxfPolyline = (layer, points) => [
  '0',
  'POLYLINE',
  '8',
  layer,
  '66',
  '1',
  '70',
  '1',
  '10',
  '0.0',
  '20',
  '0.0',
  '30',
  '0.0',
  ...points.flatMap(([x, y]) => [
    '0',
    'VERTEX',
    '8',
    layer,
    '10',
    dxfNumber(x),
    '20',
    dxfNumber(y),
    '30',
    '0.0',
  ]),
  '0',
  'SEQEND',
  '8',
  layer,
];
// Text on a layer at x, y, height in inches.
export const dxfText = (layer, x, y, height, text) => [
  '0',
  'TEXT',
  '8',
  layer,
  '10',
  dxfNumber(x),
  '20',
  dxfNumber(y),
  '30',
  '0.0',
  '40',
  dxfNumber(height),
  '1',
  ascii(text),
];
