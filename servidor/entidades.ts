import { vocabulario as v, type Opcao } from "./vocabulario.ts";

export type TipoCampo = "texto" | "longo" | "data" | "dinheiro" | "numero" | "url" | "email" | "opcao" | "opcoes" | "ref" | "booleano";
export type Campo = {
  nome: string; rotulo: string; tipo: TipoCampo; obrigatorio?: boolean; opcoes?: readonly Opcao[]; ref?: string; secao?: string; ajuda?: string;
  /** Dado pessoal (LGPD): o valor nunca é gravado no histórico nem enviado à IA. */
  pessoal?: boolean;
};
export type Entidade = { tabela: string; singular: string; titulo: string; campos: Campo[]; ordem: string; pai?: string };

const c = (nome: string, rotulo: string, tipo: TipoCampo = "texto", extra: Partial<Campo> = {}): Campo => ({ nome, rotulo, tipo, ...extra });
const em = (secao: string, ...campos: Campo[]) => campos.map((x) => ({ ...x, secao }));

const verificacao = em("Fonte e verificação",
  c("fonte_url", "Fonte da informação", "url", { ajuda: "Endereço em que a informação foi encontrada." }),
  c("confianca", "Grau de confirmação", "opcao", { opcoes: v.confiancas, obrigatorio: true, ajuda: "“Confirmado” exige ter aberto a página oficial ou o regulamento." }),
  c("ultima_verificacao", "Última verificação", "data"),
);

export const entidades: Record<string, Entidade> = {
  empresas: {
    tabela: "empresas", singular: "empresa", titulo: "nome", ordem: "nome COLLATE NOCASE",
    campos: [
      ...em("Identificação",
        c("nome", "Nome", "texto", { obrigatorio: true }), c("setor", "Setor econômico"), c("localizacao", "Localização"), c("uf", "UF de atuação prioritária", "texto", { ajuda: "Siglas separadas por vírgula. Vazio: sem restrição conhecida." }),
        c("abrangencia", "Abrangência", "opcao", { opcoes: v.abrangencias }), c("site", "Site oficial", "url")),
      ...em("Perfil de patrocínio",
        c("historico", "Histórico de patrocínio cultural", "longo"), c("mecanismos", "Mecanismos utilizados", "opcoes", { opcoes: v.mecanismos }),
        c("areas", "Áreas de interesse", "opcoes", { opcoes: v.areas }), c("perfil_projetos", "Perfil dos projetos apoiados", "longo")),
      ...em("Como receber propostas",
        c("canal", "Forma de recebimento", "opcao", { opcoes: v.canais, obrigatorio: true }), c("periodo_propostas", "Período de recebimento"),
        c("contato_institucional", "Contato institucional"), c("canal_inscricao", "Canal oficial de inscrição", "url"), c("regulamento", "Regulamento", "url")),
      ...verificacao, ...em("Fonte e verificação", c("observacoes", "Observações estratégicas", "longo")),
    ],
  },
  apoios: {
    tabela: "apoios", singular: "apoio documentado", titulo: "projeto_apoiado", ordem: "ano DESC, id DESC", pai: "empresa_id",
    campos: [
      c("empresa_id", "Empresa", "ref", { ref: "empresas", obrigatorio: true }), c("projeto_apoiado", "Projeto apoiado", "texto", { obrigatorio: true }), c("ano", "Ano", "numero"),
      c("mecanismo", "Mecanismo", "opcao", { opcoes: v.mecanismos }), c("descricao", "Descrição", "longo"), c("fonte_url", "Fonte que comprova", "url", { obrigatorio: true }),
    ],
  },
  editais: {
    tabela: "editais", singular: "edital", titulo: "nome", ordem: "data_encerramento",
    campos: [
      ...em("Identificação",
        c("nome", "Nome do edital", "texto", { obrigatorio: true }), c("instituicao", "Instituição responsável", "texto", { obrigatorio: true }), c("empresa_id", "Empresa cadastrada", "ref", { ref: "empresas" }),
        c("descricao", "Descrição", "longo"), c("objetivo", "Objetivo", "longo"), c("areas", "Áreas contempladas", "opcoes", { opcoes: v.areas }), c("mecanismos", "Mecanismo de financiamento", "opcoes", { opcoes: v.mecanismos })),
      ...em("Valores e alcance",
        c("valor_total", "Valor total disponível", "dinheiro"), c("valor_maximo", "Valor máximo por projeto", "dinheiro"), c("abrangencia", "Abrangência", "opcao", { opcoes: v.abrangencias }),
        c("ufs", "Estados contemplados", "texto", { ajuda: "Siglas separadas por vírgula. Vazio: todo o país ou não informado." }), c("municipio", "Município")),
      ...em("Participação", c("perfil_proponentes", "Perfil dos proponentes elegíveis", "longo"), c("requisitos", "Requisitos de participação", "longo"), c("documentacao", "Documentação exigida", "longo")),
      ...em("Prazos",
        c("fluxo_continuo", "Recebe inscrições em fluxo contínuo", "booleano"), c("data_abertura", "Abertura das inscrições", "data"), c("data_encerramento", "Encerramento das inscrições", "data"),
        c("data_resultado", "Divulgação do resultado", "data"), c("execucao_inicio", "Início da execução", "data"), c("execucao_fim", "Fim da execução", "data"), c("suspenso", "Suspenso ou cancelado", "booleano")),
      ...em("Fonte e verificação", c("link_oficial", "Link oficial", "url"), c("regulamento", "Regulamento", "url")),
      ...verificacao, ...em("Fonte e verificação", c("observacoes", "Observações", "longo")),
    ],
  },
  projetos: {
    tabela: "projetos", singular: "projeto", titulo: "nome", ordem: "id",
    campos: [
      ...em("Identificação",
        c("nome", "Nome", "texto", { obrigatorio: true }), c("pronac", "PRONAC ou número do processo"), c("mecanismo", "Mecanismo de incentivo", "opcao", { opcoes: v.mecanismos, obrigatorio: true }),
        c("situacao", "Situação", "opcao", { opcoes: v.situacoesProjeto, obrigatorio: true })),
      ...em("Conteúdo",
        c("resumo", "Resumo", "longo"), c("objetivos", "Objetivos", "longo"), c("metodologia", "Metodologia", "longo"), c("publico", "Público beneficiado", "longo"), c("impacto_social", "Impacto social", "longo"),
        c("areas", "Áreas culturais", "opcoes", { opcoes: v.areas }), c("municipio", "Município"), c("uf", "UF")),
      ...em("Valores e prazos",
        c("valor_aprovado", "Valor aprovado para captação", "dinheiro"), c("valor_captado", "Valor captado", "dinheiro"), c("captacao_fim", "Fim do prazo de captação", "data"),
        c("execucao_inicio", "Início da execução", "data"), c("execucao_fim", "Fim da execução", "data")),
      ...em("Conferência no SALIC",
        c("salic_confirmado_em", "Dados conferidos no SALIC em", "data", { ajuda: "Sem esta data o sistema não permite registrar envio de proposta de projeto Rouanet." }), c("salic_observacao", "O que foi conferido", "longo"), c("observacoes", "Observações", "longo")),
    ],
  },
  despesas: {
    tabela: "despesas", singular: "despesa", titulo: "descricao", ordem: "id", pai: "projeto_id",
    campos: [
      c("projeto_id", "Projeto", "ref", { ref: "projetos", obrigatorio: true }), c("descricao", "Descrição", "texto", { obrigatorio: true }), c("quantidade", "Quantidade", "numero"), c("valor", "Valor", "dinheiro"),
      c("situacao", "Situação", "opcao", { opcoes: v.situacoesDespesa, obrigatorio: true }),
      c("justificativa_distincao", "Por que é distinta da despesa já financiada", "longo", { ajuda: "Só é necessária quando o sistema encontra despesa semelhante já financiada em outro projeto." }),
    ],
  },
  relacionamentos: {
    tabela: "relacionamentos", singular: "contato", titulo: "id", ordem: "COALESCE(data_acompanhamento, '9999') , id DESC",
    campos: [
      ...em("Contato",
        c("empresa_id", "Empresa", "ref", { ref: "empresas", obrigatorio: true }), c("projeto_id", "Projeto apresentado", "ref", { ref: "projetos" }), c("edital_id", "Edital", "ref", { ref: "editais" }),
        c("status", "Status", "opcao", { opcoes: v.statusCrm, obrigatorio: true }), c("responsavel", "Responsável pelo contato", "texto", { pessoal: true }), c("cargo", "Cargo", "texto", { pessoal: true }),
        c("email", "E-mail institucional", "email", { pessoal: true }), c("telefone", "Telefone", "texto", { pessoal: true })),
      ...em("Andamento",
        c("data_abordagem", "Data da abordagem", "data"), c("proxima_acao", "Próxima ação"), c("data_acompanhamento", "Data de acompanhamento", "data"),
        c("resposta", "Resposta", "longo"), c("valor_formalizado", "Valor formalizado", "dinheiro", { ajuda: "Preencha só quando o patrocínio estiver formalizado." })),
    ],
  },
  interacoes: {
    tabela: "interacoes", singular: "registro de comunicação", titulo: "resumo", ordem: "data DESC, id DESC", pai: "relacionamento_id",
    campos: [
      c("relacionamento_id", "Contato", "ref", { ref: "relacionamentos", obrigatorio: true }), c("data", "Data", "data", { obrigatorio: true }), c("tipo", "Tipo", "opcao", { opcoes: v.tiposInteracao, obrigatorio: true }),
      c("resumo", "O que aconteceu", "longo", { obrigatorio: true, pessoal: true }),
    ],
  },
  propostas: {
    tabela: "propostas", singular: "proposta", titulo: "documento", ordem: "data_envio DESC, id DESC", pai: "relacionamento_id",
    campos: [
      c("relacionamento_id", "Contato", "ref", { ref: "relacionamentos", obrigatorio: true }), c("data_envio", "Data de envio", "data", { obrigatorio: true }), c("documento", "Documento enviado", "texto", { obrigatorio: true }),
      c("valor_solicitado", "Valor solicitado", "dinheiro"), c("resultado", "Resultado", "opcao", { opcoes: v.resultadosProposta, obrigatorio: true }), c("resposta", "Resposta", "longo"), c("data_resposta", "Data da resposta", "data"),
    ],
  },
  eventos: {
    tabela: "eventos", singular: "data", titulo: "titulo", ordem: "data",
    campos: [
      c("titulo", "Título", "texto", { obrigatorio: true }), c("tipo", "Tipo", "opcao", { opcoes: v.tiposEvento, obrigatorio: true }), c("data", "Data", "data", { obrigatorio: true }), c("data_fim", "Até", "data"),
      c("edital_id", "Edital", "ref", { ref: "editais" }), c("empresa_id", "Empresa", "ref", { ref: "empresas" }), c("estimativa", "É estimativa, sem confirmação oficial", "booleano"),
      c("fonte_url", "Fonte", "url"), c("observacoes", "Observações", "longo"),
    ],
  },
  normas: {
    tabela: "normas", singular: "norma", titulo: "nome", ordem: "mecanismo, data",
    campos: [
      ...em("Identificação",
        c("nome", "Nome", "texto", { obrigatorio: true }), c("apelido", "Nome usual"), c("tipo", "Tipo", "opcao", { opcoes: v.tiposNorma, obrigatorio: true }), c("numero", "Número"), c("data", "Data", "data"),
        c("orgao", "Órgão emissor"), c("mecanismo", "Mecanismo a que se aplica", "opcao", { opcoes: v.mecanismosNorma, obrigatorio: true }), c("tema", "Temas"), c("ementa", "Ementa ou descrição", "longo")),
      ...em("Fonte e vigência",
        c("link_oficial", "Link oficial", "url", { obrigatorio: true }), c("data_publicacao", "Data de publicação", "data"), c("vigencia", "Situação de vigência", "opcao", { opcoes: v.vigencias, obrigatorio: true }),
        c("vigencia_verificada_em", "Vigência conferida em", "data"), c("observacoes", "Observações", "longo")),
    ],
  },
  fontes: {
    tabela: "fontes", singular: "fonte monitorada", titulo: "nome", ordem: "nome COLLATE NOCASE",
    campos: [
      c("nome", "Nome", "texto", { obrigatorio: true }), c("url", "Endereço", "url", { obrigatorio: true }), c("tipo", "Tipo", "opcao", { opcoes: v.tiposFonte, obrigatorio: true }),
      c("grupo", "Assunto", "opcao", { opcoes: v.gruposFonte, obrigatorio: true, ajuda: "Define em qual atualização a fonte é consultada." }),
      c("palavras_chave", "Palavras-chave dos links", "texto", { ajuda: "Só para portais. Separe por vírgula. Vazio: edital, chamada, seleção, patrocínio, inscrições, projetos culturais." }),
      c("edital_id", "Edital relacionado", "ref", { ref: "editais" }), c("empresa_id", "Empresa relacionada", "ref", { ref: "empresas" }), c("ativa", "Monitorar", "booleano"),
    ],
  },
};
