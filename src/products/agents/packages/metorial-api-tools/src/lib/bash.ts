import type { Command, ExecResult } from 'just-bash';
import type { JSONSchema7 } from 'ai';
import type { AgentApiCatalog, AgentApiClient, AgentApiOperation } from './types';

let commandName = 'metorial';

let normalize = (value: string) => value.toLowerCase().replace(/[-_]/g, '');

let fail = (message: string, exitCode = 1): ExecResult => ({
  stdout: '',
  stderr: `${commandName}: ${message}\n`,
  exitCode,
  stdoutKind: 'text'
});

let ok = (stdout: string): ExecResult => ({
  stdout,
  stderr: '',
  exitCode: 0,
  stdoutKind: 'text'
});

let usage = (catalog: AgentApiCatalog) =>
  [
    `Usage: ${commandName} <group> <operation> [<path-param>...] [--json '{...}' | --json @file] [--<field> <value>...]`,
    `       ${commandName} <operation_key> ...`,
    `       ${commandName} <group>              list the operations of a group`,
    `       ${commandName} describe <key>       show the input schema of an operation`,
    '',
    'Only read operations run from bash. Use the matching tool for anything that changes state.',
    'Output is JSON, so it pipes into jq and redirects into files.',
    '',
    'Groups:',
    ...catalog.groups.map(g => `  ${g.group} (${g.operationCount})`)
  ].join('\n') + '\n';

let resolveOperation = (catalog: AgentApiCatalog, args: string[]) => {
  let tokens = args.map(a => a.replace(/-/g, '_'));
  let max = Math.min(tokens.length, 6);

  for (let count = max; count >= 1; count--) {
    let op = catalog.byKey.get(tokens.slice(0, count).join('_'));
    if (op) return { op, rest: args.slice(count) };
  }

  let inGroup = catalog.operations.filter(op => op.group == tokens[0]);
  for (let count = max; count >= 2; count--) {
    let suffix = `_${tokens.slice(1, count).join('_')}`;
    let matches = inGroup.filter(op => op.key.endsWith(suffix));
    if (matches.length == 1) return { op: matches[0]!, rest: args.slice(count) };
  }

  return undefined;
};

let schemaTypeOf = (schema: unknown): string | undefined => {
  if (!schema || typeof schema != 'object') return undefined;
  let s = schema as JSONSchema7;
  if (typeof s.type == 'string') return s.type;
  let variants = s.anyOf ?? s.oneOf;
  if (variants) {
    for (let variant of variants) {
      let type = schemaTypeOf(variant);
      if (type && type != 'null') return type;
    }
  }
  return undefined;
};

let coerce = (raw: string, schema: unknown): unknown => {
  let type = schemaTypeOf(schema);
  if (type == 'number' || type == 'integer') {
    let n = Number(raw);
    return Number.isNaN(n) ? raw : n;
  }
  if (type == 'boolean') return raw == 'true' || raw == '1';
  if (type == 'object' || type == 'array') {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  return raw;
};

let describeOperation = (op: AgentApiOperation) =>
  JSON.stringify(
    {
      key: op.key,
      title: op.title,
      method: op.method,
      path: op.path,
      effect: op.effect,
      input: op.inputSchema
    },
    null,
    2
  ) + '\n';

export let createMetorialBashCommand = (d: {
  catalog: AgentApiCatalog;
  client: AgentApiClient;
}): Command => ({
  name: commandName,
  async execute(args, ctx): Promise<ExecResult> {
    let { catalog, client } = d;

    if (!args.length || args[0] == '--help' || args[0] == '-h' || args[0] == 'help') {
      return ok(usage(catalog));
    }

    if (args[0] == 'describe') {
      let resolved = resolveOperation(catalog, args.slice(1));
      if (!resolved) return fail(`unknown operation "${args.slice(1).join(' ')}"`);
      return ok(describeOperation(resolved.op));
    }

    let resolved = resolveOperation(catalog, args);

    if (!resolved) {
      let groupName = args[0]!.replace(/-/g, '_');
      let inGroup = catalog.operations.filter(op => op.group == groupName);
      if (inGroup.length && args.length == 1) {
        return ok(
          inGroup
            .map(op => `${op.key}\t${op.effect}\t${op.method} ${op.path}\t${op.title}`)
            .join('\n') + '\n'
        );
      }
      return fail(
        `unknown operation "${args.join(' ')}". Run "${commandName} <group>" to list a group's operations.`
      );
    }

    let { op, rest } = resolved;

    if (op.effect != 'read') {
      return fail(
        `${op.key} is a ${op.effect} operation and cannot run from bash. Call the ${op.key} tool instead (find it with tool_search); it asks the user for approval when needed.`,
        126
      );
    }

    let input: Record<string, unknown> = {};
    let positional: string[] = [];
    let fieldNames = Object.keys((op.inputSchema.properties ?? {}) as Record<string, unknown>);

    for (let i = 0; i < rest.length; i++) {
      let arg = rest[i]!;

      if (arg == '--json') {
        let value = rest[++i];
        if (value === undefined) return fail('--json needs a value');
        try {
          let text = value.startsWith('@')
            ? await ctx.fs.readFile(ctx.fs.resolvePath(ctx.cwd, value.slice(1)))
            : value;
          let parsed = JSON.parse(text);
          if (!parsed || typeof parsed != 'object' || Array.isArray(parsed)) {
            return fail('--json must be a JSON object');
          }
          Object.assign(input, parsed);
        } catch (err) {
          return fail(`invalid --json: ${err instanceof Error ? err.message : String(err)}`);
        }
        continue;
      }

      if (arg.startsWith('--') && arg.length > 2) {
        let [flag, inline] = arg.slice(2).split(/=(.*)/s, 2) as [string, string | undefined];
        let field = fieldNames.find(name => normalize(name) == normalize(flag));
        if (!field) return fail(`unknown option --${flag} for ${op.key}`);

        let schema = (op.inputSchema.properties as Record<string, unknown>)[field];
        let value = inline ?? rest[++i];
        if (value === undefined) return fail(`--${flag} needs a value`);

        let coerced = coerce(value, schema);
        if (schemaTypeOf(schema) == 'array' && !Array.isArray(coerced)) {
          let existing = input[field];
          input[field] = Array.isArray(existing) ? [...existing, coerced] : [coerced];
        } else {
          input[field] = coerced;
        }
        continue;
      }

      positional.push(arg);
    }

    for (let [index, value] of positional.entries()) {
      let param = op.pathParams[index];
      if (!param) return fail(`unexpected argument "${value}"`);
      input[param] = value;
    }

    let result = await client.call(op, input);

    if (!result.ok) {
      let code = result.error.code ? ` ${result.error.code}` : '';
      return fail(
        `${op.key} failed with status ${result.status}${code}: ${result.error.message}`
      );
    }

    return ok(JSON.stringify(result.body, null, 2) + '\n');
  }
});
