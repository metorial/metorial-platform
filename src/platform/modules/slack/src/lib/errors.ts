import { isServiceError } from '@lowerdeck/error';

export let getServiceErrorMessage = (error: unknown) =>
  isServiceError(error) ? String(error.data.message ?? 'Something went wrong.') : null;

export let getServiceErrorCode = (error: unknown) =>
  isServiceError(error) ? String(error.data.code ?? '') : null;
