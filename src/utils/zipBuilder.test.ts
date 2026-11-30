import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZipArchive, computeCrc32 } from './zipBuilder';

test('computeCrc32 matches standard IEEE 802.3 vector', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(computeCrc32(bytes), 0xcbf43926);
});

test('buildZipArchive produces valid local header, central directory, and EOCD signatures', () => {
  const archive = buildZipArchive([
    { path: 'settings.gradle.kts', content: 'rootProject.name = "CodeGecko"\n' },
    { path: 'app/build.gradle.kts', content: 'android { compileSdk = 35 }\n' },
  ]);

  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  // Local File Header signature at offset 0
  assert.equal(view.getUint32(0, true), 0x04034b50);

  // End of Central Directory signature at length - 22
  const eocdOffset = archive.byteLength - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  // Total entries = 2
  assert.equal(view.getUint16(eocdOffset + 8, true), 2);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);

  // Central Directory offset points to PK\x01\x02
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  assert.equal(view.getUint32(cdOffset, true), 0x02014b50);
});

test('buildZipArchive preserves binary entries and executable Unix file mode', () => {
  const jarBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x7f]);
  const archive = buildZipArchive([
    { path: 'gradlew', content: '#!/bin/sh\n', executable: true },
    { path: 'gradle/wrapper/gradle-wrapper.jar', content: jarBytes },
  ]);
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const wrapperNameLength = 'gradlew'.length;
  assert.equal(archive[30 + wrapperNameLength], '#'.charCodeAt(0));

  const jarOffset = 30 + 'gradlew'.length + '#!/bin/sh\n'.length;
  const jarNameLength = 'gradle/wrapper/gradle-wrapper.jar'.length;
  const jarDataOffset = jarOffset + 30 + jarNameLength;
  assert.deepEqual(Array.from(archive.slice(jarDataOffset, jarDataOffset + jarBytes.length)), Array.from(jarBytes));

  const eocdOffset = archive.length - 22;
  const centralOffset = view.getUint32(eocdOffset + 16, true);
  const firstNameLength = view.getUint16(centralOffset + 28, true);
  assert.equal(view.getUint32(centralOffset + 38, true) >>> 16, 0o100755);
  const secondEntryOffset = centralOffset + 46 + firstNameLength;
  assert.equal(view.getUint32(secondEntryOffset + 38, true) >>> 16, 0o100644);
});
