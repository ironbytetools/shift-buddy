const test = require('node:test');
const assert = require('node:assert');
const K = require('../src/js/link.js');

const SDP = [
  'v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
  'a=candidate:1 1 udp 2122260223 192.168.1.20 50000 typ host generation 0',
  'a=candidate:2 1 udp 2122194687 abcd-1234.local 50001 typ host generation 0',
  'a=candidate:3 1 tcp 1518280447 192.168.1.20 9 typ host tcptype active',
  'a=candidate:4 1 udp 2122260223 fe80::1 50002 typ host generation 0',
  'a=ice-ufrag:Ab+c', 'a=ice-pwd:0123456789abcdef/ghijklm', 'a=fingerprint:sha-256 ' + Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':'),
  'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000'
].join('\r\n');

test('encode keeps only what a data channel needs, short enough for a small QR', () => {
  const c = K.encode(SDP, 'o');
  assert.ok(c.startsWith('SB1~o~Ab+c~0123456789abcdef/ghijklm~'));
  assert.ok(c.length < 200, c.length);
  assert.ok(!c.includes(' 9 '));
});

test('decode rebuilds a valid offer with the same credentials and UDP candidates', () => {
  const d = K.decode(K.encode(SDP, 'o'));
  assert.equal(d.role, 'o');
  assert.equal(d.candidates, 3);
  assert.match(d.sdp, /a=ice-ufrag:Ab\+c\r\n/);
  assert.match(d.sdp, /a=ice-pwd:0123456789abcdef\/ghijklm\r\n/);
  assert.match(d.sdp, /a=fingerprint:sha-256 00:01:02:03:.*:1F\r\n/);
  assert.match(d.sdp, /a=setup:actpass/);
  assert.match(d.sdp, / 192\.168\.1\.20 50000 typ host/);
  assert.match(d.sdp, / abcd-1234\.local 50001 typ host/);
  assert.match(d.sdp, / fe80::1 50002 typ host/);
});

test('answer codes rebuild with setup active', () => {
  assert.match(K.decode(K.encode(SDP, 'a')).sdp, /a=setup:active/);
});

test('bad codes give a plain reason', () => {
  assert.ok(K.decode('hello').error);
  assert.ok(K.decode('SB1~x~a~b~c~d').error);
  assert.match(K.decode('SB1~o~a~b~AAAA~').error, /Wi-Fi/);
});
