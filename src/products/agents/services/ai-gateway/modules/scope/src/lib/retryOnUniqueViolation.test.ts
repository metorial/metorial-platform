import { describe, expect, it, vi } from 'vitest';
import { retryOnUniqueViolation } from './retryOnUniqueViolation';

let uniqueViolation = Object.assign(new Error('unique'), { code: 'P2002' });

describe('retryOnUniqueViolation', () => {
  it('retries after a unique violation', async () => {
    let fn = vi.fn().mockRejectedValueOnce(uniqueViolation).mockResolvedValueOnce('ok');

    await expect(retryOnUniqueViolation(fn)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('rethrows other errors immediately', async () => {
    let error = new Error('other');
    let fn = vi.fn().mockRejectedValue(error);

    await expect(retryOnUniqueViolation(fn)).rejects.toBe(error);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('gives up after the last attempt', async () => {
    let fn = vi.fn().mockRejectedValue(uniqueViolation);

    await expect(retryOnUniqueViolation(fn, 2)).rejects.toBe(uniqueViolation);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
