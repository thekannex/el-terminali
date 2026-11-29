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
