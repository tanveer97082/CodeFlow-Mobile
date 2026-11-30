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
