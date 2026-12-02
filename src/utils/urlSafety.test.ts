import test from 'node:test';
import assert from 'node:assert/strict';
import { isDisallowedHostname, isDisallowedIpAddress } from './urlSafety';

test('isDisallowedIpAddress blocks loopback, private, metadata, and CGNAT IPs while allowing public IPs', () => {
  assert.equal(isDisallowedIpAddress('127.0.0.1'), true);
  assert.equal(isDisallowedIpAddress('10.0.0.5'), true);
  assert.equal(isDisallowedIpAddress('172.16.0.1'), true);
  assert.equal(isDisallowedIpAddress('192.168.1.1'), true);
  assert.equal(isDisallowedIpAddress('169.254.169.254'), true);
  assert.equal(isDisallowedIpAddress('100.64.0.1'), true);
  assert.equal(isDisallowedIpAddress('::1'), true);
  assert.equal(isDisallowedIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isDisallowedIpAddress('fe80::1'), true);
  assert.equal(isDisallowedIpAddress('fc00::1'), true);

  assert.equal(isDisallowedIpAddress('1.1.1.1'), false);
  assert.equal(isDisallowedIpAddress('8.8.8.8'), false);
  assert.equal(isDisallowedIpAddress('104.26.10.228'), false);
});

test('isDisallowedHostname blocks localhost and internal domains while allowing freesound.org', () => {
  assert.equal(isDisallowedHostname('localhost'), true);
  assert.equal(isDisallowedHostname('metadata.google.internal'), true);
  assert.equal(isDisallowedHostname('printer.local'), true);
  assert.equal(isDisallowedHostname('freesound.org'), false);
  assert.equal(isDisallowedHostname('cdn.freesound.org'), false);
});
