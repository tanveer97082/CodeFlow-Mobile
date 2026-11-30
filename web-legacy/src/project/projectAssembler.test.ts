import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleAndroidProject,
  auditProjectDeliverables,
  buildAsciiFolderTree,
} from '../project/projectAssembler';

test('assembled Android project contains all required deliverables with zero placeholders', () => {
  const files = assembleAndroidProject({
    githubOwner: 'octocat',
    githubRepo: 'gecko-codespaces',
    googleWebClientId: '12345.apps.googleusercontent.com',
  });

  const audit = auditProjectDeliverables(files);
  assert.deepEqual(audit.missingRequired, []);
  assert.deepEqual(audit.validationIssues, []);
  assert.deepEqual(audit.placeholderMatches, []);
  assert.ok(audit.totalFiles >= 30, `Expected >=30 files, got ${audit.totalFiles}`);
  assert.ok(audit.totalLines >= 1500, `Expected substantial production code, got ${audit.totalLines}`);

  const appGradle = files.find((f) => f.path === 'app/build.gradle.kts');
  assert.ok(appGradle);
  assert.match(appGradle.content, /GITHUB_OWNER", "\\"octocat\\""/);
  assert.match(appGradle.content, /GITHUB_REPO", "\\"gecko-codespaces\\""/);
  assert.match(appGradle.content, /GOOGLE_WEB_CLIENT_ID", "\\"12345\.apps\.googleusercontent\.com\\""/);
  assert.match(appGradle.content, /libs\.androidx\.credentials/);
  assert.match(appGradle.content, /libs\.googleid/);
  assert.match(appGradle.content, /compileSdk = 35/);
  assert.match(appGradle.content, /minSdk = 26/);
  assert.match(appGradle.content, /JavaVersion\.VERSION_17/);
  assert.match(files.find((f) => f.path === 'gradlew')?.content ?? '', /GradleWrapperMain/);
  assert.equal(files.find((f) => f.path.endsWith('gradle-wrapper.jar'))?.binary, true);

  const workflow = files.find((f) => f.path === '.github/workflows/build-apk.yml');
  assert.ok(workflow);
  assert.match(workflow.content, /branches:\s*\n\s+- main/);
  assert.match(workflow.content, /workflow_dispatch:/);
  assert.match(workflow.content, /app\/build\/outputs\/apk\/debug\/\*\.apk/);
  assert.doesNotMatch(workflow.content, /assembleRelease|softprops\/action-gh-release/);

  const geckoManager = files.find((f) => f.path.endsWith('GeckoManager.kt'));
  assert.ok(geckoManager);
  assert.match(geckoManager.content, /session\.autofillSession/);
  assert.match(geckoManager.content, /Autofill\.Delegate/);
  assert.match(geckoManager.content, /activityDelegate/);
  assert.match(geckoManager.content, /accounts\.google\.com/);
  assert.match(geckoManager.content, /USER_AGENT_MODE_DESKTOP/);
  assert.match(geckoManager.content, /VIEWPORT_MODE_DESKTOP/);
  assert.match(geckoManager.content, /fun loadUrlInActiveSession/);
  assert.match(geckoManager.content, /fun setUiScale/);

  const themesXml = files.find((f) => f.path.endsWith('themes.xml'));
  assert.ok(themesXml);
  assert.match(themesXml.content, /shortEdges/);
  assert.match(themesXml.content, /windowFullscreen/);

  const mainActivity = files.find((f) => f.path.endsWith('MainActivity.kt'));
  assert.ok(mainActivity);
  assert.match(mainActivity.content, /LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES/);
  assert.match(mainActivity.content, /BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE/);
  assert.match(mainActivity.content, /WindowInsetsCompat\.Type\.systemBars\(\)/);
  assert.match(mainActivity.content, /https:\/\/github\.com\/\?tab=repositories/);
  assert.match(mainActivity.content, /https:\/\/github\.dev\//);
  assert.ok(!mainActivity.content.includes('fontFamily = null'));

  const toolbar = files.find((f) => f.path.endsWith('CodingToolbarView.kt'));
  assert.ok(toolbar);
  assert.match(toolbar.content, /"Layouts ▾"/);
  assert.match(toolbar.content, /"Terminal ▾"/);
  assert.match(toolbar.content, /addControl\(row, "Copilot"/);
  assert.match(toolbar.content, /binding\.rowDigits/);
  assert.match(toolbar.content, /binding\.rowTop/);
  assert.match(toolbar.content, /binding\.rowMiddle/);
  assert.match(toolbar.content, /binding\.rowCode/);
  assert.match(toolbar.content, /binding\.rowBottom/);
  assert.match(toolbar.content, /"Backspace"/);
  assert.match(toolbar.content, /"Enter"/);
  assert.match(toolbar.content, /"Space"/);
  assert.match(toolbar.content, /"Split Editor Right/);
  assert.match(mainActivity.content, /"layout-split-right" -> dispatchShortcut/);
  assert.match(mainActivity.content, /"Backslash", 220, ctrl = true/);
  assert.match(mainActivity.content, /"layout-sidebar" -> dispatchShortcut/);
  assert.match(mainActivity.content, /"KeyB", 66, ctrl = true/);

  const drawerXml = files.find((f) => f.path.endsWith('drawer_profiles.xml'));
  assert.ok(drawerXml);
  assert.match(drawerXml.content, /btnMyRepositories/);
  assert.match(drawerXml.content, /btnMyCodespaces/);
  assert.match(drawerXml.content, /etQuickRepo/);
  assert.match(drawerXml.content, /sliderUiScale/);

  const keyboardXml = files.find((f) => f.path.endsWith('view_coding_toolbar.xml'));
  assert.ok(keyboardXml);
  for (const rowId of ['rowDigits', 'rowTop', 'rowMiddle', 'rowCode', 'rowBottom']) {
    assert.match(keyboardXml.content, new RegExp(`@\\+id/${rowId}`));
  }
});

test('generated Android package paths and namespace stay consistent for custom package names', () => {
  const packageName = 'org.example.codespaces.client';
  const files = assembleAndroidProject({ packageName });
  const audit = auditProjectDeliverables(files);
  assert.deepEqual(audit.validationIssues, []);
  assert.ok(files.some((file) =>
    file.path === `app/src/main/java/${packageName.replace(/\./g, '/')}/MainActivity.kt`
  ));
  assert.ok(files.some((file) =>
    file.path === `app/src/main/java/${packageName.replace(/\./g, '/')}/CodingToolbarView.kt`
  ));
  assert.ok(files.find((file) => file.path === 'app/build.gradle.kts')?.content.includes(`namespace = "${packageName}"`));
});

test('generated Kotlin sources contain valid string interpolation with no stray backslash escapes', () => {
  const files = assembleAndroidProject();
  const kotlinFiles = files.filter((f) => f.path.endsWith('.kt'));
  assert.equal(kotlinFiles.length, 8);

  for (const kt of kotlinFiles) {
    assert.ok(
      !kt.content.includes('\\${'),
      `Found stray escaped interpolation in ${kt.path}`
    );
    assert.ok(
      kt.content.startsWith('package com.codegecko.app'),
      `Missing package declaration in ${kt.path}`
    );
  }
});

test('ASCII folder tree renders root project and key directories', () => {
  const files = assembleAndroidProject();
  const tree = buildAsciiFolderTree(files);
  assert.match(tree, /^CodeGecko\//);
  assert.match(tree, /settings\.gradle\.kts/);
  assert.match(tree, /build-apk\.yml/);
  assert.match(tree, /MainActivity\.kt/);
});
