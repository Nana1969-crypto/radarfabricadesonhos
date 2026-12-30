import { hoje, lista, type Banco, type Linha } from "./banco.ts";
import { enriquecer, listar } from "./crud.ts";
import { rotulo, vocabulario as v } from "./vocabulario.ts";

export type Criterio = { nome: string; peso: number; resultado: "atende" | "parcial" | "nao_atende" | "sem_dados"; justificativa: string; eliminatorio?: boolean };
export type Analise = {
  alvo: "edital" | "empresa"; alvo_id: number; nome: string; instituicao: string; projeto_id: number; projeto: string; classificacao: "alta" | "media" | "baixa";
  pontuacao: number; completude: number; justificativa: string; criterios: Criterio[]; link: string | null; ultima_verificacao: string | null; confianca: string; situacao: string;
};

const musicais = ["musica", "musica_erudita", "formacao_musical", "orquestras", "aquisicao_instrumentos"];
const sociais = ["criancas_adolescentes", "inclusao_social", "educacao", "desenvolvimento_comunitario", "democratizacao_acesso", "formacao_artistica"];
const valorDe = { atende: 1, parcial: 0.5, nao_atende: 0, sem_dados: 0 };
const nomes = (l: readonly { valor: string; rotulo: string }[], xs: string[]) => xs.map((x) => rotulo(l, x).toLowerCase()).join(", ");
const real = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const ufs = (s?: string | null) => (s ?? "").toUpperCase().split(/[^A-Z]+/).filter((x) => x.length === 2);

/** Compara um projeto com um edital ou uma empresa. Recebe registros já enriquecidos. */
export function analisar(p: Linha, a: Linha, alvo: "edital" | "empresa", apoios: Linha[] = [], dia = hoje()): Analise {
  const cs: Criterio[] = [];
  const add = (nome: string, peso: number, resultado: Criterio["resultado"], justificativa: string, eliminatorio = false) => cs.push({ nome, peso, resultado, justificativa, eliminatorio: eliminatorio && resultado === "nao_atende" });
  const areasP = lista(p.areas), areasA = lista(a.areas), mecs = lista(a.mecanismos);

  if (!mecs.length) add("Mecanismo de incentivo", 20, "sem_dados", "O mecanismo aceito não está registrado.");
  else if (mecs.includes(p.mecanismo)) add("Mecanismo de incentivo", 20, "atende", `Aceita ${rotulo(v.mecanismos, p.mecanismo)}, o mecanismo do projeto.`);
  else add("Mecanismo de incentivo", 20, "nao_atende", `Opera com ${nomes(v.mecanismos, mecs)}; o projeto usa ${rotulo(v.mecanismos, p.mecanismo)}.`, true);

  const mus = areasA.filter((x) => musicais.includes(x) && areasP.includes(x));
  if (!areasA.length) add("Área cultural", 25, "sem_dados", "As áreas contempladas não estão registradas.");
  else if (mus.length) add("Área cultural", 25, "atende", `Contempla expressamente ${nomes(v.areas, mus)}.`);
  else if (areasA.some((x) => x === "cultura_geral" || areasP.includes(x))) add("Área cultural", 25, "parcial", "Apoia cultura ou temas próximos, mas sem menção específica à música.");
  else add("Área cultural", 25, "nao_atende", `As áreas registradas (${nomes(v.areas, areasA)}) não incluem as do projeto.`, true);

  const u = ufs(alvo === "edital" ? a.ufs : a.uf);
  if (u.length) add("Localização", 15, u.includes(p.uf) ? "atende" : "nao_atende", u.includes(p.uf) ? `${p.uf} está entre os estados contemplados.` : `Atuação registrada só em ${u.join(", ")}; o projeto é em ${p.uf ?? "local não informado"}.`, true);
  else if (a.abrangencia === "nacional") add("Localização", 15, "atende", "Abrangência nacional.");
  else if (a.municipio && p.municipio) { const ok = a.municipio.toLowerCase().includes(p.municipio.toLowerCase()); add("Localização", 15, ok ? "atende" : "nao_atende", ok ? `Contempla ${p.municipio}.` : `Restrito a ${a.municipio}.`, true); }
  else add("Localização", 15, "sem_dados", "A área de atuação não está registrada.");

  const soc = areasA.filter((x) => sociais.includes(x) && areasP.includes(x));
  if (!areasA.length) add("Público e impacto social", 10, "sem_dados", "Não há informação sobre público prioritário.");
  else add("Público e impacto social", 10, soc.length >= 2 ? "atende" : soc.length ? "parcial" : "sem_dados", soc.length ? `Prioridades em comum: ${nomes(v.areas, soc)}.` : "O público prioritário do patrocinador não está registrado.");

  if (alvo === "edital") {
    const s = a.situacao as string;
    if (["aberto", "continuo"].includes(s)) add("Prazo de inscrição", 10, "atende", a.data_encerramento ? `Inscrições abertas por mais ${a.dias_restantes} dia(s).` : "Recebe inscrições em fluxo contínuo.");
    else if (s === "futuro") add("Prazo de inscrição", 10, "parcial", "As inscrições ainda não abriram.");
    else if (["encerrado", "suspenso"].includes(s)) add("Prazo de inscrição", 10, "nao_atende", s === "encerrado" ? "As inscrições estão encerradas." : "A seleção está suspensa ou cancelada.", true);
    else add("Prazo de inscrição", 10, "sem_dados", "A abertura ainda não foi confirmada na fonte oficial.");

    const saldo = p.saldo_captacao;
    if (a.valor_maximo == null || saldo == null) add("Valor", 10, "sem_dados", a.valor_maximo == null ? "O valor máximo por projeto não está registrado." : "O saldo a captar do projeto não está confirmado.");
    else if (saldo <= a.valor_maximo) add("Valor", 10, "atende", `O saldo de ${real(saldo)} cabe no limite de ${real(a.valor_maximo)}.`);
    else add("Valor", 10, "parcial", `O limite de ${real(a.valor_maximo)} cobre só parte do saldo de ${real(saldo)}.`);

    const conflitos: string[] = [];
    if (p.captacao_fim && a.data_resultado && a.data_resultado > p.captacao_fim) conflitos.push("o resultado sai depois do fim do prazo de captação");
    if (p.execucao_fim && a.execucao_inicio && a.execucao_inicio > p.execucao_fim) conflitos.push("a execução exigida começa depois do fim do projeto");
    if (p.execucao_inicio && a.execucao_fim && a.execucao_fim < p.execucao_inicio) conflitos.push("a execução exigida termina antes do início do projeto");
    const temDatas = (p.captacao_fim && a.data_resultado) || (p.execucao_fim && a.execucao_inicio) || (p.execucao_inicio && a.execucao_fim);
    add("Cronograma", 10, conflitos.length ? "nao_atende" : temDatas ? "atende" : "sem_dados", conflitos.length ? `Conflito: ${conflitos.join("; ")}.` : temDatas ? "As datas registradas são compatíveis." : "Faltam datas do projeto ou do edital para comparar.", true);
  } else {
    const canal: Record<string, [Criterio["resultado"], string]> = {
      edital_aberto: ["atende", "Tem edital público."], cadastro_continuo: ["atende", "Recebe projetos em cadastro contínuo."], selecao_periodica: ["parcial", "Recebe projetos em seleções periódicas."],
      sob_consulta: ["parcial", "Recebe propostas sob consulta."], programa_sem_chamada: ["parcial", "Tem programa de patrocínio, sem chamada aberta."], sem_canal: ["sem_dados", "Não há canal público de submissão identificado."],
    };
    add("Forma de recebimento", 15, ...canal[a.canal]);
    const m = apoios.filter((x) => /m[úu]sic|orquestr|concert|sinf[ôo]nic|instrument/i.test(`${x.projeto_apoiado} ${x.descricao ?? ""}`));
    add("Histórico de apoio", 15, m.length ? "atende" : apoios.length ? "parcial" : "sem_dados", m.length ? `Há fonte registrada de apoio a projeto musical: ${m[0].projeto_apoiado}.` : apoios.length ? "Há apoio cultural registrado, mas nenhum na área musical." : "Nenhum apoio foi registrado.");
  }

  const comDados = cs.filter((x) => x.resultado !== "sem_dados");
  const pesoDados = comDados.reduce((s, x) => s + x.peso, 0), pesoTotal = cs.reduce((s, x) => s + x.peso, 0);
  const pontuacao = pesoDados ? Math.round((100 * comDados.reduce((s, x) => s + x.peso * valorDe[x.resultado], 0)) / pesoDados) : 0;
  const completude = Math.round((100 * pesoDados) / pesoTotal);
  const elim = cs.filter((x) => x.eliminatorio);
  const ok = (n: string) => cs.find((x) => x.nome === n)?.resultado === "atende";

  let classificacao: Analise["classificacao"], justificativa: string;
  if (p.captacao_encerrada) { classificacao = "baixa"; justificativa = "O projeto já concluiu a captação e não deve ser oferecido a patrocinadores."; }
  else if (elim.length) { classificacao = "baixa"; justificativa = `Impedimento: ${elim.map((x) => x.justificativa).join(" ")}`; }
  else if (completude < 40) { classificacao = "baixa"; justificativa = `Dados insuficientes: só ${completude}% dos critérios puderam ser avaliados. Complete o cadastro antes de abordar.`; }
  else if (pontuacao >= 75) {
    const faltas = [
      !ok("Mecanismo de incentivo") && "o mecanismo aceito não está confirmado", !ok("Área cultural") && "não há menção específica à música", completude < 65 && `só ${completude}% dos critérios têm dados`,
      a.confianca !== "confirmado_oficial" && "as informações não foram confirmadas na fonte oficial",
    ].filter(Boolean);
    classificacao = faltas.length ? "media" : "alta";
    justificativa = faltas.length ? `${["Histórico de apoio", "Forma de recebimento", "Área cultural"].map((k) => cs.find((x) => x.nome === k && x.resultado === "atende")?.justificativa).filter(Boolean).slice(0, 2).join(" ") || "Os critérios avaliados são favoráveis."} Ressalva: ${faltas.join("; ")}.` : `Mecanismo, área e requisitos avaliados combinam com o projeto. ${cs.filter((x) => x.resultado === "atende").slice(0, 3).map((x) => x.justificativa).join(" ")}`;
  } else {
    classificacao = pontuacao >= 50 && completude >= 40 ? "media" : "baixa";
    const fracos = cs.filter((x) => ["parcial", "nao_atende"].includes(x.resultado));
    justificativa = fracos.length ? fracos.map((x) => x.justificativa).join(" ") : `Faltam dados para uma avaliação mais segura: só ${completude}% dos critérios puderam ser avaliados.`;
  }
  if (a.requisitos) cs.push({ nome: "Requisitos do edital", peso: 0, resultado: "sem_dados", justificativa: `Conferir manualmente: ${a.requisitos}` });
  return {
    alvo, alvo_id: a.id, nome: a.nome, instituicao: alvo === "edital" ? a.instituicao : a.setor ?? "", projeto_id: p.id, projeto: p.nome, classificacao, pontuacao, completude, justificativa, criterios: cs,
    link: alvo === "edital" ? a.link_oficial ?? a.fonte_url : a.canal_inscricao ?? a.site, ultima_verificacao: a.ultima_verificacao, confianca: a.confianca, situacao: alvo === "edital" ? a.situacao : a.canal,
  };
}

const ordem = { alta: 0, media: 1, baixa: 2 };
export function analisarProjeto(db: Banco, projetoId: number, incluirEncerrados = false): Analise[] {
  const bruto = db.prepare("SELECT * FROM projetos WHERE id = ?").get(projetoId) as Linha | undefined;
  if (!bruto) return [];
  const p = enriquecer(db, "projetos", bruto);
  const apoios = db.prepare("SELECT * FROM apoios").all() as Linha[];
  return [
    ...listar(db, "editais").filter((e) => incluirEncerrados || !["encerrado", "suspenso"].includes(e.situacao)).map((e) => analisar(p, e, "edital")),
    ...listar(db, "empresas").map((e) => analisar(p, e, "empresa", apoios.filter((x) => x.empresa_id === e.id))),
  ].sort((a, b) => ordem[a.classificacao] - ordem[b.classificacao] || b.pontuacao * b.completude - a.pontuacao * a.completude);
}
