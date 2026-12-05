import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { LicenseFile } from './types';

let maxFileBytes = 512 * 1024;

let licenseName =
  /^(licen[cs]e|licen[cs]es|copying|copyright|unlicen[cs]e|copying-.+|licen[cs]e[-._].+)(\.[a-z]+)?$/i;

let noticeName = /^notice(\.[a-z]+)?$/i;

let isLicenseFile = (name: string) =>
  licenseName.test(name) && !/\.(js|ts|mjs|cjs|json|map|d\.ts)$/i.test(name);

export let readLicenseFiles = (directory: string, extra: string[] = []): LicenseFile[] => {
  if (!existsSync(directory)) return [];

  let names = new Set(
    readdirSync(directory).filter(name => isLicenseFile(name) || noticeName.test(name))
  );
  for (let name of extra) if (existsSync(join(directory, name))) names.add(name);

  let files: LicenseFile[] = [];
  for (let name of [...names].sort()) {
    let path = join(directory, name);
    let stat = statSync(path);
    if (!stat.isFile() || stat.size > maxFileBytes || stat.size === 0) continue;

    files.push({
      name,
      kind: noticeName.test(name) ? 'notice' : 'license',
      text: readFileSync(path, 'utf8')
    });
  }

  return files;
};

let copyrightLine = /^\s*(copyright\b|\(c\)|©)/i;

export let copyrightLines = (text: string) =>
  text
    .split('\n')
    .map(line => line.trim())
    .filter(line => copyrightLine.test(line) && line.length < 200);

export let withoutCopyright = (text: string) =>
  text
    .split('\n')
    .filter(line => !copyrightLine.test(line.trim()) || line.length >= 200)
    .join('\n');

export let textFingerprint = (text: string) =>
  createHash('sha256')
    .update(text.toLowerCase().replace(/\s+/g, ' ').trim())
    .digest('hex')
    .slice(0, 16);
