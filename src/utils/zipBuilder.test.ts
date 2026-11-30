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
