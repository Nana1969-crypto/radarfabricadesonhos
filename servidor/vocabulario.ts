/** Vocabulário controlado do sistema. É servido ao front-end em /api/meta. */
export type Opcao = { valor: string; rotulo: string };
const o = (pares: Record<string, string>): Opcao[] => Object.entries(pares).map(([valor, rotulo]) => ({ valor, rotulo }));

export const vocabulario = {
  mecanismos: o({
    rouanet: "Lei Rouanet (federal)",
    lic_rs: "LIC/RS (estadual)",
    lic_municipal: "Lei municipal de incentivo",
    lei_estadual_outra: "Lei de incentivo de outro estado",
    recursos_proprios: "Recursos próprios (patrocínio direto)",
    fundo_publico: "Fundo público / fomento direto",
    doacao: "Doação",
    outro_incentivo: "Outra lei de incentivo",
  }),
  areas: o({
    musica: "Música",
    musica_erudita: "Música erudita",
    formacao_musical: "Formação musical",
    orquestras: "Orquestras",
    educacao: "Educação",
    inclusao_social: "Inclusão social",
    criancas_adolescentes: "Crianças e adolescentes",
    formacao_artistica: "Formação artística",
    desenvolvimento_comunitario: "Desenvolvimento comunitário",
    democratizacao_acesso: "Democratização do acesso",
    patrimonio: "Patrimônio e difusão cultural",
    aquisicao_instrumentos: "Aquisição de instrumentos",
    artes_cenicas: "Artes cênicas",
    artes_visuais: "Artes visuais",
    audiovisual: "Audiovisual",
    literatura: "Livro e literatura",
    cultura_geral: "Cultura em geral",
  }),
  abrangencias: o({
    nacional: "Nacional",
    estadual: "Estadual",
    municipal: "Municipal",
    regional: "Regional (vários municípios ou estados)",
  }),
  confiancas: o({
    confirmado_oficial: "Confirmado na fonte oficial",
    fonte_secundaria: "Fonte secundária",
    nao_confirmado: "Não confirmado",
  }),
  situacoesEdital: o({
    aberto: "Aberto",
    continuo: "Fluxo contínuo",
    futuro: "Futuro",
    a_confirmar: "Abertura a confirmar",
    sem_data: "Sem datas divulgadas",
    suspenso: "Suspenso ou cancelado",
    encerrado: "Encerrado",
  }),
  canais: o({
    edital_aberto: "Edital público aberto",
    selecao_periodica: "Seleção periódica",
    cadastro_continuo: "Cadastro contínuo",
    sob_consulta: "Propostas sob consulta",
    programa_sem_chamada: "Programa de patrocínio sem chamada aberta",
    sem_canal: "Sem canal público identificado",
  }),
  statusCrm: o({
    identificada: "Identificada",
    em_pesquisa: "Em pesquisa",
    elegivel: "Elegível",
    contato_pendente: "Contato pendente",
    contatada: "Contatada",
    proposta_enviada: "Proposta enviada",
    em_analise: "Em análise",
    aprovada: "Aprovada",
    recusada: "Recusada",
    sem_retorno: "Sem retorno",
    patrocinio_formalizado: "Patrocínio formalizado",
  }),
  situacoesProjeto: o({
    em_elaboracao: "Em elaboração",
    em_captacao: "Aprovado, em captação",
    captacao_concluida: "Captação concluída",
    em_execucao: "Em execução",
    prestacao_contas: "Prestação de contas",
    encerrado: "Encerrado",
  }),
  situacoesDespesa: o({ financiada: "Já financiada", a_captar: "A captar" }),
  tiposInteracao: o({
    email: "E-mail", telefone: "Telefone", reuniao: "Reunião", formulario: "Formulário ou plataforma", mensagem: "Mensagem", nota: "Anotação interna",
  }),
  resultadosProposta: o({ enviada: "Enviada", em_analise: "Em análise", aprovada: "Aprovada", recusada: "Recusada", sem_retorno: "Sem retorno" }),
  tiposEvento: o({
    previsao_abertura: "Previsão de abertura", periodo_recorrente: "Período recorrente de seleção", resultado: "Divulgação de resultado",
    prazo_envio: "Prazo de envio", outro: "Outro",
  }),
  tiposNorma: o({
    lei: "Lei", lei_complementar: "Lei complementar", decreto: "Decreto", instrucao_normativa: "Instrução normativa", portaria: "Portaria",
    resolucao: "Resolução", manual: "Manual", orientacao: "Orientação oficial", edital: "Edital ou regulamento",
  }),
  vigencias: o({
    vigente: "Vigente (conferida)", nao_verificada: "Vigência não verificada", alterada: "Vigente com alterações", revogada: "Revogada", minuta: "Minuta ou consulta pública",
  }),
  mecanismosNorma: o({
    rouanet: "Lei Rouanet (federal)", lic_rs: "LIC/RS (estadual)", municipal_poa: "Porto Alegre (municipal)", geral: "Norma geral",
  }),
  tiposFonte: o({ pagina: "Página única (detecta mudança)", portal: "Portal (detecta novos links)", salic: "Pesquisa de patrocinadores no SALIC" }),
  gruposFonte: o({ editais: "Editais e chamadas", patrocinadores: "Empresas e patrocínio", normas: "Legislação e normas" }),
  tiposAtualizacao: o({ completa: "Atualização completa", editais: "Editais, chamadas e prazos", patrocinadores: "Empresas e programas de patrocínio", normas: "Legislação, normas e regulamentos" }),
  estadosAtualizacao: o({ andamento: "Em andamento", concluida: "Concluída", parcial: "Concluída com falhas", falhou: "Falhou", interrompida: "Interrompida" }),
  categoriasNovidade: o({
    oportunidade: "Novas oportunidades", abertura: "Inscrições abertas", encerramento: "Inscrições encerradas", prazo: "Mudanças de prazo", empresa: "Novas empresas", canal: "Novos canais de submissão",
    norma: "Alterações legislativas", conferencia: "Precisa de conferência",
  }),
  papeis: o({ admin: "Administração", editor: "Edição", leitor: "Consulta" }),
} as const;

export const rotulo = (lista: readonly Opcao[], valor: unknown) => lista.find((x) => x.valor === valor)?.rotulo ?? String(valor ?? "");
