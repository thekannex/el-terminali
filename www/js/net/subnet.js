// '192.168.1.22' ya da '192.168.1' → ['192.168.1.1', ..., '192.168.1.254'] (/24 ağ)
export function hostsInSubnet(ipOrPrefix) {
  const parts = String(ipOrPrefix ?? '').trim().replace(/\.$/, '').split('.');
  const octets = parts.slice(0, 3);
  const valid = (parts.length === 3 || parts.length === 4) &&
    parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
  if (!valid) throw new Error('Geçersiz ağ adresi');
  const prefix = octets.map(Number).join('.');
  const hosts = [];
  for (let i = 1; i <= 254; i++) hosts.push(`${prefix}.${i}`);
  return hosts;
}

// Telefonun ağ arayüzlerinden taranacak /24 ağları seçer.
// addrs: [{ ip, prefix, iface }] (yerli eklentiden). Mobil veri, VPN, genel ve link-local adresler atlanır;
// önce bağlı Wi-Fi, sonra telefonun kendi hotspot'u, sonra USB/Ethernet gelir.
const SKIP_IFACE = /^(rmnet|ccmni|pdp|v4-|clat|tun|ppp|dummy|lo|ipsec|radio|seth|wwan|usb_rmnet)/i;

function isPrivate(ip) {
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function rank(iface) {
  if (/^wlan\d/i.test(iface)) return 0;
  if (/^(swlan|ap|softap|wifi|wl)/i.test(iface)) return 1;
  return 2;
}

export function subnetsToScan(addrs) {
  if (!Array.isArray(addrs)) return [];
  const ok = addrs.filter((a) => a && /^\d+\.\d+\.\d+\.\d+$/.test(a.ip) && !SKIP_IFACE.test(a.iface ?? '') && isPrivate(a.ip));
  ok.sort((x, y) => rank(x.iface ?? '') - rank(y.iface ?? ''));
  const out = [];
  for (const a of ok) {
    const p = a.ip.split('.').slice(0, 3).join('.');
    if (!out.includes(p)) out.push(p);
  }
  return out;
}
