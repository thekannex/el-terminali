import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostsInSubnet } from '../www/js/net/subnet.js';
import { scanNetwork } from '../www/js/net/scan.js';

test('hostsInSubnet from full ip', () => {
  const h = hostsInSubnet('192.168.1.22');
  assert.equal(h.length, 254);
  assert.equal(h[0], '192.168.1.1');
  assert.equal(h[253], '192.168.1.254');
});

test('hostsInSubnet from 3-octet prefix', () => {
  assert.equal(hostsInSubnet('10.0.5')[41], '10.0.5.42');
  assert.equal(hostsInSubnet(' 10.0.5. ')[0], '10.0.5.1');
});

test('hostsInSubnet rejects invalid', () => {
  assert.throws(() => hostsInSubnet('300.1.1'), /Geçersiz ağ adresi/);
  assert.throws(() => hostsInSubnet('abc'), /Geçersiz ağ adresi/);
  assert.throws(() => hostsInSubnet(''), /Geçersiz ağ adresi/);
});

const FLUID = (name) => `FW version: FluidNC v3.7.8 # webcommunication: Sync: 81 # hostname:${name} # axis:3`;

test('scanNetwork finds only FluidNC hosts, sorted, with concurrency limit', async () => {
  const hosts = hostsInSubnet('192.168.1');
  let active = 0, maxActive = 0;
  const urls = [];
  const probe = async (url) => {
    urls.push(url);
    active++; maxActive = Math.max(maxActive, active);
    await new Promise((r) => setTimeout(r, 1));
    active--;
    if (url.includes('//192.168.1.42:')) return FLUID('plazma');
    if (url.includes('//192.168.1.5:')) return FLUID('kama');
    if (url.includes('//192.168.1.7:')) return '<html>router</html>';
    return null;
  };
  const found = [];
  const res = await scanNetwork(hosts, { concurrency: 10, timeoutMs: 50, probe, onFound: (f) => found.push(f) });
  assert.deepEqual(res.map((r) => r.ip), ['192.168.1.5', '192.168.1.42']);
  assert.deepEqual(res[1], { ip: '192.168.1.42', port: 80, hostname: 'plazma', version: 'v3.7.8', wsPort: 81 });
  assert.equal(found.length, 2);
  assert.ok(maxActive <= 10, `eşzamanlı ${maxActive}`);
  assert.equal(urls.length, 254);
  assert.ok(urls.includes('http://192.168.1.5:80/command?plain=%5BESP800%5D'));
});

test('scanNetwork uses custom port and survives probe exceptions', async () => {
  const probe = async (url) => {
    if (url.includes('.3:8080')) return FLUID('x');
    throw new Error('ağ hatası');
  };
  const res = await scanNetwork(['127.0.0.2', '127.0.0.3'], { port: 8080, probe });
  assert.deepEqual(res.map((r) => [r.ip, r.port]), [['127.0.0.3', 8080]]);
});

test('subnetsToScan: Wi-Fi and hotspot subnets, skips cellular, VPN, public and duplicates', async () => {
  const { subnetsToScan } = await import('../www/js/net/subnet.js');
  const addrs = [
    { ip: '10.94.37.12', prefix: 8, iface: 'rmnet_data2' },   // mobil veri (aynı 10/8 olsa da atlanır)
    { ip: '10.229.199.1', prefix: 24, iface: 'swlan0' },      // telefonun hotspot'u
    { ip: '192.168.1.40', prefix: 24, iface: 'wlan0' },       // bağlı Wi-Fi
    { ip: '192.168.1.41', prefix: 24, iface: 'wlan1' },       // aynı ağ: tekrar etmez
    { ip: '100.72.3.4', prefix: 10, iface: 'eth0' },          // operatör NAT'ı (özel ağ değil)
    { ip: '8.8.8.8', prefix: 24, iface: 'eth1' },             // genel adres
    { ip: '10.8.0.2', prefix: 24, iface: 'tun0' },            // VPN
    { ip: '169.254.10.2', prefix: 16, iface: 'wlan2' },       // link-local
    { ip: '192.168.42.129', prefix: 24, iface: 'rndis0' },    // USB tethering
  ];
  assert.deepEqual(subnetsToScan(addrs), ['192.168.1', '10.229.199', '192.168.42']);
  assert.deepEqual(subnetsToScan([]), []);
  assert.deepEqual(subnetsToScan(null), []);
});
