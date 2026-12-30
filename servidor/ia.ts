import Anthropic from "@anthropic-ai/sdk";
import { config, iaDisponivel } from "./config.ts";

let cliente: Anthropic | null = null;
const obter = () => (cliente ??= new Anthropic({ timeout: 5 * 60_000 }));

export class ErroIA extends Error {}

/** Chamada única à Claude API, com troca automática de modelo em caso de recusa do principal. */
export async function chamar(params: Record<string, unknown>): Promise<Anthropic.Beta.BetaMessage> {
  if (!iaDisponivel()) throw new ErroIA("A chave da Claude API não está configurada.");
  const mensagens = [...(params.messages as Anthropic.Beta.BetaMessageParam[])];
  try {
    for (let i = 0; i < 4; i++) {
      const r = await obter().beta.messages.stream({
        model: config.modeloIA, max_tokens: 16000, output_config: { effort: "medium" }, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", ...params, messages: mensagens,
      } as any).finalMessage();
      if (r.stop_reason === "pause_turn") { mensagens.push({ role: "assistant", content: r.content as Anthropic.Beta.BetaContentBlockParam[] }); continue; }
      if (r.stop_reason === "refusal") throw new ErroIA("A IA não respondeu a esta pergunta. Reformule e tente de novo.");
      if (r.stop_reason === "max_tokens" || (r.stop_reason as string) === "schema_enforcement_failed") throw new ErroIA("A resposta da IA veio incompleta. Tente de novo.");
      return r;
    }
    throw new ErroIA("A pesquisa da IA demorou demais. Tente uma pergunta mais específica.");
  } catch (e) {
    if (e instanceof ErroIA) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new ErroIA("A chave da Claude API foi recusada. Confira a configuração.");
    if (e instanceof Anthropic.RateLimitError) throw new ErroIA("O limite de uso da Claude API foi atingido. Tente de novo em instantes.");
    if (e instanceof Anthropic.APIConnectionError) throw new ErroIA("Não foi possível conectar à Claude API.");
    if (e instanceof Anthropic.APIError) throw new ErroIA(`A Claude API respondeu com erro ${e.status}.`);
    throw e;
  }
}

export const textoDe = (r: Anthropic.Beta.BetaMessage) => r.content.map((b) => (b.type === "text" ? b.text : "")).join("");

/** Endereços efetivamente devolvidos pela pesquisa na web nesta resposta. */
export function urlsPesquisadas(r: Anthropic.Beta.BetaMessage): Map<string, string> {
  const m = new Map<string, string>();
  for (const b of r.content) if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const x of b.content) m.set(x.url, x.title);
  return m;
}
