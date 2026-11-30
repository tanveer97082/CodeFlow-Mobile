export type FileCategory = 'gradle' | 'manifest' | 'kotlin' | 'extension' | 'ci' | 'resources';

export interface ProjectConfig {
  githubOwner: string;
  githubRepo: string;
  googleWebClientId: string;
  packageName: string;
  versionName: string;
  geckoViewVersion: string;
}

export interface ProjectFile {
  path: string;
  name: string;
  language: 'kotlin' | 'xml' | 'toml' | 'javascript' | 'css' | 'json' | 'yaml' | 'properties';
  category: FileCategory;
  summary: string;
  content: string;
  binary?: boolean;
}

export const DEFAULT_PROJECT_CONFIG: ProjectConfig = {
  githubOwner: 'YOUR_USERNAME',
  githubRepo: 'codegecko-android',
  googleWebClientId: 'YOUR_GOOGLE_WEB_CLIENT_ID.apps.googleusercontent.com',
  packageName: 'com.codegecko.app',
  versionName: '1.0.0',
  geckoViewVersion: '161.0.20261118180411',
};
