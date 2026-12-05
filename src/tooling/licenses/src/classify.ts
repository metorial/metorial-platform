let rules: { id: string; test: RegExp[] }[] = [
  {
    id: 'AGPL-3.0-only',
    test: [/gnu affero general public license version 3, 19 november 2007/]
  },
  { id: 'LGPL-3.0-only', test: [/gnu lesser general public license version 3, 29 june 2007/] },
  {
    id: 'LGPL-2.1-only',
    test: [/gnu lesser general public license version 2\.1, february 1999/]
  },
  { id: 'LGPL-2.0-only', test: [/gnu library general public license version 2, june 1991/] },
  { id: 'GPL-3.0-only', test: [/gnu general public license version 3, 29 june 2007/] },
  { id: 'GPL-2.0-only', test: [/gnu general public license version 2, june 1991/] },
  { id: 'SSPL-1.0', test: [/server side public license/] },
  { id: 'BUSL-1.1', test: [/business source license/] },
  { id: 'Commons-Clause', test: [/commons clause/] },
  { id: 'MPL-2.0', test: [/mozilla public license version 2\.0/] },
  { id: 'MPL-1.1', test: [/mozilla public license version 1\.1/] },
  { id: 'EPL-2.0', test: [/eclipse public license - v 2\.0/] },
  { id: 'EPL-1.0', test: [/eclipse public license - v 1\.0/] },
  { id: 'CDDL-1.0', test: [/common development and distribution license/] },
  { id: 'Apache-2.0', test: [/apache license/, /version 2\.0/] },
  { id: 'CC0-1.0', test: [/cc0 1\.0 universal|creative commons zero/] },
  {
    id: 'Unlicense',
    test: [/this is free and unencumbered software released into the public domain/]
  },
  {
    id: '0BSD',
    test: [
      /permission to use, copy, modify, and(\/or)? distribute this software for any purpose with or without fee is hereby granted/,
      /^(?!.*provided that the above copyright)/s
    ]
  },
  {
    id: 'ISC',
    test: [
      /permission to use, copy, modify, and(\/or)? distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice/
    ]
  },
  {
    id: 'Zlib',
    test: [
      /this software is provided 'as-is', without any express or implied warranty/,
      /altered source versions must be plainly marked/
    ]
  },
  {
    id: 'BSD-3-Clause',
    test: [/redistribution and use in source and binary forms/, /neither the name of/]
  },
  {
    id: 'BSD-2-Clause',
    test: [/redistribution and use in source and binary forms/, /^(?!.*neither the name of)/s]
  },
  {
    id: 'MIT',
    test: [
      /permission is hereby granted, free of charge, to any person obtaining a copy/,
      /the software is provided "as is"/
    ]
  },
  {
    id: 'MIT',
    test: [/permission is hereby granted, free of charge, to any person obtaining a copy/]
  }
];

let normalize = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

export let classifyLicenseText = (text: string): string | null => {
  let normalized = normalize(text);

  for (let rule of rules) {
    if (rule.test.every(pattern => pattern.test(normalized))) return rule.id;
  }

  return null;
};
