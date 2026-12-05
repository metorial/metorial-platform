let unicodeWordChar = /[\p{L}\p{N}\p{M}]/u;

export let isDigit = (code: number) => code >= 48 && code <= 57;

export let isUpper = (code: number) => code >= 65 && code <= 90;

export let isLower = (code: number) => code >= 97 && code <= 122;

export let isAsciiAlnum = (code: number) => isDigit(code) || isUpper(code) || isLower(code);

export let isHex = (code: number) =>
  isDigit(code) || (code >= 65 && code <= 70) || (code >= 97 && code <= 102);

export let isWordChar = (code: number) => {
  if (code < 128) return isAsciiAlnum(code) || code == 95;
  return unicodeWordChar.test(String.fromCharCode(code));
};

export let codeAt = (text: string, index: number) =>
  index >= 0 && index < text.length ? text.charCodeAt(index) : -1;
