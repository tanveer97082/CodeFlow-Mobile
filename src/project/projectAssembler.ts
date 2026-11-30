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
} {
  const requiredSuffixes = [
    'settings.gradle.kts',
    'gradle/libs.versions.toml',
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
  let totalLines = 0;

  for (const file of files) {
    const lines = file.content.split('\n');
    totalLines += lines.length;
    lines.forEach((line, index) => {
      if (/\b(TODO|FIXME|PLACEHOLDER)\b/i.test(line)) {
        placeholderMatches.push(`${file.path}:${index + 1}`);
      }
    });
  }

  return {
    totalFiles: files.length,
    totalLines,
    placeholderMatches,
    missingRequired,
  };
}
