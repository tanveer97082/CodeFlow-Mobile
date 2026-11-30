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

  const geckoManager = files.find((f) => f.path.endsWith('GeckoManager.kt'));
  assert.ok(geckoManager);
  assert.match(geckoManager.content, /session\.autofillSession/);
  assert.match(geckoManager.content, /Autofill\.Delegate/);
  assert.match(geckoManager.content, /activityDelegate/);
  assert.match(geckoManager.content, /accounts\.google\.com/);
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
