import { httpGet } from './http.js';
import { parseEsp800 } from '../fluidnc/parse.js';

const lastOctet = (ip) => Number(ip.split('.').pop());

// Verilen adreslerde FluidNC arar. Found = { ip, port, hostname, version, wsPort }
export async function scanNetwork(hosts, {
  port = 80, concurrency = 40, timeoutMs = 800, probe = httpGet, onFound,
} = {}) {
  const found = [];
  let next = 0;

  async function worker() {
    while (next < hosts.length) {
      const ip = hosts[next++];
      let text = null;
      try {
        text = await probe(`http://${ip}:${port}/command?plain=%5BESP800%5D`, timeoutMs);
      } catch {
        text = null;
      }
      const info = parseEsp800(text);
      if (!info.isFluidNC) continue;
      const f = { ip, port, hostname: info.hostname, version: info.version, wsPort: info.wsPort };
      found.push(f);
      onFound?.(f);
    }
  }

  const n = Math.max(1, Math.min(concurrency, hosts.length));
  await Promise.all(Array.from({ length: n }, worker));
  return found.sort((a, b) => lastOctet(a.ip) - lastOctet(b.ip));
}
