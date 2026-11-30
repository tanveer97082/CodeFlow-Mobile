/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { ActiveTab, TopBar } from './components/TopBar';
import { SourceExplorer } from './components/SourceExplorer';
import { MobileSimulator } from './components/MobileSimulator';
import { ArchitectureView } from './components/ArchitectureView';
import { assembleAndroidProject } from './project/projectAssembler';
import { DEFAULT_PROJECT_CONFIG, ProjectConfig } from './project/types';
import { buildZipArchive } from './utils/zipBuilder';
import gradleWrapperJarUrl from './project/assets/gradle-wrapper.jar?url';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('source');
  const [config, setConfig] = useState<ProjectConfig>(DEFAULT_PROJECT_CONFIG);

  const files = useMemo(() => assembleAndroidProject(config), [config]);

  const [selectedPath, setSelectedPath] = useState<string>(
    'app/src/main/java/com/codegecko/app/MainActivity.kt'
  );

  const handleUpdateConfig = (patch: Partial<ProjectConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleDownloadZip = async () => {
    try {
      const wrapperResponse = await fetch(gradleWrapperJarUrl);
      if (!wrapperResponse.ok) {
        throw new Error(`Unable to load Gradle wrapper JAR: HTTP ${wrapperResponse.status}`);
      }
      const wrapperJar = new Uint8Array(await wrapperResponse.arrayBuffer());
      const zipBytes = buildZipArchive(
        files.map((file) => ({
          path: `CodeGecko/${file.path}`,
          content: file.binary ? wrapperJar : file.content,
          executable: file.path === 'gradlew',
        }))
      );
      const blob = new Blob([zipBytes.buffer as ArrayBuffer], {
        type: 'application/zip',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `CodeGecko-Android-${config.versionName}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error('Unable to build Android project archive.', error);
      window.alert('Unable to create the Android project ZIP. Please retry after checking your connection.');
    }
  };

  const handleJumpToFile = (pathSuffix: string) => {
    const match = files.find((f) => f.path.endsWith(pathSuffix));
    if (match) {
      setSelectedPath(match.path);
    }
    setActiveTab('source');
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onDownloadZip={handleDownloadZip}
      />

      <main className="flex-1">
        {activeTab === 'source' && (
          <SourceExplorer
            files={files}
            selectedPath={selectedPath}
            onSelectPath={setSelectedPath}
            config={config}
            onUpdateConfig={handleUpdateConfig}
          />
        )}

        {activeTab === 'prototype' && <MobileSimulator config={config} />}

        {activeTab === 'architecture' && (
          <ArchitectureView
            files={files}
            config={config}
            onJumpToFile={handleJumpToFile}
          />
        )}
      </main>
    </div>
  );
}
