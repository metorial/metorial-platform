import { createFakeVersion } from './_fixtures';
import { buildAgentApiCatalog } from './catalog';
import { introspectVersion } from '@metorial/rest/src/introspect';

export let createFakeCatalog = () =>
  buildAgentApiCatalog({
    surface: 'member',
    apiVersion: 'mt_2025_01_01_dashboard',
    introspected: introspectVersion({
      version: createFakeVersion(),
      currentVersion: 'mt_2025_01_01_dashboard'
    })
  });
