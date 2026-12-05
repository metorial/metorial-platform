export type Ecosystem = 'npm' | 'cargo' | 'go';

export type Scope = 'distributed' | 'hosted';

export type Level = 'allow' | 'warn' | 'deny';

export type LicenseFile = {
  name: string;
  kind: 'license' | 'notice';
  text: string;
};

export type Dependency = {
  ecosystem: Ecosystem;
  name: string;
  version: string;
  production: boolean;
  declaredLicense: string | null;
  repository: string | null;
  files: LicenseFile[];
  resolved: boolean;
  sources: string[];
};

export type SourceUnit = {
  ecosystem: Ecosystem;
  directory: string;
  lockfile: string;
};
