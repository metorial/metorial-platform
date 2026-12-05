import type { ValidationType, ValidationTypeValue } from '@lowerdeck/validation';
import type {
  DestinationProvider,
  ExportRecord,
  ExportSourceDefinition
} from '@mtsrc/telemetry-export-spec';

export type DestinationLimits = {
  maxBatchBytes: number;
  maxBatchCount: number;
  maxEntryBytes: number;
  batchOverheadBytes: number;
  entrySeparatorBytes: number;
};

export type DestinationDefinition<Config extends ValidationType<any>> = {
  provider: DestinationProvider;
  name: string;
  config: Config;
  limits: DestinationLimits;
  sanitize: (config: ValidationTypeValue<Config>) => Record<string, string>;
  secretValues: (config: ValidationTypeValue<Config>) => string[];
  encode: (d: {
    record: ExportRecord;
    source: ExportSourceDefinition;
    config: ValidationTypeValue<Config>;
  }) => unknown;
  send: (d: { config: ValidationTypeValue<Config>; entries: string[] }) => Promise<void>;
};

export type InferDestinationConfig<Definition> =
  Definition extends DestinationDefinition<infer Config> ? ValidationTypeValue<Config> : never;

export let destination = <Config extends ValidationType<any>>(
  definition: DestinationDefinition<Config>
) => definition;
