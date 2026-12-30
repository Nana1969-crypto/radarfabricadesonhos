import { diasEntre, hoje, type Linha } from "./banco.ts";
import { config } from "./config.ts";

/**
 * Situação do edital, sempre calculada a partir das datas e da verificação — nunca digitada.
 * "Aberto" exige confirmação na fonte oficial; sem ela, o máximo é "Abertura a confirmar".
 */
export function situacaoEdital(e: Linha, dia = hoje()): string {
  if (e.suspenso) return "suspenso";
  if (e.data_encerramento && e.data_encerramento < dia) return "encerrado";
  if (e.data_abertura && e.data_abertura > dia) return "futuro";
  if (e.fluxo_continuo) return e.confianca === "confirmado_oficial" ? "continuo" : "a_confirmar";
  if (e.data_encerramento) return e.confianca === "confirmado_oficial" ? "aberto" : "a_confirmar";
  return "sem_data";
}

export function verificacaoVencida(l: Linha, dia = hoje()): boolean {
  return !l.ultima_verificacao || diasEntre(l.ultima_verificacao, dia) > config.diasValidadeVerificacao;
}

export function enriquecerEdital(e: Linha, dia = hoje()): Linha {
  const situacao = situacaoEdital(e, dia);
  return {
    ...e,
    situacao,
    verificacao_vencida: verificacaoVencida(e, dia),
    dias_restantes: e.data_encerramento && ["aberto", "a_confirmar"].includes(situacao) ? diasEntre(dia, e.data_encerramento) : null,
  };
}

export function enriquecerProjeto(p: Linha, dia = hoje()): Linha {
  const completo = p.valor_aprovado != null && p.valor_captado != null;
  const concluida = ["captacao_concluida", "em_execucao", "prestacao_contas", "encerrado"].includes(p.situacao);
  return {
    ...p,
    saldo_captacao: concluida ? 0 : completo ? Math.max(0, p.valor_aprovado - p.valor_captado) : null,
    captacao_encerrada: concluida,
    dias_captacao: p.captacao_fim ? diasEntre(dia, p.captacao_fim) : null,
    salic: p.salic_retrato ? JSON.parse(p.salic_retrato) : null, salic_retrato: undefined,
    salic_pendente: p.mecanismo === "rouanet" && !p.salic_confirmado_em,
  };
}
