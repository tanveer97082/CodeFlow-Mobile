import { buildExtensionAndCiFiles } from './extensionAndCi';
import { buildGradleFiles } from './gradleFiles';
import { buildKotlinCoreFiles } from './kotlinCore';
import { buildKotlinFeatureFiles } from './kotlinFeatures';
import { buildManifestAndResources } from './manifestAndRes';
import { DEFAULT_PROJECT_CONFIG, ProjectConfig, ProjectFile } from './types';

export function assembleAndroidProject(
  overrides: Partial<ProjectConfig> = {}
): ProjectFile[] {
  const config: ProjectConfig = {
    ...DEFAULT_PROJECT_CONFIG,
    ...overrides,
    githubOwner: (overrides.githubOwner ?? DEFAULT_PROJECT_CONFIG.githubOwner).trim() || DEFAULT_PROJECT_CONFIG.githubOwner,
    githubRepo: (overrides.githubRepo ?? DEFAULT_PROJECT_CONFIG.githubRepo).trim() || DEFAULT_PROJECT_CONFIG.githubRepo,
    googleWebClientId: (overrides.googleWebClientId ?? DEFAULT_PROJECT_CONFIG.googleWebClientId).trim() || DEFAULT_PROJECT_CONFIG.googleWebClientId,
  };

  return [
    ...buildGradleFiles(config),
    ...buildManifestAndResources(config),
    ...buildKotlinCoreFiles(config),
    ...buildKotlinFeatureFiles(config),
    ...buildExtensionAndCiFiles(config),
  ];
}

export function buildAsciiFolderTree(files: ProjectFile[]): string {
  interface TreeNode {
    name: string;
    children: Map<string, TreeNode>;
  }

  const root: TreeNode = { name: 'CodeGecko', children: new Map() };

  for (const file of files) {
    const parts = file.path.split('/');
    let current = root;
    for (const part of parts) {
      if (!current.children.has(part)) {
        current.children.set(part, { name: part, children: new Map() });
      }
      current = current.children.get(part)!;
    }
  }

  const lines: string[] = ['CodeGecko/'];

  function walk(node: TreeNode, prefix: string) {
    const entries = Array.from(node.children.values()).sort((a, b) => {
      const aDir = a.children.size > 0;
      const bDir = b.children.size > 0;
      if (aDir !== bDir) return aDir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    entries.forEach((child, idx) => {
      const isLast = idx === entries.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const suffix = child.children.size > 0 ? '/' : '';
      lines.push(`${prefix}${connector}${child.name}${suffix}`);
      if (child.children.size > 0) {
        walk(child, prefix + (isLast ? '    ' : '│   '));
      }
    });
  }

  walk(root, '');
  return lines.join('\n');
}

export function auditProjectDeliverables(files: ProjectFile[]): {
  totalFiles: number;
  totalLines: number;
  placeholderMatches: string[];
  missingRequired: string[];
  validationIssues: string[];
} {
  const requiredSuffixes = [
    'gradlew',
    'gradlew.bat',
    'settings.gradle.kts',
    'gradle/libs.versions.toml',
    'gradle/wrapper/gradle-wrapper.jar',
    'gradle/wrapper/gradle-wrapper.properties',
    'build.gradle.kts',
    'app/build.gradle.kts',
    'AndroidManifest.xml',
    'MainActivity.kt',
    'GeckoManager.kt',
    'ProfileManager.kt',
    'CredentialAuthManager.kt',
    'CodingToolbarView.kt',
    'JsInjector.kt',
    'UpdateManager.kt',
    'KeepAliveService.kt',
    'codespace_bridge/manifest.json',
    'codespace_bridge/content.js',
    'codespace_bridge/styles.css',
    '.github/workflows/build-apk.yml',
  ];

  const missingRequired = requiredSuffixes.filter(
    (suffix) => !files.some((f) => f.path.endsWith(suffix))
  );

  const placeholderMatches: string[] = [];
  const validationIssues: string[] = [];
  const paths = new Set<string>();
  let totalLines = 0;

  for (const file of files) {
    if (paths.has(file.path)) validationIssues.push(`Duplicate project path: ${file.path}`);
    paths.add(file.path);
    const lines = file.content.split('\n');
    totalLines += lines.length;
    lines.forEach((line, index) => {
      if (/\b(TODO|FIXME)\b/i.test(line) || /^\s*(?:(?:\/\/|#|<!--|\/\*)\s*)?PLACEHOLDER\s*(?:-->|\*\/)?\s*$/i.test(line)) {
        placeholderMatches.push(`${file.path}:${index + 1}`);
      }
    });
  }

  const appGradle = files.find((file) => file.path === 'app/build.gradle.kts')?.content ?? '';
  const namespace = appGradle.match(/^\s*namespace\s*=\s*"([^"]+)"/m)?.[1];
  if (!namespace) {
    validationIssues.push('app/build.gradle.kts is missing a valid namespace.');
  } else {
    const expectedSourceDirectory = `app/src/main/java/${namespace.replace(/\./g, '/')}/`;
    for (const source of files.filter((file) => file.path.endsWith('.kt'))) {
      if (!source.path.startsWith(expectedSourceDirectory)) {
        validationIssues.push(`Kotlin source path does not match namespace: ${source.path}`);
      }
      if (!new RegExp(`^package\\s+${namespace.replace(/\./g, '\\.')}\\s*$`, 'm').test(source.content)) {
        validationIssues.push(`Kotlin package does not match namespace: ${source.path}`);
      }
    }

    const resources = new Set<string>();
    for (const file of files.filter((entry) => entry.path.startsWith('app/src/main/res/'))) {
      const pathParts = file.path.split('/');
      const resourceType = pathParts[pathParts.length - 2];
      if (resourceType === 'values') {
        for (const match of file.content.matchAll(/<([a-z][\w]*)\s+[^>]*name="([^"]+)"/g)) {
          resources.add(`${match[1]}/${match[2]}`);
        }
      } else {
        resources.add(`${resourceType}/${pathParts[pathParts.length - 1].replace(/\.[^.]+$/, '')}`);
      }
    }

    const externalStyles = new Set([
      'Widget.Material3.Button.OutlinedButton',
      'Widget.Material3.Button.TextButton',
      'Theme.Material3.Dark.NoActionBar',
      'ThemeOverlay.Material3.MaterialAlertDialog',
    ]);
    const androidResourceReference = /@(color|string|style|drawable|xml|mipmap|layout)\/([\w.]+)/g;
    for (const file of files.filter((entry) => entry.language === 'xml')) {
      for (const match of file.content.matchAll(androidResourceReference)) {
        const resource = `${match[1]}/${match[2]}`;
        if (match[1] === 'style' && externalStyles.has(match[2])) continue;
        if (!resources.has(resource)) {
          validationIssues.push(`Unresolved Android resource ${resource} in ${file.path}`);
        }
      }
    }

    for (const source of files.filter((file) => file.path.endsWith('.kt'))) {
      for (const match of source.content.matchAll(/(?<!android\.)\bR\.(color|string|style|drawable|xml|mipmap|layout)\.([\w]+)/g)) {
        if (!resources.has(`${match[1]}/${match[2]}`)) {
          validationIssues.push(`Unresolved Android resource R.${match[1]}.${match[2]} in ${source.path}`);
        }
      }
    }
  }

  const versionCatalog = files.find((file) => file.path === 'gradle/libs.versions.toml')?.content ?? '';
  const catalogAliases = new Set(
    Array.from(versionCatalog.matchAll(/^([a-z][\w-]*)\s*=/gm), (match) => match[1])
  );
  for (const file of files.filter((entry) => entry.path.endsWith('.gradle.kts'))) {
    for (const match of file.content.matchAll(/\blibs\.((?:plugins\.)?[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*)*)/g)) {
      const aliasPath = match[1].replace(/^plugins\./, '').replace(/\./g, '-');
      if (!catalogAliases.has(aliasPath)) {
        validationIssues.push(`Unresolved Gradle version-catalog alias libs.${match[1]} in ${file.path}`);
      }
    }
  }

  const wrapperProperties = files.find((file) => file.path === 'gradle/wrapper/gradle-wrapper.properties')?.content ?? '';
  if (!files.find((file) => file.path === 'gradle/wrapper/gradle-wrapper.jar')?.binary) {
    validationIssues.push('Gradle wrapper JAR must be included as a binary project file.');
  }
  if (!files.find((file) => file.path === 'gradlew')?.content.startsWith('#!/bin/sh')) {
    validationIssues.push('POSIX Gradle wrapper launcher is missing its shell entrypoint.');
  }
  if (!files.find((file) => file.path === 'gradlew.bat')?.content.startsWith('@echo off')) {
    validationIssues.push('Windows Gradle wrapper launcher is missing its batch entrypoint.');
  }
  if (!/distributionUrl=https\\:\/\/services\.gradle\.org\/distributions\/gradle-8\.11\.1-bin\.zip/.test(wrapperProperties)) {
    validationIssues.push('Gradle wrapper distribution does not match the supported 8.11.1 version.');
  }
  const workflow = files.find((file) => file.path === '.github/workflows/build-apk.yml')?.content ?? '';
  for (const requiredWorkflowContent of [
    'actions/checkout@v4',
    'actions/setup-java@v4',
    'distribution: temurin',
    'java-version: "17"',
    'gradle/actions/setup-gradle@v4',
    'chmod +x gradlew',
    './gradlew assembleDebug',
    'actions/upload-artifact@v4',
    'app/build/outputs/apk/debug/*.apk',
  ]) {
    if (!workflow.includes(requiredWorkflowContent)) {
      validationIssues.push(`GitHub Actions workflow is missing: ${requiredWorkflowContent}`);
    }
  }

  return {
    totalFiles: files.length,
    totalLines,
    placeholderMatches,
    missingRequired,
    validationIssues,
  };
}
