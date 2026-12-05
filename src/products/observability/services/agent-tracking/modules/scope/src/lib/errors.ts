import { goneError, ServiceError } from '@lowerdeck/error';

export let scopeErasingError = (kind: 'organization' | 'project' | 'instance', id: string) =>
  new ServiceError(
    goneError({
      code: `${kind}_deleted`,
      message: `The ${kind} ${id} is being erased and cannot be used or recreated.`
    })
  );
