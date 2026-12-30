import dns from "node:dns/promises";
import net from "node:net";

const LIMITE = 40 * 1024 * 1024;

function ipPrivado(ip: string): boolean {
  if (net.isIPv6(ip)) {
    const x = ip.toLowerCase();
    if (x.startsWith("::ffff:")) return ipPrivado(x.slice(7));
    return x === "::1" || x === "::" || /^f[cd]/.test(x) || /^fe[89ab]/.test(x);
  }
  if (!net.isIPv4(ip)) return true;
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || a >= 224;
}

/** Impede que um endereço cadastrado faça o servidor acessar a rede interna. */
export async function validarDestino(url: string): Promise<URL> {
  const u = new URL(url);
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Só são aceitos endereços http e https.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) ? ipPrivado(host) : !host.includes(".") || /\.(local|internal|localhost)$/i.test(host)) throw new Error("Endereço de rede interna não permitido.");
  // Atrás de um proxy de saída a resolução de nomes acontece no proxy.
  if (!net.isIP(host) && !process.env.HTTPS_PROXY) {
    const ips = await dns.lookup(host, { all: true });
    if (ips.some((i) => ipPrivado(i.address))) throw new Error("Endereço de rede interna não permitido.");
  }
  return u;
}

export type Baixado = { corpo: Buffer; mime: string; urlFinal: string };

export async function baixar(url: string): Promise<Baixado> {
  let atual = url;
  for (let i = 0; i < 6; i++) {
    await validarDestino(atual);
    let r: Response;
    try {
      r = await fetch(atual, {
        redirect: "manual", signal: AbortSignal.timeout(45_000),
        headers: { "user-agent": "Mozilla/5.0 (compatible; RadarCultural/1.0)", accept: "text/html,application/pdf,*/*;q=0.8", "accept-language": "pt-BR,pt;q=0.9" },
      });
    } catch (e: any) {
      const c = e?.cause?.code ?? e?.cause?.message ?? e?.name;
      throw new Error(`Não foi possível acessar o endereço (${c}).`);
    }
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { atual = new URL(r.headers.get("location")!, atual).href; await r.body?.cancel(); continue; }
    if (!r.ok) { await r.body?.cancel(); throw new Error(`A página respondeu com erro ${r.status}.`); }
    const partes: Uint8Array[] = []; let tam = 0;
    for await (const p of r.body as any) { tam += p.length; if (tam > LIMITE) throw new Error("Arquivo maior que 40 MB."); partes.push(p); }
    return { corpo: Buffer.concat(partes), mime: r.headers.get("content-type") ?? "application/octet-stream", urlFinal: atual };
  }
  throw new Error("Redirecionamentos demais.");
}
