import { expect, test } from 'bun:test';
import { classifyLicenseText } from '../src/classify';

let mit = `MIT License

Copyright (c) 2024 Someone

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.`;

test('recognizes MIT', () => {
  expect(classifyLicenseText(mit)).toBe('MIT');
});

test('recognizes both ISC phrasings', () => {
  let base = (and: string) =>
    `Permission to use, copy, modify, ${and} distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.`;

  expect(classifyLicenseText(base('and/or'))).toBe('ISC');
  expect(classifyLicenseText(base('and'))).toBe('ISC');
});

test('does not treat prose that mentions the AGPL as the AGPL', () => {
  expect(
    classifyLicenseText(
      'This project is not licensed under the GNU Affero General Public License.'
    )
  ).toBeNull();
});

test('recognizes the full GPL-3.0 header', () => {
  expect(
    classifyLicenseText(
      'GNU GENERAL PUBLIC LICENSE\n Version 3, 29 June 2007\n\n Copyright (C) 2007 FSF'
    )
  ).toBe('GPL-3.0-only');
});

test('distinguishes BSD-2 from BSD-3', () => {
  let body =
    'Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met: 1. Redistributions of source code must retain the above copyright notice.';

  expect(classifyLicenseText(body)).toBe('BSD-2-Clause');
  expect(
    classifyLicenseText(
      `${body} 3. Neither the name of the copyright holder nor the names of contributors may be used.`
    )
  ).toBe('BSD-3-Clause');
});

test('returns null for unknown text', () => {
  expect(classifyLicenseText('All rights reserved.')).toBeNull();
});
