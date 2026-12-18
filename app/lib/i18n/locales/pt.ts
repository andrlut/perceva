import type { Translations } from './en';

const pt: Translations = {
  common: {
    ok: 'OK',
    cancel: 'Cancelar',
    save: 'Salvar',
    delete: 'Excluir',
    edit: 'Editar',
    close: 'Fechar',
    back: 'Voltar',
    next: 'Próximo',
    done: 'Pronto',
    confirm: 'Confirmar',
    loading: 'Carregando…',
    retry: 'Tentar de novo',
    yes: 'Sim',
    no: 'Não',
    error: 'Algo deu errado',
    today: 'Hoje',
    yesterday: 'Ontem',
    tomorrow: 'Amanhã',
    optional: 'opcional',
    skip: 'Pular',
    none: 'Nenhum',
    all: 'Todos',
    add: 'Adicionar',
    remove: 'Remover',
    archive: 'Arquivar',
    unarchive: 'Desarquivar',
    create: 'Criar',
    update: 'Atualizar',
    unknownError: 'Erro desconhecido',
    clear: 'Limpar',
    search: 'Buscar',
    gotIt: 'Entendi',
    trend: 'TENDÊNCIA',
    changeIcon: 'Trocar',
    // Variante a11y autocontida — o Pressable da linha de ícone suprime o
    // texto interno pro leitor de tela, então o label precisa nomear o objeto.
    changeIconA11y: 'Trocar ícone',
  },

  a11y: {
    prevMonth: 'Mês anterior',
    nextMonth: 'Próximo mês',
    prevPeriod: 'Período anterior',
    nextPeriod: 'Próximo período',
    decreaseQty: 'Diminuir quantidade',
    increaseQty: 'Aumentar quantidade',
    xpByDimension: 'Distribuição de XP por dimensão',
    scoreByDimension: 'Pontuação por dimensão',
    stopTracking: 'Parar de acompanhar esta recompensa',
    dayCellEmpty: 'sem registro',
    dayCellXp: '{{xp}} XP',
    dayCellNote: 'com anotação',
    dayCellSpent: '{{coins}} moedas gastas',
    dayCellRedemptions: {
      one: '{{count}} resgate',
      other: '{{count}} resgates',
    },
    dayCellPractices: {
      one: '{{count}} prática',
      other: '{{count}} práticas',
    },
    dayCellFiltered: 'fora do filtro atual',
  },

  taskForm: {
    descPlaceholderOwn: 'Uma nota sua, se quiser',
    whyItMatters: 'Por que ela importa',
    newTitle: 'Nova prática',
    editTitle: 'Editar prática',
    titleLabel: 'Título',
    titlePlaceholder: 'Rotina matinal, 20 flexões, …',
    descLabel: 'Descrição (opcional)',
    descPlaceholder: 'Notas, lembretes…',
    iconLabel: 'Ícone',
    // Tamanho de linha (renderiza com numberOfLines={2} na linha compacta
    // de ícone); a célula Auto do picker carrega a explicação de herança.
    iconHint: 'Aparece no card. Padrão: o da sub-área.',
    iconAutoA11y: 'Usar ícone do sub principal',
    info: {
      title: 'O nome que aparece no card da prática. Curto e direto funciona melhor: "Meditar 10 min", "Ler antes de dormir".',
      description: 'Opcional. Um lembrete pra você: por que essa prática importa, ou como você quer fazer. Fica guardada junto com a prática.',
      reminder: 'Uma notificação com o nome da prática, no horário que você escolher.\n\nEla só toca nos dias em que a prática aparece em Hoje. Se você já fez ou pulou a prática naquele dia, o lembrete daquele dia não toca.\n\nPrática semanal ou mensal sem dia marcado não aparece em Hoje, então não tem como lembrar: marque os dias primeiro.\n\nOs lembretes ficam armados pros próximos 7 dias e se renovam cada vez que você abre o app.',
      recurrence: 'Diária: aparece em Hoje todo dia.\n\nSemanal: você escolhe quantas vezes por semana. Marcando dias (ex.: Seg e Qua), ela aparece em Hoje nesses dias. Sem dia marcado, fica em Todas as práticas pra você fazer quando der, até completar as vezes da semana.\n\nMensal: igual à semanal, mas no mês. Com um dia marcado, aparece em Hoje nesse dia; em meses sem ele (ex.: dia 31), cai no último dia do mês.\n\nVezes por período: quantas marcações fecham o dia, a semana ou o mês. Numa diária com mais de 1 vez, a primeira marcação tira ela da lista e as outras você soma no +1 de Feitas hoje.',
    },
    infoA11y: 'Sobre: {{section}}',
    subsLabel: 'O que ela treina',
    subsHint: 'Toque nas sub-áreas que esta prática treina. Cada uma recebe as próprias estrelas, de 1 a 5.',
    recurrenceLabel: 'Com que frequência',
    reminder: {
      label: 'Lembrete',
      toggle: 'Me lembrar desta prática',
      toggleHint: 'Só nos dias em que ela aparece em Hoje, e só se ainda estiver aberta.',
      time: 'Horário',
      needsDays: 'Escolha os dias pra poder ter lembrete.',
      needsDay: 'Escolha o dia pra poder ter lembrete.',
      sheetTitle: 'Que horas te lembrar?',
      sheetHelp: 'Uma notificação com o nome da prática, nesse horário.',
      masterOff: 'As notificações estão desligadas em Ajustes. O lembrete fica guardado e começa a tocar quando você ligar.',
      blocked: 'O celular está bloqueando as notificações do Perceva. Libere nos ajustes do aparelho pro lembrete tocar.',
    },
    archiveBtn: 'Arquivar prática',
    breakWarning: 'Mudar o título, a descrição ou as sub-áreas desvincula esta prática do catálogo: ela passa a ser sua. Mudar só a frequência mantém o vínculo. No plano gratuito, ela passa a contar no limite de 10 práticas próprias.',
    titleRequired: 'Título obrigatório',
    titleRequiredBody: 'Dê um título à sua prática.',
    subRequired: 'Escolha ao menos uma sub-área',
    subRequiredBody: 'Escolha as sub-áreas que a prática treina e as estrelas de cada uma. Se ela não treina nenhuma, escolha "Só moedas" em Sem área.',
    saveFailed: 'Falha ao salvar',
    archiveConfirmTitle: 'Arquivar prática?',
    archiveConfirmBody: 'Práticas arquivadas deixam de aparecer na Home.',
    archiveFailed: 'Falha ao arquivar',
  },

  // Prática medida (lib/measure.ts): meta diária em quantidade.
  measure: {
    units: {
      min: 'min',
      h: 'h',
      pages: 'páginas',
      cups: 'copos',
      l: 'L',
      ml: 'ml',
      km: 'km',
      steps: 'passos',
      times: 'vezes',
      brl: 'reais',
    },
    card: {
      stepA11y: 'Registrar {{step}} em {{title}}',
      holdHintA11y: 'Segure pra registrar outro valor.',
    },
    sheet: {
      eyebrow: 'Registrar',
      amountA11y: 'Quantidade em {{unit}}',
      logsLabel: 'Registros do dia',
      undoA11y: 'Apagar este registro',
      undoNote: 'Apagar um registro que deixa a soma abaixo da meta desfaz a conclusão e devolve o que ela pagou.',
      submit: 'Registrar',
    },
    form: {
      label: 'Como marcar',
      typeCheck: 'Marcar feito',
      typeMeasure: 'Medir quantidade',
      target: 'Meta por dia',
      unit: 'Unidade',
      unitOther: 'Outra',
      unitOtherPlaceholder: 'ex.: séries',
      step: 'Quanto o + soma (opcional)',
      stepHint: 'Um toque no + do cartão soma esse valor. Pra outro valor, segure o +.',
      info: 'Marcar feito: um toque conclui a prática no dia.\n\nMedir quantidade: a prática tem uma meta por dia (2 L de água, 20 páginas, 10 minutos). Você registra aos poucos, e quando a soma do dia alcança a meta a prática conclui sozinha.\n\nRegistro parcial não dá XP nem moedas. Ao alcançar a meta, a prática paga o mesmo que pagaria marcada à mão, uma vez por dia. Passar da meta fica registrado, mas não paga mais.',
      invalidTitle: 'Falta a meta',
      invalidBody: 'Preencha a meta por dia com um número maior que zero e escolha a unidade.',
    },
    errors: {
      log: 'Não deu pra registrar',
      undo: 'Não deu pra apagar o registro',
    },
  },

  recurrencePicker: {
    increaseA11y: 'Aumentar',
    decreaseA11y: 'Diminuir',
    monthlyHelper: 'Com um dia marcado, a prática aparece em Hoje nesse dia. Sem dia, ela fica em Todas as práticas pra você fazer {{count}}× no mês, quando der.',
    dailyMultiHelper: 'Aparece em Hoje todo dia. Marcou uma vez, ela sai da lista; as outras vezes você soma no +1 de Feitas hoje.',
    dailyHelper: 'Aparece em Hoje todo dia.',
    types: {
      daily: 'Diária',
      weekly: 'Semanal',
      monthly: 'Mensal',
    },
    weekdays: 'D,S,T,Q,Q,S,S',
    timesPerDay: 'Vezes por dia',
    timesPerWeek: 'Vezes por semana',
    timesPerMonth: 'Vezes por mês',
    specificDays: 'Dias específicos (opcional)',
    specificDay: 'Dia específico (opcional)',
    weeklyHelper: 'Com dias marcados, a prática aparece em Hoje nesses dias. Sem dia marcado, ela fica em Todas as práticas pra você fazer {{count}}× na semana, quando der.',
    pickDay: 'Escolher um dia',
    dayPrefix: 'Dia',
    monthlyOverflowHelper: 'Em meses sem o dia {{day}}, ela aparece no último dia do mês.',
  },
  // Descrição legível de uma recorrência (cards, rótulos, catálogo). Duas
  // formas: `short` cabe num chip ("Seg · Qua · Sex", "3×/sem"); a longa vai
  // na linha de meta do card ("3× por semana · Seg, Qua, Sex").
  recurrence: {
    weekdaysShort: 'Dom,Seg,Ter,Qua,Qui,Sex,Sáb',
    weekdaysMonFri: 'Seg a Sex',
    weekend: 'Fim de semana',
    daysShort: '{{count}} dias',
    everyDay: 'Todo dia',
    timesPerDay: '{{count}}× por dia',
    perWeekShort: '{{count}}×/sem',
    perWeek: '{{count}}× por semana',
    perMonthShort: '{{count}}×/mês',
    perMonth: '{{count}}× por mês',
    onceAMonth: 'Uma vez por mês',
    monthDayShort: 'Dia {{day}}',
    monthDay: 'dia {{day}}',
  },

  // Seletor de ícone compartilhado (prática, recompensa, habilidade):
  // busca + categorias. Os rótulos de cada ícone vivem no catálogo
  // (lib/icons/catalog.ts, pt/en lado a lado), não aqui.
  iconPicker: {
    searchPlaceholder: 'Buscar ícone… cigarro, celular, equilíbrio',
    all: 'Todos',
    auto: 'Automático',
    noResults: 'Nenhum ícone pra "{{query}}".',
    categories: {
      health: 'Saúde',
      food: 'Comida',
      sport: 'Esporte',
      mind: 'Mente',
      work: 'Trabalho e dinheiro',
      tech: 'Tech',
      home: 'Casa',
      people: 'Pessoas',
      fun: 'Lazer',
      outdoors: 'Natureza e viagem',
      quit: 'Largar',
      time: 'Tempo e rotina',
      symbols: 'Símbolos',
    },
  },

  usernameModal: {
    title: 'Nome de usuário',
    label: 'Como podemos te chamar?',
    placeholder: 'Aventureiro(a)',
    hint: 'Esse é o nome mostrado no cabeçalho do seu personagem e nas saudações. {{count}} caracteres restantes.',
    saveError: 'Não foi possível salvar',
  },

  // Retro-log da Vault, aberto no painel do dia do calendário.
  redeemPicker: {
    title: 'Resgatar neste dia',
    subtitle: '{{day}} · paga com o saldo de hoje',
    emptyTitle: 'Nenhuma recompensa ativa',
    emptyBody: 'Crie ou adote uma em Gerenciar recompensas.',
  },

  trackPicker: {
    title: 'Escolha uma pra mirar',
    subtitle:
      'Toque numa recompensa pra mantê-la por perto. Mostramos o progresso no topo da loja.',
    emptyTitle: 'Nenhuma recompensa ainda',
    emptyBody: 'Adicione uma recompensa à loja primeiro, depois volte pra mirar nela.',
  },

  auth: {
    brand: {
      title: 'Perceva',
      tagline: 'Perceba o caminho que você está trilhando',
    },
    fields: {
      email: 'Email',
      emailPlaceholder: 'voce@exemplo.com',
      password: 'Senha',
      passwordPlaceholder: 'Mínimo 6 caracteres',
      newPassword: 'Nova senha',
      confirmPassword: 'Confirmar senha',
      confirmPasswordPlaceholder: 'Digite de novo',
    },
    login: {
      title: 'Bem-vindo de volta',
      subtitle: 'Entre pra continuar sua jornada',
      submit: 'Entrar',
      failed: 'Falha no login',
      forgot: 'Esqueceu a senha?',
      noAccount: 'Ainda não tem conta? ',
      signUpLink: 'Criar conta',
    },
    google: {
      continue: 'Continuar com Google',
      failed: 'Falha ao entrar com Google',
      failedBody: 'Não foi possível entrar com o Google. Tente de novo.',
      playServices: 'Google Play Services indisponível ou desatualizado neste aparelho.',
      developerError:
        'A assinatura deste build não está registrada pro login Google (SHA-1 errado no client Android do Google Cloud). O app está ok — é ajuste de console.',
    },
    divider: 'ou',
    signup: {
      title: 'Crie sua conta',
      submit: 'Criar conta',
      failed: 'Falha no cadastro',
      almostThere: 'Quase lá',
      checkEmail: 'Confira seu email pra confirmar a conta e depois volte pra entrar.',
      confirmTitle: 'Confirme seu email',
      confirmBody: 'Se {{email}} for novo por aqui, um código está a caminho. Digite ele pra ativar sua conta.',
      unconfirmedTitle: 'Falta ativar sua conta',
      unconfirmedBody: 'Sua conta existe, mas nunca foi confirmada. Mandamos um código novo pra {{email}} — digite ele aqui pra entrar.',
      confirmSubmit: 'Confirmar conta',
      confirmLater: 'Deixar pra depois',
      maybeExists: 'Confira seu email',
      maybeExistsBody: 'Se ainda não existir conta com esse email, você vai receber um código. Se já existir, é só entrar — ou recuperar a senha se tiver esquecido.',
      hasAccount: 'Já tem uma conta? ',
      signInLink: 'Entrar',
    },
    forgot: {
      title: 'Recuperar senha',
      subtitle: 'A gente envia um código pro seu email.',
      emailNeeded: 'Email necessário',
      emailNeededBody: 'Digite o email com que você se cadastrou.',
      submit: 'Enviar código',
      couldNotSend: 'Não foi possível enviar',
      rateLimited: 'O serviço de email está com limite de envio. Espere alguns minutos e tente de novo, ou avise o admin.',
      emailSent: 'Código enviado',
      emailSentBody: 'Enviamos um código pra {{email}}.',
      codeLabel: 'Código do email',
      codePlaceholder: 'Digite o código',
      codeNeeded: 'Código incompleto',
      codeNeededBody: 'Digite o código inteiro que chegou no seu email.',
      codeInvalid: 'Código inválido ou expirado. Peça um novo e tente de novo.',
      couldNotVerify: 'Não foi possível verificar',
      verify: 'Confirmar código',
      resend: 'Reenviar código',
      resendIn: 'Reenviar em {{seconds}}s',
      resent: 'Código reenviado',
      resentBody: 'Pedimos um código novo pra {{email}}. O anterior não vale mais.',
      wrongEmail: 'Errei o email',
      back: 'Voltar pro login',
      done: 'Pronto',
    },
    reset: {
      title: 'Escolha uma nova senha',
      subtitle: 'Você chegou aqui por um email de recuperação. Defina uma nova senha e está de volta.',
      newLabel: 'Nova senha',
      newPlaceholder: 'Mínimo 6 caracteres',
      confirmLabel: 'Confirmar',
      confirmPlaceholder: 'Digite de novo',
      submit: 'Atualizar senha',
      mismatch: 'Senhas diferentes',
      mismatchBody: 'As senhas não coincidem.',
      tooShort: 'Senha fraca',
      tooShortBody: 'Use no mínimo 6 caracteres.',
      couldNotUpdate: 'Não foi possível atualizar',
      cancel: 'Cancelar e sair',
      success: 'Senha atualizada',
      successBody: 'Bem-vindo de volta.',
    },
    errors: {
      missingInfo: 'Informação faltando',
      missingInfoBody: 'Email e senha são obrigatórios.',
      weakPassword: 'Senha fraca',
      weakPasswordBody: 'A senha deve ter no mínimo 6 caracteres.',
      passwordMismatch: 'Senhas diferentes',
      passwordMismatchBody: 'As senhas não coincidem.',
      invalidCredentials: 'Email ou senha inválidos',
      emailRequired: 'Email é obrigatório',
      passwordRequired: 'Senha é obrigatória',
      generic: 'Falha no login. Tente novamente.',
      emailNotConfirmed: 'Você ainda não confirmou seu email. Procure o email de confirmação na sua caixa de entrada.',
      emailTaken: 'Já existe uma conta com esse email. Tente entrar, ou recupere a senha.',
      samePassword: 'Essa é a mesma senha de antes. Escolha uma diferente.',
      invalidEmail: 'Esse email não parece válido. Confira e tente de novo.',
      rateLimited: 'Muitas tentativas em pouco tempo. Espere um minuto e tente de novo.',
    },
    signOut: 'Sair',
  },


  tabs: {
    tasks: 'Práticas',
    history: 'Histórico',
    hero: 'Perfil',
    rewards: 'Recompensas',
    learning: 'Aprender',
    settings: 'Ajustes',
    modules: 'Módulos',
  },

  // Menu v2 (lib/nav.ts): os atalhos que ficam fora da barra.
  nav: {
    pill: {
      a11y: {
        one: 'Recompensas. Saldo: {{count}} moeda',
        other: 'Recompensas. Saldo: {{count}} moedas',
      },
      couponA11y: 'Tem cupom de parceria pra pegar',
      lockedA11y: 'Recompensas, ainda trancada',
    },
  },

  /** A aba Módulos (menu v2, app/(tabs)/modules.tsx): o que está em cartaz,
   *  o que anda sempre com a pessoa e os módulos do Premium. Os nomes dos
   *  módulos vêm de profile.modules.{key}; aqui ficam as linhas dos cartões. */
  hub: {
    title: 'Módulos',
    /** Sem o perfil (sem rede): os cartões ficam sem número. */
    offline: 'Sem conexão. Puxe a tela pra atualizar.',
    /** O cartão dourado do topo (components/hub/spotlight.ts escolhe qual). */
    spotlight: {
      eyebrow: 'Em cartaz',
      partner: {
        title: 'Parceria {{partner}}',
        line: 'Seus cupons estão em Recompensas',
      },
      assessment: {
        title: 'Seu primeiro retrato',
        line: 'Faça a Autoavaliação e abra o Perfil',
      },
      week: {
        title: 'Resumo da semana',
        line: 'Pronto toda segunda',
      },
      tutorial: {
        title: 'Tutorial e vídeos',
        line: 'Reveja cada tela quando quiser',
      },
    },
    sections: {
      always: 'Sempre com você',
      modules: 'Seus módulos',
    },
    cards: {
      /** O nome do cartão é tabs.rewards. */
      rewards: {
        /** Tranca por uso: a etiqueta "1 de 3" e o que abre. */
        lockedTag: '{{done}} de {{total}}',
        lockedLine: 'Faça {{total}} práticas pra abrir',
        /** `count` escolhe o plural; `amount` é o número já formatado. */
        coins: { one: '{{amount}} moeda', other: '{{amount}} moedas' },
        /** `coins` = a frase de cima ("142 moedas"). */
        toRedeem: '{{coins}} · {{n}} pra resgatar',
        noneYet: '{{coins}} · crie a primeira',
        coupons: {
          one: '{{count}} cupom da {{partner}}',
          other: '{{count}} cupons da {{partner}}',
        },
        /** Sem o saldo (sem rede). */
        fallback: 'Sua loja de recompensas',
      },
      ai: {
        name: 'Sua IA',
        credits: '{{left}} de {{month}} créditos',
        connect: 'Conectar ao Claude · grátis',
      },
      together: {
        name: 'Juntos',
        tag: 'Em breve',
        line: 'Pra praticar com quem você escolher',
      },
    },
    /** Um cartão por chave de MODULE_REGISTRY. `off` = o que o módulo faz, em
     *  uma frase (desligado, conta grátis e enquanto o número carrega);
     *  `live` = o número com o módulo ligado; `empty` = ligado e ainda vazio. */
    modules: {
      state: { on: 'ligado', turnOn: 'ligar', premium: 'Premium' },
      missoes: {
        off: 'Desafios com prazo e prêmio',
        live: { one: '{{count}} missão ativa', other: '{{count}} missões ativas' },
        empty: 'Escolha a primeira missão',
      },
      metas: {
        off: 'Objetivos seus, com prazo',
        live: { one: '{{count}} meta em andamento', other: '{{count}} metas em andamento' },
        empty: 'Crie a primeira meta',
      },
      semana: {
        off: 'As 3 grandes da semana',
        live: '{{done}} de {{total}} grandes feitas',
        empty: 'Escolha as 3 da semana',
      },
      skills: {
        off: 'Recordes pessoais com medalhas',
        live: {
          one: '{{count}} habilidade com recorde',
          other: '{{count}} habilidades com recorde',
        },
        empty: 'Registre o primeiro recorde',
      },
      vida: {
        off: 'Sua vida dos sonhos em 3 coisas',
        live: 'Desenhada em {{date}}',
        empty: 'Comece a desenhar',
      },
      /** Módulo grátis: `screen` (Android) ou `sleep` quando conectado;
       *  `connected` conectado sem número pra mostrar; `empty` = nada conectado.
       *  `offIos`/`emptyIos`: iPhone sem o Tempo de Uso no binário (só saúde,
       *  ver screenTimeShownHere em lib/connect/screenTimeIOS). */
      conectividades: {
        off: 'Saúde e tempo de tela · grátis',
        offIos: 'Sono, exercício e passos · grátis',
        screen: 'Hoje: {{time}} de tela',
        sleep: 'Sono: {{time}}',
        connected: 'Conectado · toque pra ver',
        empty: 'Conecte saúde ou tempo de tela',
        emptyIos: 'Conecte o app Saúde',
      },
    },
    /** O aviso flutuante depois de ligar um módulo pelo cartão. */
    toast: {
      on: 'Módulo {{name}} ligado',
      undo: 'Desfazer',
      failed: 'Não deu pra ligar. Tente de novo.',
      undoFailed: 'Não deu pra desfazer. Desligue em Ajustes › Módulos.',
    },
    /** A folha que o cartão de módulo abre na conta grátis. */
    preview: {
      cta: 'Ver o Premium',
    },
    a11y: {
      turnOn: 'Toque pra ligar o módulo',
      preview: 'Toque pra ver o que o módulo faz',
    },
    /** O informativo da aba (o (i)): ModulesGuide, docs/informativo-de-tela.md.
     *  `items` segue MODULES_GUIDE_ITEMS: title + body na folha, `ai` só no
     *  pedido da IA. Nenhum dado pessoal aqui. */
    help: {
      title: 'Como usar os Módulos',
      a11y: 'Como usar os Módulos',
      screenName: 'Módulos',
      purpose:
        'É onde fica o que vai além das práticas: as minhas recompensas, a minha IA e os módulos que eu ligo quando quero mais do app.',
      examples: 'do meu saldo e dos módulos que eu tenho ligados',
      cardLabel: 'No cartão',
      tryIt: 'Experimente neste cartão',
      screenLabel: 'Na tela',
      demoOn: 'Ligou na hora. Na tela, um aviso embaixo traz o Desfazer.',
      demoOpen: 'Já está ligado: aqui o toque abriria a tela do módulo.',
      demoPremium: 'Aqui abriria o que o módulo faz, com o botão Ver o Premium.',
      items: {
        modules: {
          title: 'Seus módulos',
          body: 'Cada cartão é um módulo. O toque liga o desligado na hora e abre a tela do ligado.',
          ai: 'São seis: Missões, Metas, Minha Semana, Habilidades, A vida que eu quero e Conectividades. Os cinco primeiros são do Premium; Conectividades é grátis pra todo mundo. A etiqueta do canto diz o estado: "ligado" em verde, "ligar" em dourado ou "Premium" na conta grátis, onde o toque mostra o que o módulo faz. Ligado, a linha mostra um número vivo: missões ativas, metas em andamento, as grandes da semana feitas, habilidades com recorde, o dia em que a vida foi desenhada ou o tempo de tela de hoje (ou o sono da última noite). Logo depois de ligar, um aviso aparece embaixo por alguns segundos com Desfazer. Puxar a tela pra baixo atualiza os números.',
        },
        spotlight: {
          title: 'Em cartaz',
          body: 'O cartão dourado do topo mostra o que vale abrir agora.',
          ai: 'Com uma parceria ativa e cupom por pegar, ele leva pra Recompensas, na página Parcerias. Com a aba Perfil ainda trancada, leva pra Autoavaliação, que é o que abre ela. Depois disso abre o Resumo da semana, que fica pronto toda segunda. Na primeira semana da conta, abre Tutorial e vídeos.',
        },
        rewards: {
          title: 'Recompensas',
          body: 'Mostra o seu saldo de moedas e quantas recompensas ele já paga. O toque abre a loja.',
          ai: 'Em conta nova o cartão vem com cadeado e a contagem das práticas feitas. Aí o toque leva pra tela que explica o que abre a loja e tem o botão Abrir agora. Com cupom de parceria por pegar, a linha mostra os cupons e o toque abre a página Parcerias. O saldo dourado no topo de Práticas abre o mesmo lugar.',
        },
        ai: {
          title: 'Sua IA',
          body: 'Os créditos de IA do mês, ou o convite pra conectar o Claude, que é grátis.',
          ai: 'Os créditos são do Premium: renovam no dia 1º, não acumulam e pagam o Conte seu dia. O conector do Claude é grátis pra todo mundo e lê os dados do app. O toque abre a tela Sua IA.',
        },
        letter: {
          title: 'Carta pra 2027',
          body: 'A campanha de fim de ano: três desejos pra 2027 e o primeiro passo de cada um.',
          ai: 'O cartão aparece de 20 de dezembro a 31 de janeiro, e nesse período o Em cartaz do topo também leva pra carta enquanto a pessoa não guardou a dela. Quem já guardou a carta continua vendo o cartão depois disso, pra reler, chamar a testemunha ou apagar. O toque abre a tela da carta.',
        },
        together: {
          title: 'Juntos',
          body: 'Pra praticar com quem você escolher. Ainda não abre.',
          ai: 'É só um aviso do que vem: o cartão tracejado com "Em breve" não tem tela e o toque não faz nada.',
        },
        turnOff: {
          title: 'Desligar',
          body: 'Fica em Ajustes › Módulos. A engrenagem do topo leva lá.',
          ai: 'Desligar só esconde o módulo e não apaga nada: ligou de novo, voltou tudo. Aqui na aba o único jeito de voltar atrás é o Desfazer do aviso, logo depois de ligar.',
        },
        premium: {
          title: 'Premium',
          body: 'Os módulos fazem parte do Premium, menos Conectividades, que é grátis. Na conta grátis, o toque num módulo Premium mostra o que ele faz.',
          ai: 'A folha traz o nome do módulo, a descrição e o botão Ver o Premium, que abre a tela da assinatura. Conectividades liga e abre normalmente na conta grátis. Recompensas e o conector do Claude também não dependem do Premium.',
        },
      },
    },
  },

  // Sua IA (app/sua-ia.tsx): a casa da IA no app. Os nomes das linhas vêm
  // das telas de cada função (dayVoice.title, weekSummary.eyebrow,
  // conector.connectTitle); o diálogo de desligar reusa profile.dayVoiceAiOff*.
  suaIa: {
    title: 'Sua IA',
    credits: {
      value: '{{left}} de {{month}} créditos',
      renews: 'Renovam em {{date}}',
      renewsFirst: 'Renovam no dia 1º',
      paid: {
        one: '+ {{count}} crédito comprado',
        other: '+ {{count}} créditos comprados',
      },
    },
    // O fim da legenda das linhas de uso: "Registro por voz · 1 crédito".
    cost: {
      free: 'sem custo',
      credits: {
        one: '{{count}} crédito',
        other: '{{count}} créditos',
      },
    },
    sections: {
      use: 'Usar agora',
      links: 'Conexões',
    },
    rows: {
      dayVoice: {
        sub: 'Registro por voz',
        subFree: 'Faz parte do Premium',
      },
      week: {
        sub: 'Pronto toda segunda',
      },
      connector: {
        sub: 'Converse com seus dados · grátis',
      },
      toggle: {
        title: 'IA no app',
        subOn: 'Desligar retira o seu aceite',
        subOff: 'Nada do seu dia vai pra IA',
      },
    },
    free: {
      body: 'A IA do app faz parte do Premium',
      cta: 'Ver o Premium',
    },
    unavailable: 'Indisponível agora',
    /** O informativo da tela (o (i)), no molde de docs/informativo-de-tela.md:
     *  `items` segue SUA_IA_GUIDE_ITEMS (app/app/sua-ia.tsx). Nenhum dado
     *  pessoal aqui. */
    help: {
      title: 'Como usar a Sua IA',
      a11y: 'Como usar a Sua IA',
      screenName: 'Sua IA',
      purpose:
        'É onde eu vejo e controlo a IA do Perceva: os créditos, o que ela faz e a ligação com o Claude.',
      examples: 'dos meus créditos e do que eu já usei',
      items: {
        credits: {
          title: 'Créditos',
          body: 'O saldo de IA do mês. Renova no dia 1º e não acumula.',
          ai: 'Os créditos vêm com o Premium. O cartão mostra quantos sobram dos do mês e, numa linha à parte, os comprados, se houver. Cada função diz quanto gasta na própria linha. Na conta grátis o cartão vira o convite pro Premium.',
        },
        dayVoice: {
          title: 'Conte seu dia',
          body: 'Você fala ou escreve como foi o dia e a IA propõe o registro. Nada grava antes de você confirmar.',
          ai: 'Gasta crédito a cada envio, e o custo aparece na linha. A proposta traz humor, tags, nota e as práticas feitas ou puladas. Eu confiro e só então registro. Sem o aceite, o toque abre a tela do aceite primeiro.',
        },
        week: {
          title: 'Resumo da semana',
          body: 'Os números da semana, prontos toda segunda.',
          ai: 'Os números são pra todas as contas e não gastam crédito. As observações escritas pela IA dentro do resumo são do Premium.',
        },
        connector: {
          title: 'Conectar ao Claude',
          body: 'Liga o Perceva ao Claude, de graça. Ele passa a responder com os seus dados.',
          ai: 'É outra coisa que a IA do app: o conector deixa o Claude, no aplicativo dele, ler o que eu registrei no Perceva. É grátis pra todas as contas e não usa os créditos.',
        },
        toggle: {
          title: 'IA no app',
          body: 'Liga e desliga a IA do app. Ligar abre o aceite. Desligar retira o aceite e a IA para.',
          ai: 'É um interruptor só, e vale pro Conte seu dia e pras observações do Resumo da semana. O mesmo controle existe em Ajustes › Sua IA. O conector do Claude não depende dele.',
        },
      },
    },
  },

  premium: {
    badge: 'Premium',
    // Entry-point row in Settings.
    settingsRow: 'Perceva Premium',
    settingsRowSub: 'Instrumentos completos, sem limites',
    screenTitle: 'Perceva Premium',
    hero: {
      title: 'Perceva Premium',
      subtitle: 'Profundidade pra quem você está se tornando.',
    },
    benefit: {
      instrumentsTitle: 'Instrumentos completos',
      instrumentsDesc:
        'Big Five, Valores de Schwartz, ECR-R e Forças: o retrato profundo da sua identidade.',
      unlimitedTitle: 'Sem limites',
      unlimitedDesc:
        'Práticas, recompensas, habilidades e missões ilimitadas.',
      learnTitle: 'Acervo completo do Recanto',
      learnDesc: 'No gratuito, as ideias dos últimos 30 dias; no Premium, a biblioteca inteira.',
      supportTitle: 'Apoie o Perceva',
      supportDesc: 'Você financia diretamente a evolução do app.',
    },
    compare: {
      title: 'Free e Premium',
      freeHeader: 'Free',
      premiumHeader: 'Premium',
      unlimited: 'Ilimitado',
      tasksLabel: 'Práticas',
      tasksFree: '10 criadas por você',
      rewardsLabel: 'Recompensas',
      rewardsFree: '5 ativas',
      skillsLabel: 'Habilidades',
      skillsFree: '3',
      questsLabel: 'Missões e Metas',
      questsFree: '3 ativas',
      instrumentsLabel: 'Instrumentos',
      instrumentsFree: 'Avaliação, DISC e Tipos',
      instrumentsPremium: 'Todos',
      articlesLabel: 'Recanto',
      articlesFree: 'Últimos 30 dias',
      articlesPremium: 'Acervo completo',
    },
    plan: {
      selectLabel: 'Escolha seu plano',
      // Fallbacks pra quando o offering não carregou; com preço da loja em
      // mãos, o selo e a equivalência são CALCULADOS (ver PlanPicker).
      // 12 − 99,90/14,90 ≈ 5,3 → "5 meses grátis"; 99,90/12 = 8,325 → 8,33.
      annualBadge: '5 meses grátis',
      annualBadgeLive: '{{months}} meses grátis',
      /** Com o teste grátis no cartão anual: a economia, não "meses grátis". */
      annualBadgeSave: 'Economize {{pct}}%',
      annualName: 'Anual',
      annualPrice: 'R$ 99,90/ano',
      annualEquiv: 'equivale a R$ 8,33/mês',
      annualEquivLive: 'equivale a {{price}}/mês',
      monthlyName: 'Mensal',
      monthlyPrice: 'R$ 14,90/mês',
      // Live store prices (source of truth once purchases are on).
      annualPriceLive: '{{price}}/ano',
      monthlyPriceLive: '{{price}}/mês',
    },
    purchase: {
      failTitle: 'Não foi possível concluir',
      noOffering: 'Os planos não carregaram. Verifica a conexão e tenta de novo.',
      pendingTitle: 'Compra pendente',
      pendingBody:
        'A loja ainda está confirmando o pagamento. Seu Premium ativa assim que aprovar.',
      restoreOkTitle: 'Compras restauradas',
      restoreOkBody: 'Seu Perceva Premium está ativo de novo.',
      restoreNoneTitle: 'Nada pra restaurar',
      restoreNoneBody: 'Não encontramos uma assinatura ativa nesta conta da loja.',
    },
    cta: {
      subscribe: 'Assinar Perceva Premium',
      soon: 'Em breve',
    },
    /** Embaixo do botão quando não há teste grátis (App Review 3.1.2). */
    autoRenew: 'Renova automaticamente. Cancele quando quiser na loja, até 24 horas antes da renovação.',
    /** Teste grátis da loja (2026-12-08): só aparece quando a loja tem a
     *  oferta e a pessoa pode usar. {{days}} vem da loja; {{price}} é o
     *  preço da loja do plano escolhido. */
    trial: {
      card: 'Teste grátis de {{days}} dias',
      cta: 'Começar {{days}} dias grátis',
      terms: {
        monthly:
          'Grátis por {{days}} dias, depois {{price}}/mês. Cancele até 24 horas antes do fim, na loja, e não paga nada.',
        annual:
          'Grátis por {{days}} dias, depois {{price}}/ano. Cancele até 24 horas antes do fim, na loja, e não paga nada.',
      },
    },
    footer: {
      cancel: 'Cancele quando quiser.',
      terms: 'Termos',
      privacy: 'Privacidade',
      separator: '·',
      restore: 'Restaurar compras',
    },
    /** O campo "Tenho um código" (2026-11-18). No iPhone abre a tela de
     *  resgate da Apple; no Android o app aplica a oferta do Play. */
    code: {
      link: 'Tenho um código de desconto',
      /** iPhone, vindo de uma parceria: o código pra digitar na tela da Apple. */
      linkWithCode: 'Usar o código {{code}}',
      placeholder: 'Digite o código',
      apply: 'Aplicar',
      invalid: 'Código não reconhecido. Confere a grafia e tenta de novo.',
      unavailableTitle: 'Código indisponível',
      unavailable:
        'Esse código vale só pra quem nunca assinou o Perceva Premium nesta conta da loja.',
      alreadySubscribed:
        'Esse código é pra quem nunca assinou o Perceva Premium, e esta conta já assinou.',
      applied: 'Código {{code}} aplicado. O desconto já aparece no plano.',
      remove: 'Remover',
      /** No card do plano, no lugar do preço cheio. */
      offerPrice: '{{price}} no 1º ano',
      offerThen: 'com {{code}} · depois {{price}}',
    },
    active: {
      title: 'Você é Premium',
      desc: 'Obrigado por apoiar o Perceva.',
      benefitsTitle: 'Ativo pra você',
    },
    // Locked-instrument teaser sheet (§3).
    teaser: {
      lockedChip: 'Premium',
      cta: 'Disponível no Perceva Premium',
      bigFiveTitle: 'Big Five',
      bigFiveLine:
        'Cinco traços que descrevem, de forma estável, quem você é.',
      schwartzTitle: 'Valores',
      schwartzLine: 'O mapa dos valores que, no fundo, guiam suas escolhas.',
      ecrRTitle: 'Apego',
      ecrRLine: 'Seu padrão de apego — como você se liga e confia nos vínculos.',
      discTitle: 'DISC',
      discLine: 'Seu estilo de agir e se comunicar no dia a dia.',
      strengthsTitle: 'Forças',
      strengthsLine: 'Suas forças-assinatura: onde sua natureza já joga a favor.',
      typesTitle: 'Tipos',
      typesLine: 'Seu tipo e suas preferências — as lentes por onde você percebe o mundo.',
    },
    // Modal de limite (P1.1) — reconhecimento por entidade antes do pitch.
    limit: {
      taskLine1: 'Suas 10 práticas próprias estão em uso. As do catálogo continuam ilimitadas.',
      rewardLine1: 'Suas 5 recompensas ativas estão em uso.',
      skillLine1: 'Suas 3 habilidades estão em desenvolvimento.',
      questLine1: 'Suas 3 missões e metas ativas estão em andamento.',
      // Segunda linha por entidade — o verbo certo pra cada tipo (arquivar
      // só existe pra práticas e recompensas).
      taskLine2: 'Continue no Premium, ou arquive uma prática pra abrir espaço.',
      rewardLine2: 'Continue no Premium, ou arquive uma recompensa pra abrir espaço.',
      skillLine2: 'Continue no Premium, ou apague uma habilidade pra abrir espaço.',
      questLine2: 'Continue no Premium, ou conclua ou abandone uma pra abrir espaço.',
      seePremium: 'Conhecer o Premium',
      archive: 'Arquivar itens',
    },
    // Tranca do acervo do Recanto (janela móvel de 30 dias).
    learnLock: {
      title: 'Esse estudo está no acervo',
      line: 'No plano gratuito, o Recanto abre as ideias dos últimos 30 dias. O acervo completo — todas as ideias, com fonte — é do Premium.',
      cta: 'Conhecer o Premium',
      back: 'Voltar',
    },
  },

  // Post-login product tour (M0 → Wrap-up). Pre-login slides live above
  // under `onboarding`. Keep the namespaces separate — same shape, two
  // different gating concerns.
  // Trancas progressivas e portas animadas (doc "Onboarding simples",
  // Fase 2). Tranca neutra, nunca o selo dourado do Premium.
  unlock: {
    openNow: 'Abrir agora',
    doAssessment: 'Fazer a Avaliação agora',
    hint: 'Ou siga praticando: abre sozinho.',
    line: {
      rewards: 'Abre quando você marcar {{count}} práticas feitas. Cada uma paga moedas — aqui é onde você gasta.',
      learning: 'Ideias curtas, com fonte, pra ler em dois minutos. Abre quando você quiser.',
      me: 'Abre com a Avaliação: é dela que nasce o seu primeiro retrato.',
      me_practiced: 'Abre depois de {{count}} dias com alguma prática feita.',
      me_desired: 'Abre quando Percebida e Praticada estiverem abertos.',
    },
    progress: {
      completions: '{{done}} de {{count}} práticas feitas',
      days: '{{done}} de {{count}} dias',
    },
    door: {
      enter: 'Entendi, abrir',
      wait: 'Veja uma vez; o botão aparece em seguida.',
      practices: {
        title: 'Práticas',
        line: 'O que você faz no dia, com estrelas por área. Cada prática feita conta no seu retrato e paga moedas.',
      },
      rewards: {
        title: 'Recompensas',
        line: 'Cada prática feita paga moedas. Crie recompensas, dê um preço e resgate quando for usar.',
      },
      learning: {
        title: 'Aprender',
        line: 'Ideias curtas, com fonte, em texto, vídeo e áudio. Uma por tela; vire o card pra absorver.',
      },
      me: {
        title: 'Perfil',
        line: 'Quem você está se tornando, em três retratos. O primeiro nasce da Avaliação.',
      },
    },
    visual: {
      wallet: 'moedas',
      practice: 'Caminhada de 20 min',
      reward: 'Um filme',
      redeem: 'Resgatar',
      learn: {
        text: 'TEXTO',
        video: 'VÍDEO',
        audio: 'ÁUDIO',
        kicker: 'Saúde · Sono',
        title: 'Contra a insônia, menos tempo na cama',
      },
      me: {
        areas: '6 áreas',
        subs: '12 sub-áreas',
        kicker: 'AVALIAÇÃO · 1 DE 48',
        question: 'Acordo descansado na maioria dos dias.',
        opt1: 'Nunca',
        opt2: 'Raramente',
        opt3: 'Às vezes',
        opt4: 'Quase sempre',
        opt5: 'Sempre',
        badgeName: 'Seu nome aqui',
        badgeHint: 'Toque no emblema pra abrir o perfil completo',
        ctaHint: 'O questionário fica aqui, no retrato Percebida',
      },
      absorbed: 'Absorvida',
      flip: 'Vire o card',
      myIdeas: 'Minhas ideias',
    },
  },

  /** First-open tips (components/guide/ScreenTip) — one line per screen. */
  tips: {
    dismiss: 'Fechar dica',
    tasks: 'Crie uma prática sua ou adote uma sugerida. Toque numa linha pra editar; arraste pela alça da direita pra ordenar.',
    rewardsManage: 'Crie recompensas e dê um preço em moedas. Toque numa linha pra editar; arraste pela alça pra ordenar.',
    history: 'Toque num dia pra ver o que foi feito e registrar o que esqueceu. Os filtros cruzam humor e práticas.',
    allPractices: 'Todas as suas práticas, inclusive as que não são de hoje. Marque qualquer uma feita por aqui.',
    dayVoice: 'Fale o nome das práticas, diga o que não fez e dê um humor de 1 a 5. A IA monta o registro, e nada é salvo antes de você tocar em Registrar.',
  },

  tour: {
    intro: {
      skip: 'Pular introdução',
      /** The overview video that opens the intro (IntroVideoStage). */
      videoSkip: 'Pular',
      next: 'Continuar',
      pageOf: 'Página {{n}} de {{total}}',
      hero: {
        title: 'Perceba quem você está se tornando.',
        body: 'Conheça quem você é, pratique o que importa e aprenda o próximo passo.',
        pillarSelf: 'Autoconhecimento',
        pillarPractice: 'Prática',
        pillarLearning: 'Aprendizado',
        artA11y: 'Os três pilares do Perceva: Autoconhecimento, Prática e Aprendizado.',
      },
      self: {
        subtitle: 'Avalie as 6 áreas e descubra mais sobre você com questionários.',
        card1Title: 'Autoavaliação · 1 min',
        card2Title: 'Questionários',
        card2Body: 'Vá mais fundo: bem-estar, Big Five, Valores e Apego.',
        artA11y: 'Hexágono das 6 áreas: a forma preenchida é como você se vê; o contorno tracejado é o que o questionário mostra. As duas não coincidem.',
      },
      practice: {
        subtitle: 'Registre o que você praticou e como foi o seu dia.',
        card1Title: 'Práticas',
        card1Body: 'Marque cada uma em um toque e ganhe Dedicação e moedas.',
        card2Title: 'Check-in de humor',
        card2Body: 'Dê uma nota de 1 a 5. O calendário cruza humor e práticas.',
        example1: 'Dormir antes da meia-noite',
        example2: 'Caminhar 20 minutos',
        example3: 'Ler 10 páginas',
        skipped: 'Pulada hoje',
        mood: 'Humor de hoje',
        artA11y: 'Exemplo de um dia: duas práticas feitas, uma pulada hoje e o humor registrado.',
      },
      learning: {
        subtitle: 'Aprenda com ideias curtas e com fonte, em texto, vídeo e áudio.',
        card1Title: 'Vire o card para absorver',
        card1Body: 'Leia até o fim e vire: a ideia vai para Minhas ideias.',
        card2Title: 'Minhas ideias',
        card2Body: 'Revise o que absorveu e favorite as melhores.',
        cardTitle: 'Reler dá a sensação de saber',
        cardHint: 'Vire o card',
        cardBack: 'Feche o texto e tente lembrar. Reler só parece funcionar.',
        cardSource: 'Roediger & Karpicke, 2006',
        absorbed: 'Absorvida',
        artA11y: 'Um card de ideia virando: na frente, o gancho; no verso, a resposta que você pode usar, com a fonte.',
      },
      dedication: {
        eyebrow: 'Dedicação',
        title: 'Cada prática feita gera Dedicação: a medida do que você treina.',
        exampleLabel: 'Exemplo',
        exampleTitle: 'Meditar 10 minutos',
        exampleGain: '+{{xp}} em {{area}}',
        card1Title: 'Soma nas suas áreas',
        card1Body: 'A Dedicação vai para as áreas que a prática treina.',
        card2Title: 'Desenha seu retrato no Perfil',
        card2Body: 'Mostra onde você mais se dedica e faz o seu nível subir.',
      },
      coins: {
        eyebrow: 'Moedas',
        title: 'Pratique, ganhe moedas e troque por recompensas que você define.',
        reward1: 'Um filme',
        reward2: 'Jantar fora',
        reward3: 'Tarde livre',
        card1Title: 'Ganhe praticando',
        card1Body: 'Cada prática feita paga moedas.',
        card2Title: 'Troque por recompensas',
        card2Body: 'Crie recompensas, defina o preço e resgate quando for usar.',
      },
      choice: {
        title: 'Como você quer começar?',
        safe: 'Refaça a introdução e o tour quando quiser em {{path}}.',
        primary: 'Escolher minhas práticas',
        assessment: 'Fazer autoavaliação · 1 min',
      },
    },
    pack: {
      areas: {
        title: 'Seis áreas da vida',
        body: 'Cada área tem duas sub-áreas. Cada prática treina uma ou mais delas.',
        countAreas: 'áreas',
        countSubs: 'sub-áreas',
        cta: 'Escolher minhas práticas',
        a11y: 'As seis áreas do Perceva e as doze sub-áreas, aparecendo uma a uma.',
      },
      title: 'Escolha de 3 a 5 práticas pra começar',
      body: 'Sugerimos 5, uma por área, em ordem de prioridade. Marque e desmarque à vontade; tudo pode mudar depois.',
      top: 'Top {{count}}',
      all: 'Todas',
      add: {
        one: 'Adicionar 1 prática',
        other: 'Adicionar {{count}} práticas',
      },
      continue: 'Continuar',
      adding: 'Adicionando {{current}} de {{total}}…',
      total: 'Cada uma feita uma vez: +{{xp}} de Dedicação no total',
      skip: 'Pular',
      retry: 'Tentar de novo',
      adopted: 'já na sua lista',
      cadence: {
        daily: 'diária',
        weekly: 'semanal',
        monthly: 'mensal',
      },
    },
    m1: {
      complete: {
        title: 'Marque como feita',
        body: 'Toque no check quando fizer a prática. Você ganha Dedicação e moedas.',
      },
    },
    settings: {
      step1: {
        title: 'Em dúvida? A ajuda fica em Ajustes',
        body: 'Lá você revê a explicação de cada tela e conecta uma IA para te ajudar na jornada.',
      },
      // Menu v2: Ajustes abre pela engrenagem do topo, não mais pela barra.
      step1v2: {
        title: 'Em dúvida? A ajuda fica na engrenagem',
        body: 'Ela abre os Ajustes. Lá você revê a explicação de cada tela e conecta uma IA para te ajudar na jornada.',
      },
      step2: {
        title: 'Refaça o tutorial quando quiser',
        body: 'Reveja a introdução, o vídeo de cada tela ou o primeiro passo quando quiser. Nada do que você fez é apagado.',
      },
      step3: {
        title: 'Conecte sua IA, de graça',
        body: 'Ligue o Perceva ao Claude e pergunte sobre seus dias, seu humor e suas práticas.',
      },
      done: 'Entendi',
    },
    common: {
      exitTour: 'Sair do tour',
      next: 'Próximo',
      skipModule: 'Pular esta parte',
      skipModuleHint: 'Pula o resto desta parte do tour. Você pode refazê-la em Ajustes › Tutorial e vídeos.',
      skipStep: 'Pular este passo',
      tryIt: 'Faça isso para continuar',
      takeMe: 'Ir para lá',
      progress: 'Passo {{current}} de {{total}}',
    },
    replay: {
      title: 'Tutorial e vídeos',
      subtitle: 'Refaça o tutorial do início, só uma parte, ou reveja o vídeo de uma tela.',
      allTitle: 'Refazer tutorial completo',
      allDesc: 'Introdução, pacote inicial, ajuda e a primeira prática, desde a primeira tela.',
      allCta: 'Começar do zero',
      sectionOpening: 'Abertura',
      sectionGuided: 'Passos guiados',
      sectionVideos: 'Vídeos das telas',
      replayBtn: 'Refazer',
      watchBtn: 'Assistir',
      videoRowA11y: '{{name}}. {{status}}. Toque para assistir.',
      videoSeen: 'Visto',
      /** One line per door video (what its tutorial walks through). */
      videos: {
        overview: 'Uma volta rápida por todas as telas.',
        practices: 'Marcar o que fez, as Feitas hoje e o + dourado.',
        rewards: 'Moedas, resgatar, desfazer e mirar uma meta.',
        learning: 'Ideias, o Explorar, Minhas ideias e o treino.',
        me: 'Os três retratos: Praticada, Percebida e Desejada.',
      },
      rowA11y: '{{name}}. {{status}}. Toque para refazer.',
      footnote: 'Refazer não apaga nada.',
      status: {
        pending: 'Ainda não visto',
        in_progress: 'Em andamento',
        completed: 'Concluído',
        skipped: 'Pulado',
      },
      modules: {
        intro: {
          name: 'Introdução',
          desc: 'As telas de abertura: como o Perceva funciona.',
        },
        pack: {
          name: 'Pacote inicial',
          desc: 'As 12 práticas sugeridas para começar.',
        },
        settings: {
          name: 'Ajustes e ajuda',
          desc: 'Onde refazer o tutorial e conectar sua IA.',
        },
        M1: {
          name: 'Primeira prática',
          desc: 'O passo único: marcar uma prática como feita.',
        },
      },
    },
    errors: {
      screenAction: 'Ir para o app',
      screenTitle: 'Algo deu errado nesta tela.',
      adopt: 'Não foi possível adicionar as práticas. Tente de novo.',
    },
  },

  learning: {
    /** The tab's guide (its (i)) — RecantoGuide, docs/informativo-de-tela.md.
     *  `items` follow RECANTO_GUIDE_ITEMS: title + body on the sheet, `ai`
     *  only in the AI prompt. No personal data here. */
    help: {
      title: 'Como usar o Recanto',
      a11y: 'Como usar o Recanto',
      screenName: 'Recanto',
      purpose: 'É onde eu leio os materiais do Perceva, divididos em ideias curtas, e guardo as que absorvo.',
      examples: 'dos materiais e das ideias que eu já vi',
      cardLabel: 'No fim de cada ideia',
      tryIt: 'Experimente nesta carta',
      screenLabel: 'Na tela',
      sampleTitle: 'Vire pra absorver',
      sampleClaim: 'No fim de cada ideia, virar a carta guarda ela em Minhas ideias.',
      sampleMaterial: 'O poder do sono',
      sampleSummary: 'O que a pesquisa diz sobre dormir bem.',
      demoAbsorbed: 'Absorvida! No app, ela iria pra Minhas ideias e pra revisão.',
      items: {
        absorb: {
          title: 'Vire a carta',
          body: 'No fim de cada ideia, virar a carta absorve a ideia.',
          ai: 'Só esse giro, no fim da página da ideia, absorve: a ideia vai pra Minhas ideias e entra na revisão. Virar cartas na página do material ou no Explorar só mostra a resposta. Ler não rende XP nem moedas; quem quiser recompensa adota a prática Absorver uma ideia, no catálogo.',
        },
        train: {
          title: 'Treinar',
          body: 'Ao lado do Explorar: suas favoritas, em dias espaçados.',
          ai: 'Abre o Treino do dia a qualquer hora e mostra quantas favoritas vencem hoje. Você vê o título, pensa na resposta, vira e diz se lembrou. Lembrou, a ideia volta em 3, 7 e 21 dias e depois fica firme; não lembrou, volta amanhã. O treino começa com 5 favoritas em Minhas ideias; antes disso o cartão mostra quantas você já tem.',
        },
        explore: {
          title: 'Explorar',
          body: 'Ideias rápidas, uma atrás da outra.',
          ai: 'Tocar vira a carta e mostra a resposta; arrastar pro lado passa pra próxima; segurar esconde o texto; arrastar pra baixo sai. Vem em séries de 5. "Abrir ideia" leva à ideia completa, onde dá pra absorver; o Explorar sozinho não absorve.',
        },
        continue: {
          title: 'Continue lendo',
          body: 'O material que você deixou pela metade.',
          ai: 'Fica logo abaixo do Explorar e do Treinar, com a capa, o nome do material e uma barra dourada do quanto já foi: nos materiais com ideias, as ideias absorvidas; nos artigos antigos, o quanto foi lido. Tocar leva de volta ao material.',
        },
        search: {
          title: 'Buscar',
          body: 'A lupa no topo abre a busca.',
          ai: 'A busca procura no título e no resumo do material, nas áreas e sub-áreas e nos títulos e afirmações das ideias, nos dois idiomas. Ela soma com os filtros. Tocar no X no lugar da lupa fecha a busca e apaga o texto.',
        },
        rows: {
          title: 'Fileiras',
          body: 'Novidades do mês e uma fileira por área. Deslize pro lado.',
          ai: 'O mais novo vem primeiro, e uma novidade aparece também na fileira da área dela. Puxar a tela pra baixo recarrega.',
        },
        cover: {
          title: 'O cartão do material',
          body: 'Toque pra abrir. Borda dourada: em andamento. Check verde: concluído.',
          ai: 'Os ícones mostram a categoria (frasco é Pesquisa, livro é Livro, bússola é Fundamentos), a primeira sub-área, quantas ideias tem e se tem áudio, vídeo ou imagens. No plano grátis, o que saiu há mais de 30 dias leva o selo Premium.',
        },
        gear: {
          title: 'Ajustes',
          body: 'A engrenagem ao lado do (i) abre os Ajustes.',
          ai: 'Ajustes saiu da barra de baixo: abre pela engrenagem, no mesmo canto em Práticas, Perfil, Aprender e Módulos. Lá ficam conta, preferências, notificações, o tutorial e os interruptores dos módulos. O voltar de Ajustes retorna pra tela de onde a engrenagem foi tocada.',
        },
        lamp: {
          title: 'Minhas ideias',
          body: 'O botão dourado da lâmpada. O número são as ideias esperando revisão.',
          ai: 'É o único botão flutuante da tela, no canto de baixo. Em Minhas ideias, a faixa "pra revisar" abre a pilha: arraste pra direita pra favoritar, pra esquerda pra soltar.',
        },
        filters: {
          title: 'Filtros',
          body: 'A faixa de filtros acima dos materiais: estado, tipo e área.',
          ai: 'A tela abre em Pendentes, então o que já foi concluído some das fileiras: toque em Concluídos ou Todos pra ver. Depois vêm os tipos (Pesquisa, Livro, Fundamentos) e as áreas; tocar numa área mostra as sub-áreas dela ao lado. Só um filtro de tipo, área ou sub-área vale por vez. O filtro ligado fica colorido e com um X: tocar nele de novo desliga, e numa sub-área volta pra área inteira. Deslize a fileira pro lado pra ver todos os filtros.',
        },
      },
    },
    title: 'Recanto',
    empty: 'Nada por aqui com esse filtro.',
    read: { one: 'concluído', other: 'concluídos' },
    min: '{{count}} min',
    readMin: { one: '{{count}} min de leitura', other: '{{count}} min de leitura' },
    continueReading: 'Continue lendo',
    category: {
      research: 'Pesquisa',
      book: 'Livro',
      foundation: 'Fundamentos',
    },
    mode: {
      read: 'Ler',
      listen: 'Ouvir',
      view: 'Ver',
      soon: 'Em breve',
    },
    media: {
      onlyIn: 'Disponível só em {{lang}}',
      listenMin: { one: '{{count}} min de áudio', other: '{{count}} min de áudio' },
      expand: 'Toque pra ampliar',
      closeViewer: 'Fechar',
      audioError: 'Não foi possível carregar o áudio. Tente de novo.',
      video: 'Vídeo',
      videoMin: { one: '{{count}} min de vídeo', other: '{{count}} min de vídeo' },
      videoExpandA11y: 'Ampliar o vídeo',
      videoUnmuteA11y: 'Ligar o som do vídeo',
      videoMuteA11y: 'Desligar o som do vídeo',
      videoSpeedA11y: 'Velocidade do vídeo: {{speed}}. Toque para mudar',
      audioSpeedA11y: 'Velocidade do áudio: {{speed}}. Toque para mudar',
      videoError: 'Não foi possível carregar o vídeo. Tente de novo.',
    },
    reels: {
      entry: 'Explorar',
      entrySubtitle: { one: '{{count}} novo', other: '{{count}} novos' },
      entryCaughtUp: 'Tudo em dia',
      counter: '{{current}} de {{total}}',
      close: 'Fechar',
      prevZone: 'Material anterior',
      flipA11y: 'Virar a carta',
      nextZone: 'Próximo material',
      readFull: 'Ler completo',
      setDone: 'Sequência concluída',
      seenToday: { one: '{{count}} conteúdo visto', other: '{{count}} conteúdos vistos' },
      continueSet: { one: 'Continuar · mais {{count}}', other: 'Continuar · mais {{count}}' },
      allSeen: 'Tudo em dia',
      nextDrop: 'Novos materiais chegam a cada drop. Volte em breve.',
      swipeDownHint: 'Toque ou deslize pra baixo pra sair',
      empty: 'Nenhum material com visual por enquanto.',
      loadError: 'Não deu pra carregar os materiais.',
      retry: 'Tentar de novo',
    },
    /** Recanto em ideias — material com `ideas`, tela da ideia, card e acervo. */
    ideas: {
      sectionTitle: 'Ideias',
      progress: '{{collected}} de {{total}} absorvidas',
      countShort: { one: '{{count}} ideia', other: '{{count}} ideias' },
      absorbed: 'Absorvida',
      flipToAbsorb: 'Toque no card pra virar e absorver',
      flipToReveal: 'Toque pra ver a afirmação',
      ideaOf: 'Ideia {{n}} de {{total}}',
      next: 'Próxima ideia',
      backToMaterial: 'Voltar ao material',
      continueCta: 'Continuar · {{title}}',
      startCta: 'Começar · {{title}}',
      reviewCta: 'Rever as ideias',
      allAbsorbed: 'Todas absorvidas',
      completedBanner: '+{{xp}} XP e +{{coins}} moedas · material concluído',
      rewardHint: 'Absorva as {{total}} e ganhe +{{xp}} XP',
      rewardHintOne: 'Absorva a ideia e ganhe +{{xp}} XP',
      deepDive: 'Deep dive',
      fullText: 'Ler o texto completo',
      fullTextHide: 'Esconder o texto',
      sources: 'Fontes',
      videoSoon: 'Vídeo em breve',
      collectFail: 'Não foi possível absorver a ideia',
      myIdeas: 'Minhas ideias',
      openMaterial: 'Material',
      openMaterialA11y: 'Abrir o material completo: texto e deep dive',
      train: {
        title: 'Treino do dia',
        counter: '{{n}} de {{total}}',
        counterExtra: '{{n}} de {{total}} · extra',
        unlockTitle: 'Monte o seu treino',
        unlockBody:
          'O treino traz de volta, em dias espaçados, as ideias que você guardou. Ele abre com {{min}} favoritas.',
        unlockCount: { one: '1 de {{min}} favoritas', other: '{{count}} de {{min}} favoritas' },
        unlockReview: { one: 'Revisar 1 ideia', other: 'Revisar {{count}} ideias' },
        unlockExplore: 'Explorar ideias',
        unlockFreeEnd: {
          one: 'Falta 1 favorita, e você já passou por todas as ideias dos últimos 30 dias.',
          other: 'Faltam {{count}} favoritas, e você já passou por todas as ideias dos últimos 30 dias.',
        },
        unlockPremium: 'Abrir o acervo inteiro',
        unlockWait: 'Novas ideias chegam toda semana.',
        stripUnlock: 'Favorite {{min}} pra começar · {{count}} de {{min}}',
        think: 'Pense na resposta. Depois toque pra virar.',
        tryFirst: 'Tente lembrar antes de virar.',
        check: 'Era isso que você pensou?',
        forgot: 'Não lembrei',
        remembered: 'Lembrei',
        doneTitle: 'Treino feito',
        doneFirstTry: 'Lembradas de primeira',
        doneTomorrow: 'Voltam amanhã',
        doneFirm: 'Ideias firmes',
        more: 'Mais {{count}}',
        back: 'Voltar',
        caughtUpShort: 'Em dia',
        stripDue: { one: '1 ideia esperando', other: '{{count}} ideias esperando' },
        firmCount: { one: '1 firme', other: '{{count}} firmes' },
        tile: 'Treinar',
        tileDue: { one: '1 hoje', other: '{{count}} hoje' },
        askClaude: 'Treinar com a sua IA',
        again: 'Revendo as que faltaram',
        alreadyToday: {
          one: '1 já tinha sido treinada hoje e não mudou.',
          other: '{{count}} já tinham sido treinadas hoje e não mudaram.',
        },
        unsaved: {
          one: '1 resposta não foi salva. Ela volta no próximo treino.',
          other: '{{count}} respostas não foram salvas. Elas voltam no próximo treino.',
        },
        claudePrompt:
          'Me treine nas minhas ideias do Perceva. Use o conector Perceva pra pegar as ideias do treino de hoje. Uma por vez: me diga só o título, espere eu responder e só depois me conte a resposta. Depois de cada uma, registre se eu lembrei ou não.',
      },
      myIdeasEmpty: 'Vire o card no fim de uma ideia pra guardá-la aqui.',
      searchPlaceholder: 'Buscar nas suas ideias',
      searchEmpty: 'Nenhuma ideia sua bate com “{{query}}”.',
      /** The screen's guide (its (i)) — the MODEL every screen follows
       *  (docs/informativo-de-tela.md, lib/guide). `items` are the screen's
       *  options in CollectionGuide's order: title + body are what the sheet
       *  shows, `ai` is the extra only the AI prompt carries. screenName,
       *  purpose and examples frame that prompt. No personal data here. */
      help: {
        title: 'Como usar Minhas ideias',
        a11y: 'Como usar Minhas ideias',
        screenName: 'Minhas ideias',
        purpose: 'Ela guarda as ideias que eu absorvi no Aprender, virando a carta no fim de cada ideia.',
        examples: 'das minhas próprias ideias',
        cardLabel: 'Na carta',
        tryIt: 'Experimente nesta carta',
        menuLabel: 'O menu da carta',
        screenLabel: 'Na tela',
        sampleTitle: 'Toque pra virar',
        sampleClaim: 'Essa é a resposta. Agora segure a carta.',
        items: {
          tap: {
            title: 'Toque',
            body: 'Vira e mostra a resposta.',
            ai: 'Tocar de novo vira a carta de volta pra frente.',
          },
          hold: {
            title: 'Segure',
            body: 'Abre o menu: anotar, ler inteira e favoritar.',
            ai: 'No menu, Anotar (ou Editar sua nota, se a carta já tiver uma) guarda o que você quer fazer com a ideia; Abrir ideia completa mostra o texto, a imagem e o vídeo; Favoritar põe a ideia em Só favoritas, e Tirar das favoritas devolve ela pra Ver todas.',
          },
          review: {
            title: 'Revisar',
            body: 'Toda ideia absorvida espera uma decisão nesta faixa. Arraste pra direita pra favoritar, pra esquerda pra soltar. Sem pendências, ela some.',
            ai: 'A faixa diz quantas ideias faltam revisar e, ao toque, abre a pilha. Soltar não apaga nada: a ideia continua em Ver todas.',
          },
          train: {
            title: 'Treinar',
            body: 'Treine quando quiser: pense na resposta, vire e diga se lembrou. As favoritas voltam em dias espaçados.',
            ai: 'A faixa Treino do dia abre o treino a qualquer hora. Ele começa com 5 favoritas; antes disso a faixa conta quantas faltam. O treino passa 5 por vez, começando pelas que vencem hoje, e "Mais 5" continua pelas outras como treino extra. A favorita entra na agenda no dia seguinte ao que foi guardada. Lembrou: ela volta em 3, depois 7, depois 21 dias, e com 3 acertos fica firme e volta a cada 2 meses. Não lembrou: volta no fim do treino e de novo amanhã. Só a primeira resposta do dia conta, e acertar antes da hora não adianta a agenda. Treinar não dá XP nem moedas. Com o conector, a sua IA treina as mesmas ideias com você em voz alta e registra o resultado.',
          },
          favorites: {
            title: 'Favoritas',
            body: '"Só favoritas" mostra as que você guardou. "Ver todas" mostra tudo que você já absorveu, até as soltas.',
            ai: 'A tela abre em Só favoritas, e o cabeçalho conta as favoritas e as absorvidas.',
          },
          notes: {
            title: 'Notas',
            body: 'O que você quer fazer com a ideia. Só você vê. A carta com nota ganha um lápis no canto.',
            ai: 'Pra escrever uma nota, segure a carta e toque em Anotar; numa carta que já tem nota, segurar mostra a nota e o botão de editar. A busca também procura nas notas.',
          },
          shelves: {
            title: 'Áreas',
            body: 'Uma fileira por área. Deslize pro lado pra ver mais.',
            ai: 'As áreas são as dimensões do Perceva; cada fileira mostra o ícone, o nome e quantas ideias tem.',
          },
          search: {
            title: 'Busca',
            body: 'Procura no título, na resposta, na área e nas suas notas.',
            ai: 'Ignora acentos e aceita um errinho de digitação. Enquanto há busca, a tela mostra todas as ideias, não só as favoritas.',
          },
        },
      },
      menu: {
        open: 'Abrir ideia completa',
        openSub: 'Texto, imagem e vídeo da ideia',
        favorite: 'Favoritar',
        favoriteSub: 'Fica em Só favoritas',
        unfavorite: 'Tirar das favoritas',
        unfavoriteSub: 'Continua absorvida, em Ver todas',
        addNote: 'Anotar',
        addNoteSub: 'O que você quer fazer com essa ideia',
        editNote: 'Editar sua nota',
        editNoteSub: 'Só você vê',
        fail: 'Não deu pra salvar. Tente de novo.',
      },
      note: {
        title: 'Sua nota',
        yours: 'Sua nota',
        placeholder: 'O que você combinou com você mesmo?',
        save: 'Salvar',
        delete: 'Apagar nota',
        left: '{{count}} caracteres restantes',
        privateHint: 'Só você vê. Fica junto da ideia em Minhas ideias.',
        clearHint: 'Apagar tudo e salvar remove a nota.',
        fail: 'Não deu pra salvar a nota. Tente de novo.',
      },
      openIdea: 'Abrir ideia',
      a11yCardFront: 'Card da ideia {{title}}. Toque pra virar.',
      a11yCardBack: 'Afirmação: {{claim}}',
      /** Pilha de revisão — o que foi absorvido espera um veredito:
       *  favoritar (direita) ou soltar (esquerda). */
      review: {
        title: 'Revisar ideias',
        hint: 'Arraste pra direita pra guardar como favorita, pra esquerda pra soltar.',
        keep: 'Favoritar',
        release: 'Soltar',
        kept: 'Guardada',
        released: 'Solta',
        done: 'Revisão em dia',
        doneBody: 'Tudo que você absorveu já foi revisado.',
        showAll: 'Ver todas',
        onlyFavorites: 'Só favoritas',
        emptyFavorites: 'Nenhuma favorita ainda. Revise as ideias absorvidas pra escolher.',
        a11yKeep: 'Guardar como favorita',
        a11yRelease: 'Soltar esta ideia',
        fabPending: {
          one: '{{count}} ideia pra revisar',
          other: '{{count}} ideias pra revisar',
        },
        progress: '{{n}} de {{total}}',
        fail: 'Não deu pra salvar a revisão. A ideia voltou pra pilha — tente de novo.',
        stripBody: 'Favorite ou solte o que você absorveu',
        backToCollection: 'Voltar pras minhas ideias',
        countSummary: '{{favorites}} favoritas · {{total}} absorvidas',
      },
    },
    readFilter: {
      all: 'Todos',
      unread: 'Pendentes',
      read: 'Concluídos',
    },
    section: {
      new: 'Novidades do mês',
      byDim: 'Por dimensão',
      byType: 'Por tipo',
    },
    // Conteúdo de parceiro (learning_material.sponsor) — o selo e a seção
    // do feed. Conteúdo pago diz que é pago com todas as letras (prática do
    // CONAR): "Patrocinado", nunca só "parceria".
    sponsorWith: 'Patrocinado · {{name}}',
    sectionPartner: 'Patrocinado',
    /** The filter row on the tab (LearningFilterRow). */
    filter: {
      clearHint: 'Toque de novo pra tirar o filtro',
    },
    search: {
      open: 'Buscar',
      close: 'Fechar busca',
      placeholder: 'Palavra do título, do tema ou de uma ideia',
      clear: 'Limpar busca',
      empty: 'Nada encontrado para “{{q}}”.',
    },
    detail: {
      source: 'Fonte',
      takeaways: 'O que levar daqui',
      tracking: 'Como o app acompanha',
      markRead: 'Concluir',
      markedRead: 'Concluído',
      alreadyRead: 'Você já concluiu este material. O XP já foi creditado.',
      rewardPreview: '+{{xp}} de XP e +{{coins}} moedas por concluir.',
      markFail: 'Não foi possível concluir',
      notFound: 'Material não encontrado.',
      feedbackPrompt: 'Esse material foi útil?',
      feedbackUp: 'Foi bom',
      feedbackDown: 'Não foi pra mim',
    },
    feedback: {
      title: 'Conta mais',
      subtitle: 'Opcional. Ajuda a calibrar o que vem em seguida.',
      chipsLabel: 'Marca o que se aplica',
      commentLabel: 'Mais alguma coisa?',
      placeholder: 'Escreve uma nota (opcional)…',
      save: 'Salvar',
      skip: 'Pular',
      editExisting: 'Editar meu feedback',
      tags: {
        // Positivo
        well_explained: 'Bem explicado',
        useful: 'Útil pra mim',
        good_structure: 'Boa estrutura',
        trusted_sources: 'Fontes confiáveis',
        right_tone: 'Tom certo',
        // Negativo
        confusing: 'Confuso',
        jargon: 'Linguagem complicada',
        too_long: 'Muito longo',
        too_short: 'Muito curto',
        shallow: 'Conteúdo raso',
        mismatch: 'Não bate com minha realidade',
        weak_sources: 'Fontes fracas',
      },
    },
  },

  /**
   * Parceria com marca (Paker Health): a aba Parcerias de Recompensas, a
   * tela `/campaign/[id]` e a linha do material patrocinado no Recanto.
   * Título e pitch vêm da linha de `partner_campaign`, não daqui. Desde
   * 2026-11-25 os cupons são resgatados SÓ em Recompensas › Parcerias e o
   * desafio de 4 dias saiu do app (as práticas da campanha viram sugestão).
   * O André pediu pra não chamar de "patrocinado" nessas telas: "Parceria"
   * e "parceria comercial" dizem a mesma coisa. O selo do material no
   * Recanto (`learning.sponsorWith`) segue "Patrocinado" (CONAR).
   */
  campaign: {
    /** Rótulo das superfícies da parceria (topo da tela, rodapé do cupom). */
    sponsored: 'Parceria',
    /** A linha dos cupons, igual em Parcerias, na tela e no Recanto.
     *  `pcts` = "10% e 17%" / "17%" (montado com `and`). */
    line: {
      open: '{{pcts}} pra resgatar em Recompensas',
      and: ' e ',
      claimed: 'Cupons resgatados · códigos em Recompensas',
      /** Dentro da própria aba Parcerias: sem repetir o lugar. */
      openHere: 'Pra resgatar: {{pcts}}',
      claimedHere: 'Cupons resgatados · códigos nos cards',
    },
    screen: {
      couponsTitle: 'Seus cupons',
      couponsHint: 'Na aba Parcerias. Um resgate por cupom; o maior é dos assinantes Premium.',
      seeCoupons: 'Ver meus cupons',
      /** Título do card do cupom. pct = o desconto; o parceiro vai no eyebrow. */
      tierTitle: '{{pct}}% de desconto',
      tierFreeSub: 'Pra todo mundo',
      /** O card do tier Premium leva a tag Premium no topo; a linha não repete. */
      tierPremiumSub: 'Seu desconto de assinante',
      tierPremiumLocked: 'Assine o Premium pra liberar',
      premiumCta: 'Premium',
      redeem: 'Resgatar',
      claimed: 'Resgatado',
      couponPending: 'O código está a caminho e aparece aqui assim que for liberado.',
      couponCopy: 'Copiar ou enviar',
      /** O botão ao lado do código: curto pra sobrar largura pro código. */
      couponCopyShort: 'Copiar',
      /** Rótulo de leitor de tela do botão de cada linha. */
      couponCopyA11y: 'Copiar ou enviar o código: {{reward}}',
      visitPartner: 'Site da {{name}}',
      /** As práticas da campanha como sugestão: sem contagem, sem regra. */
      practiceTitle: 'Prática diária (opcional)',
      practiceBody: 'Quer lembrar todo dia? Coloque uma destas práticas na sua lista de hoje. Ela conta na sua Dedicação, como as outras.',
      practiceAdd: 'Adicionar',
      practiceAdded: '"{{practice}}" está na sua lista de hoje.',
      practiceGo: 'Ver na lista',
      practiceGoA11y: 'Ver a prática na sua lista de hoje',
      materialTitle: 'Leia o material',
      disclosure:
        'Parceria comercial com a {{name}}. Ela recebe só números gerais (quantas pessoas vieram pelo Perceva), nunca quem você é.',
      notFound: 'Esta parceria não está disponível.',
    },
    /** O convite pro Premium quando um free toca no cupom maior e o aviso
     *  do resgate (lib/partnerRedeem). */
    redeem: {
      seePremium: 'Ver o Premium',
      premiumRequiredTitle: 'Esse cupom é dos assinantes Premium',
      premiumRequiredBody:
        'Assine o Premium e leve {{premium}}% de desconto na {{partner}}, além do app completo.',
      /** Vem logo depois do texto acima quando a parceria tem código. */
      premiumCodeLine: 'No plano anual, o código {{code}} dá {{pct}}% no 1º ano.',
      notNow: 'Agora não',
      /** Depois do resgate: o card fica onde estava, com o código. */
      claimedTitle: 'Cupom de {{pct}}% resgatado!',
      claimedBody:
        'Seu código é {{code}}. Use no site da {{partner}}. Ele fica no card do cupom, com o botão Copiar.',
      claimedBodyPending:
        'O código vai aparecer no card do cupom assim que a {{partner}} liberar.',
      openSite: 'Abrir o site',
    },
  },

  /**
   * Canonical glossary of the three pillars. Use `pillar.<key>.short` for
   * tab labels and chips; `.long` when context calls for the full name;
   * `.identity` when explicitly framing under "Identidade X" (percebida /
   * praticada / desejada) from the V3 product doc.
   */
  pillar: {
    // ── Top-level pilares (V3 official names) ─────────────────────
    top: {
      percebida: { label: 'Percebida', long: 'Identidade Percebida' },
      praticada: { label: 'Praticada', long: 'Identidade Praticada' },
      desejada: { label: 'Desejada', long: 'Identidade Desejada' },
    },
    // ── Legacy keys (PR #136 — referência genérica de sub-pilar) ─
    avaliacao: {
      short: 'Avaliação',
      long: 'Avaliação · como eu me vejo',
      identity: 'Identidade Percebida',
    },
    dedicacao: {
      short: 'Dedicação',
      long: 'Dedicação · o que eu pratico',
      identity: 'Identidade Praticada',
    },
    skills: {
      short: 'Skills',
      long: 'Skills · onde eu evoluo',
      identity: 'Identidade Desejada',
      viewAll: 'Ver todas as skills',
      count: { one: 'skill', other: 'skills' },
      empty: 'Comece a registrar PRs no Skills Hub pra ganhar medalhas.',
      medals: { one: 'medalha no total', other: 'medalhas no total' },
    },
  },

  goalsPreview: {
    eyebrow: 'METAS',
    title: 'Onde você quer chegar',
    body: 'Goals transformam direção identitária em metas claras. Vão se ligar a Skills e a Avaliação pra mostrar o quanto você está se aproximando de quem quer se tornar.',
    activeCount: { one: '{{count}} meta em andamento', other: '{{count}} metas em andamento' },
    allCta: 'Ver todas as metas',
    empty: {
      title: 'Sem metas ainda',
      cta: 'Escolher uma meta',
    },
  },

  avaliacao: {
    questCardTitle: 'Questionário de autoconhecimento',
    questCardLine: '48 perguntas, 5 a 10 min. É ele que desenha o seu retrato Percebida.',
    questCardCta: 'Fazer',
    /** The card that closes Percebida — one row per way to redraw it. */
    actions: {
      selfFirst: 'Fazer autoavaliação',
      self: 'Atualizar autoavaliação',
      selfTime: '1 min',
      questionnaire: 'Refazer questionário',
      doneToday: 'feito hoje',
      daysAgo: { one: 'há {{count}} dia', other: 'há {{count}} dias' },
      mirror: 'Comparar com o questionário',
    },
    nudgeSuffix: 'está em {{score}}/5 — toque pra ver práticas recomendadas',
    hexAxisA11y: '{{dim}}: {{score}} de {{max}}',
  },

  /**
   * Rótulos do seletor de janela da Dedicação (chips + "Total"), lidos
   * pelas superfícies que scrubam períodos (Dedicação, Espelho, histórico).
   */
  dedicacaoWindow: {
    days30: '30 dias',
    week: 'Semana',
    month: 'Mês',
    quarter: 'Trimestre',
    all: 'Total',
    last12Months: 'últimos 12 meses',
    last30Days: 'últimos 30 dias',
  },

  autoconhecimento: {
    kicker: 'Sua via interior',
    lead: 'Inventários mais profundos que medem personalidade, valores, estilo de apego, comportamento, forças de caráter e tipo. Não afetam o hex de Avaliação.',
  },

  norte: {
    /** Bottom row: the 0..5 targets (self-assessment in target mode). */
    cta: 'Ajustar as metas de 0 a 5',
    ctaFirst: 'Traçar as metas de 0 a 5',
    editWant: 'Editar o que eu quero',
    /** emptyTitle/emptyBody/emptyCta: the old first step. The app no longer
     *  shows it, but the Eu door video (tools/video meLayout) still draws
     *  it — keep until the door is re-recorded. */
    emptyTitle: 'Onde você quer chegar?',
    emptyBody: 'Trace uma meta pra cada área. O contorno mostra onde você está hoje.',
    emptyCta: 'Traçar',
    subA11y: '{{sub}}: hoje {{now}}, meta {{target}}',
    firstTitle: 'O que você quer poder escolher?',
    firstBody: 'Marque as áreas que importam agora e diga, em cada uma, o que você quer poder escolher.',
    firstCta: 'Escolher',
    wantLabel: 'Quero poder escolher',
    wantEmpty: 'Toque pra escrever o que você quer poder escolher aqui.',
    todayInline: 'Hoje:',
    seal: 'da vida que eu quero',
    sealSuggestion: 'sugestão da vida que eu quero',
    reviewQuestion: 'Faz 6 meses. Ainda é isso?',
    reviewReached: 'Em {{subs}}, hoje já chegou na meta.',
    reviewKeep: 'Ainda é',
    reviewChange: 'Mudar',
    form: {
      title: 'Meu norte',
      eyebrow: 'Norte',
      question: 'O que você quer poder escolher?',
      hint: 'Marque só as áreas que importam agora. Em cada uma, complete a frase. O número de 0 a 5 fica embaixo, como régua.',
      matters: 'Importa',
      mattersA11y: '{{dim}} importa pra mim',
      wantLabel: 'Quero poder escolher…',
      wantA11y: 'O que você quer poder escolher em {{dim}}',
      todayLabel: 'E hoje, como está?',
      optional: 'opcional',
      todayPlaceholder: 'Numa frase, como está hoje',
      todayA11y: 'Como está hoje em {{dim}}',
      useSceneA11y: 'Usar a frase da vida que eu quero: {{scene}}',
      kept: 'A frase fica guardada. Marque de novo pra ela voltar.',
      targets: 'Ajustar as metas de 0 a 5',
      purpose: 'Fica com você e, se você conectar o Claude, com ele, que lê as áreas marcadas. Desmarcar esconde a frase; pra apagar, deixe as duas vazias, desmarque e salve.',
      loadError: 'Não deu pra carregar o seu norte. Volte e tente de novo.',
      saveError: 'Não deu pra salvar. Tente de novo.',
      placeholder: {
        health: 'ex.: dormir até acordar sozinho',
        body: 'ex.: topar qualquer trilha sem pensar duas vezes',
        mind: 'ex.: ser dono da minha própria rotina',
        wealth: 'ex.: comprar o básico sem olhar o preço',
        bonds: 'ex.: ter uma casa legal pra receber as pessoas',
        craft: 'ex.: passar o sábado construindo algo meu',
      },
    },
  },

  hero: {
    /** The tab's guide (its (i)) — HeroGuide, docs/informativo-de-tela.md.
     *  `items` follow HERO_GUIDE_ITEMS: title + body on the sheet, `ai` only
     *  in the AI prompt. No personal data here. */
    help: {
      title: 'Como usar o Perfil',
      a11y: 'Como usar o Perfil',
      screenName: 'Perfil',
      purpose: 'É o meu retrato no Perceva, em três pilares: como eu me vejo, o que as minhas práticas treinam e onde eu quero chegar.',
      examples: 'do meu próprio retrato',
      cardLabel: 'Nos três retratos',
      tryIt: 'Experimente aqui',
      screenLabel: 'Na tela',
      demoDim: 'Abriria a área {{dim}}.',
      /** Sample phrases of the Norte replicas — the maintainer's own example. */
      northSample: {
        want: 'comprar o básico sem olhar o preço',
        today: 'conto cada real no mercado',
        scene: 'Ter uma casa legal pra receber as pessoas',
      },
      items: {
        pillars: {
          title: 'Trocar de retrato',
          body: 'Toque em Percebida, Praticada ou Desejada.',
          ai: 'Percebida é como você se vê: autoavaliação e questionário. Praticada é o que as suas práticas treinam, em XP por período. Desejada é onde você quer chegar: o Norte e, com Metas ou Habilidades ligados, o Caminho. A aba abre em Praticada.',
        },
        grain: {
          title: '6 ou 12',
          body: 'O botão 6/12 junto do hex mostra as 6 áreas ou as 12 sub-áreas.',
          ai: 'Vale só enquanto você está na tela; o padrão fica em Ajustes, em "Hexágono abre em".',
        },
        hexIcons: {
          title: 'Pontas do hex',
          body: 'Toque no ícone de uma ponta pra abrir a área.',
          ai: 'O centro do hex mostra a média das 6 áreas (Percebida), o XP do período com a variação (Praticada) ou a meta sobre o contorno de hoje (Desejada).',
        },
        gear: {
          title: 'Ajustes',
          body: 'A engrenagem ao lado do (i) abre os Ajustes.',
          ai: 'Ajustes saiu da barra de baixo: abre pela engrenagem, no mesmo canto em Práticas, Perfil, Aprender e Módulos. Lá ficam conta, preferências, notificações, o tutorial e os interruptores dos módulos. O voltar de Ajustes retorna pra tela de onde a engrenagem foi tocada.',
        },
        profile: {
          title: 'Seu perfil',
          body: 'Toque no emblema ou no nome pra abrir o perfil completo.',
          ai: 'O emblema resume os últimos 30 dias: os anéis são o XP, os braços dourados são os instrumentos feitos, o brilho são os materiais lidos e o centro é a sub-área mais praticada. No perfil completo dá pra personalizar o título e fazer os 6 instrumentos de autoconhecimento: Big Five, Schwartz, ECR-R, DISC, Strengths e Tipos.',
        },
        boneco: {
          title: 'Seu boneco',
          body: 'Monte um boneco 3D no perfil completo. O rosto dele fica no lugar do emblema, no topo e no ícone da barra.',
          ai: 'O boneco se monta e se edita no perfil completo (toque na foto ou no nome): "Monte o seu boneco" enquanto não existe, "Editar boneco" depois. Salvar guarda o rosto dele como a foto do topo do Perfil e do ícone da barra, e o perfil completo mostra ele ao vivo; um toque nele abre o editor. 18 peças são grátis; as outras têm cadeado dourado e fazem parte do Premium. Se a assinatura acabar, o boneco fica com o que está vestindo, mas só troca por peças grátis. Sem boneco, o emblema continua. O boneco fica salvo na sua conta e aparece em outro celular. A foto e as escolhas de braço e perna ficam só neste aparelho.',
        },
        legend: {
          title: 'Legenda',
          body: 'Toque numa série pra mostrar ou esconder.',
          ai: 'A série do questionário começa escondida; a última série visível não esconde; os cartões das áreas seguem a série que está visível.',
        },
        cards: {
          title: 'Cartões das áreas',
          body: 'Em Percebida, toque pra abrir a área. Em Desejada, pra escrever o que você quer nela. Em Praticada, pra ver os dias de cada sub-área.',
          ai: 'Os três retratos usam o mesmo cartão: a área com o seu número e, embaixo, cada sub-área com número e barra. Percebida mostra a nota de 0 a 10 (cada sub-área de 0 a 5) da série visível na legenda. Desejada mostra a meta, com "hoje → meta" em cada sub-área; o trecho aceso da barra é o que falta subir e o número acende quando hoje já chegou na meta. Em Desejada as áreas que importam vêm primeiro, com a frase em cima, e as outras ficam recolhidas numa linha. Praticada mostra o XP do período, as mais treinadas primeiro: na barra, o traço marca a régua, o trecho aceso é o que passou dela e o entalhe aparece depois de 3 vezes a régua. O cartão aberto da Praticada mostra o nível e um link pro histórico da área.',
        },
        assessment: {
          title: 'Autoavaliação e questionário',
          body: 'Em Percebida, no fim: atualize como você se vê ou refaça o questionário.',
          ai: 'São linhas de um cartão embaixo das áreas. A autoavaliação leva 1 minuto; o questionário, de 5 a 10. Antes do primeiro questionário, um cartão no topo convida a fazer. Depois dele aparecem "Refazer questionário", com há quanto tempo foi o último, e "Comparar com o questionário".',
        },
        period: {
          title: 'Período',
          body: 'Em Praticada: 30 dias, semana, mês, trimestre ou total. As setas voltam no tempo.',
          ai: '"Total" são os últimos 12 meses; a seta pra frente desliga no período atual.',
        },
        ruler: {
          title: 'Régua',
          body: 'Em Praticada: o botão "Até 300" sobe a régua do hex pra 600 e 900.',
          ai: 'A régua é o XP que enche uma área do hex no período; vale só enquanto você está na tela.',
        },
        history: {
          title: 'Histórico',
          body: 'Em Praticada, no fim: "Histórico completo" abre o calendário.',
          ai: 'O calendário abre na frente Rotina, no mês. O histórico de uma área só fica no cartão aberto dela.',
        },
        life: {
          title: 'A vida que eu quero',
          body: 'Com o módulo ligado, as três coisas que você quer ver na vida ficam no topo da Desejada. Toque pra abrir.',
          ai: 'O cartão aparece acima do Norte só com o módulo "A vida que eu quero" ligado (Ajustes › Módulos, parte do Premium). Sem nada escrito, ele convida a desenhar e abre o formulário; com as três coisas, mostra cada uma com a cor da área e abre a tela.',
        },
        north: {
          title: 'Norte',
          body: 'Em Desejada: marque as áreas que importam e diga o que você quer poder escolher em cada uma. O número de 0 a 5 fica embaixo, como régua.',
          ai: 'Sem nenhuma área marcada, um cartão no topo convida a escolher. Tocar em qualquer cartão de área abre a edição naquela área: o botão "Importa" marca a área, a frase completa "Quero poder escolher…" (até 140 caracteres) e "E hoje, como está?" é opcional. As áreas marcadas sobem pro topo, com borda dourada; as outras ficam recolhidas numa linha com "hoje → meta". Desmarcar esconde a frase sem apagar; pra apagar, deixe as duas frases vazias, desmarque e salve. Os ícones das pontas do hex continuam abrindo a área.',
        },
        northLife: {
          title: 'Da vida que eu quero',
          body: 'Com o módulo ligado, a cena da área sugere a frase; usada, ela leva o selo.',
          ai: 'Só com o módulo "A vida que eu quero" ligado (Ajustes › Módulos, parte do Premium). Numa área marcada e ainda sem frase, o cartão mostra a cena daquela área como sugestão; na edição, tocar na cena preenche a frase. Enquanto a frase for igual à cena, o cartão mostra o selo "da vida que eu quero"; editou, a frase é sua e o selo sai. Sem o módulo, você escreve a sua: o Norte é de graça.',
        },
        northReview: {
          title: 'Ainda é isso?',
          body: 'Seis meses depois de escrever, o cartão pergunta. "Ainda é" mantém; "Mudar" abre a edição.',
          ai: 'A pergunta aparece em cada área marcada cuja frase foi escrita ou confirmada há 6 meses ou mais. "Ainda é" zera o relógio sem mudar a frase; editar a frase também zera. Se hoje já chegou na meta de alguma sub-área daquela área, a pergunta avisa.',
        },
        northEdit: {
          title: 'Frases e metas',
          body: 'No fim: "Editar o que eu quero" abre as frases; "Ajustar as metas de 0 a 5", os números.',
          ai: 'As metas abrem a autoavaliação no modo meta, uma por sub-área; sub-área sem meta fica com o valor de hoje. "Editar o que eu quero" aparece depois da primeira área marcada; antes, o cartão do topo faz esse papel. A edição também tem um atalho pras metas no fim.',
        },
        path: {
          title: 'Caminho',
          body: 'Em Desejada: as suas metas e habilidades.',
          ai: 'Segure uma meta pra abrir todas; "Ver todas as skills" abre as habilidades. Só aparece com os módulos Metas ou Habilidades ligados em Ajustes.',
        },
      },
    },
    discCta: 'Descobrir meu perfil',
    perfilA11y: 'Abrir seu perfil completo',
  },

  personalizar: {
    title: 'Personalizar',
    nameSection: 'Nome',
    titleSection: 'Título',
    paletteSection: 'Paleta',
    titleEmpty: 'Os títulos vêm dos testes. Faça o DISC ou o Tipos para ter um.',
    noTitle: 'Sem título',
    saveError: 'Não foi possível salvar',
    note: 'Nada aqui muda o que o emblema mede — só como ele é pintado.',
    source: {
      disc: 'DISC · seu resultado atual',
      tipos: 'Tipos · seu resultado atual',
      strengths: 'Forças · sua força de assinatura',
      schwartz_pvq: 'Valores · o que mais te move',
      ecr_r: 'Apego · seu jeito de se ligar',
      big_five_120: 'Big Five · seu traço mais distintivo',
    },
    palette: {
      primary: 'Padrão',
      midnight: 'Noturna',
      tide: 'Maré',
      arcane: 'Arcana',
      gilded: 'Dourada',
    },
    unlock: {
      rings: '5 anéis',
      reading: '8 leituras',
      instruments: '6 testes',
    },
  },
  perfil: {
    eyebrow: 'Perfil completo',
    fallbackTitle: 'Seu perfil',
    emblema: {
      noPractice: 'Sem prática nos últimos 30 dias',
      legend: {
        title: 'O que o emblema mostra',
        effort: 'Esforço',
        effortWhat: 'cada área acende ao somar {{floor}} XP em 30 dias',
        effortValue: '{{xp}} / {{max}} em 30 dias',
        effortValueFull: '{{xp}} XP no mês',
        self: 'Autoconhecimento',
        selfWhat: 'os braços dourados',
        selfValue: '{{done}} de {{total}} testes',
        reading: 'Leitura',
        readingWhat: 'o brilho atrás',
        readingValue: '{{done}} de {{total}} materiais',
        window: 'Tudo nos últimos 30 dias, menos os testes — esses ficam pra sempre.',
      },
    },
    card: {
      doneChip: 'Feito',
      doneToday: 'Feito hoje',
      doneYesterday: 'Feito ontem',
      doneDaysAgo: {
        one: 'Feito há {{count}} dia',
        other: 'Feito há {{count}} dias',
      },
      bigFiveTop: '{{trait}} é o traço que mais te distingue',
      bigFiveBalanced: 'Perfil equilibrado nos cinco traços',
    },
  },

  /** The boneco — the 3D character (components/boneco, app/boneco.tsx).
   *  Only the app's frame lives here: the editor's own words ship inside
   *  its page. */
  boneco: {
    editor: {
      title: 'Seu boneco',
    },
    cta: {
      title: 'Monte o seu boneco',
      body: 'Um você em 3D, de pé aqui, com o rosto no topo do Perfil.',
      a11y: 'Montar o seu boneco',
    },
    edit: {
      label: 'Editar boneco',
      a11y: 'Editar o seu boneco',
    },
    live: {
      a11y: 'Seu boneco. Toque duas vezes pra editar.',
    },
    photo: {
      a11y: 'Seu boneco',
    },
    unavailable: {
      title: 'O boneco não abriu aqui',
      body: 'Este aparelho não conseguiu desenhar o 3D agora. Tente de novo mais tarde.',
    },
  },

  /** A screen's guide, the (i) sheet (components/guide). The AI door is the
   *  first thing in it and never hides: off = grey, and it leads to Ajustes. */
  guide: {
    /** Label of the guide's last section, over the AI block. */
    aiLabel: 'Ainda com dúvida?',
    /** The AI door's prompt (lib/guide buildGuidePrompt): the screen, what
     *  it is for, one bullet per option WITH its mechanics, and the ask. */
    prompt: 'Estou na tela {{screen}} do Perceva. {{purpose}}\n\nO que dá pra fazer nela:\n{{items}}\n\nUsando o conector Perceva, olhe os meus dados e me explique cada uma dessas opções, uma por uma e sem pular nenhuma, com exemplos {{examples}}.',
    aiTitle: 'Entenda com a IA',
    aiOn: 'O Claude explica esta tela com os seus dados',
    aiOff: 'Ative a IA nos ajustes pra usar',
  },

  /** A screen's door video, rewatched from its (i) or Ajustes › Tutorial
   *  (app/door-video.tsx) — and its time bar, also on the door itself. */
  doorVideo: {
    /** The app overview (the intro's video, first row of Tutorial e vídeos). */
    overviewTitle: 'O Perceva em 1 minuto',
    guideA11y: 'Ver o vídeo desta tela',
    seekA11y: 'Tempo do vídeo',
    play: 'Continuar o vídeo',
    pause: 'Pausar o vídeo',
    replay: 'Ver de novo',
    failed: 'Não deu pra carregar o vídeo. Confira a conexão e tente de novo.',
  },

  conector: {
    cardTitle: 'Converse com seus dados',
    title: 'Conector',
    lead: 'Pergunte ao Claude sobre o seu dia a dia: ele lê o seu histórico no Perceva, só o seu.',
    boundaryRead: 'Lê: humor, práticas concluídas, o dia de hoje, recompensas, missões, habilidades, suas ideias e o resumo do seu perfil.',
    boundaryWrite: 'Escreve só duas coisas, nenhuma mexe em XP ou moedas: o check-in de humor do dia e o resultado do Treino de ideias (lembrei ou não). Concluir prática, gastar moeda, criar ou apagar qualquer coisa continua sendo no app, de propósito.',
    needBody: 'Funciona em qualquer plano do Claude; no grátis cabe 1 conector personalizado.',
    connectTitle: 'Conectar ao Claude',
    /** Conectar — seis passos (app/conector.tsx). Labels do claude.ai em
     *  inglês, com o nome em português entre parênteses: a interface do
     *  Claude pode estar em qualquer um dos dois. */
    steps: {
      have: {
        title: 'Tenha o Claude',
        body: 'Você precisa de uma conta no Claude; no plano grátis cabe 1 conector personalizado. No celular, instale também o app do Claude.',
      },
      open: {
        title: 'Abra os conectores do Claude',
        body: 'Faça isso no navegador (no computador é mais fácil). Em claude.ai, abra Customize › Connectors (Personalizar › Conectores) e toque em "Add custom connector" (Adicionar conector personalizado).',
      },
      url: {
        title: 'Dê um nome e cole o endereço',
        body: 'No nome, escreva Perceva. No campo do endereço (URL), cole este link:',
      },
      client: {
        title: 'Cole o Client ID no campo certo',
        body: 'O formulário do Claude aparece de um destes dois jeitos. Siga o que aparecer pra você e cole este código:',
      },
      clientAdvanced: 'Se aparecer "Advanced settings" (Configurações avançadas): abra e cole no campo "OAuth Client ID". Deixe o "OAuth Client Secret" vazio.',
      clientChoice: 'Se aparecerem as escolhas "Authentication" e "OAuth client": em Authentication, deixe "Sign in now"; em OAuth client, marque "Use your own OAuth client" e cole no campo do Client ID. As outras duas opções não funcionam com o Perceva. Deixe o secret vazio.',
      signin: {
        title: 'Entre com a sua conta Perceva',
        body: 'Toque em "Add" (Adicionar). Abre a página do Perceva: entre com o e-mail da sua conta e autorize.',
      },
      chat: {
        title: 'Ligue o conector na conversa',
        body: 'Numa conversa do Claude, toque no + › Connectors e confira se o Perceva está ligado. Pra testar, pergunte: "O que ainda falta fazer hoje?"',
      },
    },
    links: {
      signup: 'Criar conta no Claude',
      app: 'App do Claude',
      connectors: 'Abrir os conectores do Claude',
      projects: 'Abrir os projetos do Claude',
      goToField: 'Ir pro campo do link',
    },
    urlLabel: 'URL do conector',
    clientIdLabel: 'Client ID',
    copyA11y: 'Copiar ou compartilhar: {{what}}',
    askTitle: 'Perguntas prontas',
    askInfo: 'Toque numa pergunta pra abrir uma conversa nova no Claude com ela já escrita. Confira se o conector Perceva está ligado na conversa.',
    askPrefix: 'Usando o conector Perceva: ',
    askA11y: 'Perguntar ao Claude: {{question}}',
    ex1: 'Como foi meu mês? Me dá um resumo.',
    ex2: 'O que ainda falta fazer hoje?',
    ex3: 'Meu humor tem relação com o quanto eu durmo?',
    ex4: 'Há quantos dias eu não resgato aquela recompensa?',
    ex5: 'Quero registrar meu humor de hoje.',
    shortcutsTitle: 'Acessos rápidos',
    shortcutsInfo: 'Atalhos que levam do Perceva pro app do Claude já no ponto certo, com o conector. Ficam só neste aparelho: um ícone de IA aparece onde a tela tem algo pra registrar ou perguntar — no humor, no resumo do calendário, no Treino do dia e no (i) das telas, que sempre abre uma conversa nova com a pergunta da tela.\n\nCada botão abre o Claude de um destes jeitos:',
    shortcutsMaster: 'Botões de IA nas telas',
    shortcutsMasterDesc: 'Humor, calendário, treino de ideias e o (i) das telas',
    modeNew: 'Sem link: conversa nova com o pedido já escrito. Você só toca no microfone.',
    modeProject: 'Link de projeto: abre o projeto. Cada dia vira uma conversa lá dentro, ou você usa uma fixada, e as instruções do projeto dizem ao Claude o que fazer.',
    modeChat: 'Link de conversa: sempre a mesma conversa. Funciona, mas fica longa com o tempo.',
    modePrompt: 'Pedido junto: com a chave ligada, o projeto ou a conversa abre já com o pedido escrito. O app do Claude não documenta isso.\n\nO link padrão vale pra todo botão; cada botão pode ter o seu.',
    defaultLabel: 'Abrir em (padrão)',
    defaultDesc: 'Vale pra todo botão que não tiver um link próprio.',
    promptInLink: 'Levar o pedido junto no link',
    promptInLinkDesc: 'Abre o projeto ou a conversa já com o pedido no campo. Se abrir sem o texto, desligue.',
    perButtonLabel: 'Por botão',
    buttons: {
      mood: 'Humor do dia',
      moodDesc: 'Home, card de cada dia, check-in e aviso da noite',
      calendar: 'Resumo do calendário',
      calendarDesc: 'Abaixo da grade, sobre o mês visível',
      train: 'Treino de ideias',
      trainDesc: 'No topo do Treino do dia, em Minhas ideias',
      about: 'Sobre você',
      aboutDesc: 'No card Sobre você, no perfil completo',
    },
    usesDefault: 'Sem link próprio: usa o padrão.',
    targetLabel: 'Abrir em',
    targetPlaceholder: 'https://claude.ai/project/…',
    targetHintEmpty:
      'Sem link: abre uma conversa nova com o pedido já escrito. Você toca no microfone e dita.',
    targetHintProject:
      'Projeto: cada dia vira uma conversa dentro dele, e as instruções do projeto dizem ao Claude o que fazer com o ditado.',
    targetHintChat: 'Conversa: sempre a mesma. Funciona, mas fica longa com o tempo.',
    targetInvalid:
      'Use um link claude.ai/project/… ou claude.ai/chat/… (o da barra de endereço no claude.ai).',
    projectTitle: 'Projeto do diário (opcional)',
    projectInfo: 'Um projeto no Claude guarda as conversas do diário juntas, e as instruções dele dizem ao Claude o que fazer com cada mensagem. Os botões de IA do Perceva abrem direto nele.\n\nSe preferir, use uma conversa fixa: o caminho é o mesmo, com o link da conversa.',
    projectSteps: {
      create: {
        title: 'Crie o projeto',
        body: 'No claude.ai, abra Projects (Projetos) e crie um novo, por exemplo "Perceva · Diário".',
      },
      instructions: {
        title: 'Cole as instruções prontas',
        body: 'Em "Instructions" (Instruções) do projeto, cole este texto. Ele ensina o Claude a registrar o seu dia:',
      },
      link: {
        title: 'Copie o link do projeto',
        body: 'Com o projeto aberto no navegador, copie o endereço da barra. Ou, numa conversa do projeto, peça "me dá o link deste projeto": as instruções ensinam o formato ao Claude. O link é assim:',
      },
      paste: {
        title: 'Cole no Perceva',
        body: 'Cole o link no campo "Abrir em", em Acessos rápidos, logo abaixo. Pra uma conversa fixa, use o endereço da conversa, no formato claude.ai/chat/…',
      },
    },
    projectLinkExample: 'https://claude.ai/project/0198c3a2-5b1e-7c4d-9f2a-3e6b8d1c4a70',
    projectShareWarning: 'O link do botão "Share" (Compartilhar), que começa com claude.ai/share, não serve: use o da barra de endereço.',
    /** Pasted into the Claude project's Instructions. Asking for the link
     *  is NOT a check-in (the first rule would log it), and Claude cannot
     *  see the project's URL on its own: it gets the format with an
     *  x-pattern no one can mistake for a real link, may return one only
     *  when it can see the id, and must never invent one. */
    projectInstructions:
      'Este projeto é o meu diário no Perceva. Toda mensagem que eu mandar aqui é o check-in de humor do dia, quase sempre ditado: registre com a ferramenta log_mood do conector Perceva e leia de volta o que salvou (data, nota e texto). Se eu não disser a nota de 1 a 5, pergunte usando as âncoras que a ferramenta devolve; nunca deduza pelo tom. Se a mensagem for uma pergunta sobre os meus dados, responda com as ferramentas de leitura em vez de registrar.\n\nExceção: se eu pedir o link deste projeto ou desta conversa, não registre nada; eu uso esse link no app do Perceva. O link de um projeto tem o formato https://claude.ai/project/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx e o de uma conversa, https://claude.ai/chat/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx, com o id no lugar dos x. Se você conseguir ver o id, por exemplo nas suas ferramentas de conversas anteriores, me devolva o link completo sozinho numa linha, pronto pra copiar. Nunca invente um id: se não conseguir ver, diga isso e me lembre de copiar o endereço da barra do navegador com o projeto aberto.',
  },

  hex: {
    showSubs: 'Ver as 12 subs',
    showDims: 'Ver as 6 dimensões',
    seriesSelf: 'como me vejo',
    seriesQuiz: 'questionário',
    seriesDesired: 'onde quero chegar',
    seriesToday: 'hoje',
    seriesToggleA11y: 'Mostrar ou ocultar {{series}} no gráfico',
  },

  adoptSheet: {
    eyebrow: 'Adotar',
    body: 'Como você quer encaixar essa prática na sua rotina?',
    templateDefault: 'Padrão do sistema',
    templateDefaultHint: 'recomendado',
    daily: 'Diário · 1x por dia',
    weekly3x: 'Semanal · 3x por semana',
    weekly1x: 'Semanal · 1x por semana',
    customize: 'Customizar',
    customizeHint: 'editar tudo antes de criar',
  },

  reward: {
    common: {
      ok: 'OK',
      cancel: 'Cancelar',
    },
    shop: {
      noCoinsHint: 'Ganhe moedas pra desbloquear recompensas',
      notEnoughTitle: 'Moedas insuficientes',
      notEnoughBody: 'Faltam {{deficit}} moedas pra essa.',
      buyTitle: 'Resgatar "{{title}}"?',
      buyBody: 'Gastar {{cost}} moedas. Vale agora — pra desfazer, use o calendário.',
      buyOk: 'Resgatar',
      buyFail: 'Não consegui resgatar',
      archiveTitle: 'Arquivar "{{title}}"?',
      archiveBody: 'Some da Loja. Resgates antigos ficam no histórico. Dá pra restaurar em Gerenciar.',
      archiveOk: 'Arquivar',
      archiveFail: 'Não consegui arquivar',
    },
    form: {
      missingTitleTitle: 'Falta o título',
      missingTitleBody: 'Dê um título pra recompensa.',
      missingCostTitle: 'Custo mínimo: 1',
      missingCostBody: 'Defina quantas moedas custa.',
      saveFailTitle: 'Erro ao salvar',
      archiveFailTitle: 'Erro ao arquivar',
      archiveConfirmTitle: 'Arquivar recompensa?',
      archiveConfirmBody: 'Ela some da tela de Recompensas.',
      archiveOk: 'Arquivar',
      newTitle: 'Nova recompensa',
      editTitle: 'Editar recompensa',
      categoryLabel: 'Categoria',
      titleLabel: 'Título',
      titlePlaceholder: '1 hora de videogame',
      descLabel: 'Descrição (opcional)',
      descPlaceholder: 'O que ela significa de verdade…',
      costLabel: 'Custo (moedas)',
      oneShotTitle: 'Compra única',
      oneShotSub:
        'Some da Vault depois de comprada — pra algo que se adquire uma vez, não um hábito que repete.',
      iconLabel: 'Ícone',
      iconHint: 'O ícone que aparece no card da recompensa.',
      archiveBtn: 'Arquivar recompensa',
    },
  },

  skill: {
    actions: {
      more: 'Mais opções',
      delete: 'Excluir skill',
      deleteConfirmTitle: 'Excluir {{name}}?',
      deleteConfirmBody: 'Isso apaga a skill e todo o histórico de PRs dela. Sem volta.',
      cancel: 'Cancelar',
    },
    form: {
      newTitle: 'Nova skill',
      save: 'Salvar',
      saving: '...',
      nameLabel: 'Nome',
      namePlaceholder: 'ex: Burpees, Sprint 100m, Corrida 5K',
      unitLabel: 'Unidade',
      unitPlaceholder: 'reps · min · km · páginas · seg',
      descLabel: 'Descrição (opcional)',
      descPlaceholder: 'O que é essa skill? Por que importa?',
      subLabel: 'Área',
      iconLabel: 'Ícone',
      tierLabel: 'Escada de tiers',
      tierHelper: 'Os limites têm que subir. Percentil é opcional (0–100, quantos % dos adultos chegam a esse tier — deixe vazio se não souber).',
      tierThreshold: 'Limite',
      tierTop: 'Top %',
      tierDescPlaceholder: 'Como é o nível {{tier}}?',
      missingNameTitle: 'Falta o nome',
      missingNameBody: 'Dê um nome pra skill.',
      missingUnitTitle: 'Falta a unidade',
      missingUnitBody: 'Defina uma unidade (reps, min, km, etc.).',
      badThresholdTitle: 'Limite inválido',
      badThresholdBody: 'Tier {{tier}}: digite um número não-negativo.',
      tiersAscendTitle: 'Os tiers precisam subir',
      tiersAscendBody: 'Tier {{tier}} ({{value}}) tem que ser maior que {{prevTier}} ({{prevValue}}).',
      badPercentileTitle: 'Percentil inválido',
      badPercentileBody: 'Tier {{tier}}: percentil tem que estar entre 0 e 100, ou vazio.',
      createFail: 'Não foi possível criar a skill',
    },
    detail: {
      invalidValue: 'Valor inválido',
      invalidValueBody: 'Digite um número de {{unit}}.',
      tierUp: 'Subiu de tier!',
      tierUpBody: 'Você alcançou {{tier}} em {{name}}.',
      newPr: 'Novo recorde',
      newPrBody: '{{value}} {{unit}} — seu melhor até agora.',
      errLog: 'Não foi possível registrar',
      errDelete: 'Não foi possível excluir',
      statCurrentPr: 'RECORDE ATUAL',
      statSinceLastPr: 'DESDE O ÚLTIMO',
      statTotalLogs: 'TOTAL DE REGISTROS',
      logBtn: 'Registrar',
    },
  },

  home: {
    greeting: {
      morning: 'Bom dia',
      afternoon: 'Boa tarde',
      evening: 'Boa noite',
      night: 'Boa madrugada',
    },
    defaultName: 'aventureiro',
    storeUpdate: {
      title: 'Versão nova na Play Store',
      titleIos: 'Versão nova na App Store',
      sub: 'Atualiza pra pegar o que o app não consegue baixar sozinho.',
    },
    sections: {
      today: 'Hoje',
    },
    buckets: {
      today: 'Hoje',
      thisWeek: 'Esta Semana',
      thisMonth: 'Este Mês',
      emptyToday: 'Nada pra hoje.',
    },
    typeTabs: {
      daily: 'Diárias',
      weekly: 'Recorrente',
      general: 'Geral',
      emptyDaily: 'Nada de daily pendente.',
      emptyWeekly: 'Nada de recorrente pendente.',
      emptyGeneral: 'Nenhum template disponível.',
      generalLead: 'Marque qualquer template aqui sem precisar adotar ele na sua rotina.',
    },
    bucketTabs: {
      daily: 'Diárias',
      weekly: 'Semanais',
      all: 'Tudo',
      emptyDaily: 'Nada diário pendente.',
      emptyWeekly: 'Nada semanal pendente.',
      emptyAll: 'Nada pendente.',
      nextUp: 'Próximas · toque pra completar',
      // Legacy keys still referenced by some components — kept until those
      // surfaces migrate to the type-flavored model.
      today: 'Hoje',
      week: 'Esta semana',
      recurring: 'Recorrentes',
      emptyToday: 'Nada pendente pra hoje.',
      emptyWeek: 'Nada pendente esta semana.',
      emptyRecurring: 'Você ainda não tem cadências.',
      recurringLead: 'Cadências ativas',
    },
    /** The tab's guide (its (i)) — PracticesGuide, docs/informativo-de-tela.md.
     *  `items` follow PRACTICES_GUIDE_ITEMS: title + body on the sheet, `ai`
     *  only in the AI prompt. No personal data here. */
    help: {
      title: 'Como usar as Práticas',
      a11y: 'Como usar as Práticas',
      screenName: 'Práticas',
      purpose: 'É a tela principal do app: as práticas do dia pra concluir, o que eu já fiz, o meu humor e os resgates do dia.',
      examples: 'das minhas próprias práticas',
      cardLabel: 'Na prática',
      tryIt: 'Experimente nesta prática',
      screenLabel: 'Na tela',
      menuLabel: 'O menu da prática',
      adjustLabel: 'O ajuste',
      adjustCoins: 'Moedas',
      coinLevels: { none: 'Nada', half: 'Metade', same: 'Igual', double: 'Dobro' },
      sampleTitle: 'Meditar 10 minutos',
      measureSampleTitle: 'Beber água',
      demoDone: 'Concluída: +{{xp}} XP e +{{coins}} moedas. Ela sairia da lista e iria pra "Feitas hoje".',
      demoSkipped: 'Pulada: sairia da lista sem XP e iria pra "Puladas".',
      demoEdit: 'Aqui abriria a edição da prática.',
      items: {
        check: {
          title: 'Toque no check',
          body: 'Conclui na hora, com as estrelas de sempre.',
          ai: 'Cada estrela vale 10 de XP, e as moedas seguem o ajuste de moedas da prática. A prática sai da lista e vai pra "Feitas hoje". Num dia passado, a conclusão fica registrada ao meio-dia daquele dia. Só o check conclui num toque; tocar no resto do cartão abre o menu.',
        },
        swipeRight: {
          title: 'Arraste pra direita',
          body: 'Abre o ajuste: estrelas, moedas e quantas vezes.',
          ai: 'No ajuste dá pra mudar as estrelas de cada sub-área (de 1 a 5), as moedas só deste registro (Nada, Metade, Igual ou Dobro) e "Quantas vezes" (de 1 a 50); cada vez vira uma conclusão separada, que dá pra desfazer uma por uma.',
        },
        swipeLeft: {
          title: 'Arraste pra esquerda',
          body: 'Pula o dia, sem perder nada.',
          ai: 'A prática sai da lista sem XP e vai pra "Puladas", de onde "Retomar" devolve ela.',
        },
        tap: {
          title: 'Toque na prática',
          body: 'Abre o menu: concluir ajustando, pular ou editar.',
          ai: 'Ajustar estrelas abre o mesmo ajuste de arrastar pra direita; Pular faz o mesmo que arrastar pra esquerda; Editar prática abre o título, as sub-áreas e a frequência. Segurar o check também abre esse menu.',
        },
        hold: {
          title: 'Segure a prática',
          body: 'Vai direto pra edição.',
          ai: 'A edição tem o título, as sub-áreas com as estrelas de cada uma e a frequência.',
        },
        measure: {
          title: 'Prática com meta em quantidade',
          body: 'Mostra quanto falta pra meta do dia. O + soma um passo; segure o + pra registrar outro valor.',
          ai: 'É uma prática criada com Medir quantidade (meta por dia em litros, páginas, minutos etc.). O botão vira + e soma o passo escolhido; segurar o + ou arrastar pra direita abre a folha de registrar um valor exato e de apagar registros do dia. Quando a soma do dia alcança a meta, a prática conclui sozinha e paga XP e moedas uma vez. Registro parcial não paga; passar da meta fica registrado e não paga mais. Apagar um registro que deixa a soma abaixo da meta desfaz a conclusão.',
        },
        days: {
          title: 'Trocar de dia',
          body: 'Use as setas. Tocar na data abre o calendário; a pílula Hoje volta pra hoje.',
          ai: 'Deslizar o topo da tela troca entre as páginas Hoje e Todas. O app nunca vai pro futuro. Num dia passado dá pra registrar o que você esqueceu: conclusões, humor e resgates ficam naquele dia, e práticas criadas depois dele aparecem num bloco à parte. Puxar a tela pra baixo recarrega.',
        },
        daysClassic: {
          title: 'Trocar de dia',
          body: 'Use as setas ou deslize o topo da tela. Toque na data pra voltar pra hoje.',
          ai: 'O app nunca vai pro futuro. Num dia passado dá pra registrar o que você esqueceu: conclusões, humor e resgates ficam naquele dia, e práticas criadas depois dele aparecem num bloco à parte. Puxar a tela pra baixo recarrega.',
        },
        statsV2: {
          title: 'O dia e o seu saldo',
          body: 'O XP do dia e o rosto do humor. A pílula dourada mostra o saldo de moedas e abre Recompensas.',
          ai: 'O XP é do dia selecionado; o rosto fica tracejado até o humor daquele dia ser registrado. Na pílula, o número é o saldo de moedas de agora, e o "+N" ao lado é o que o dia selecionado rendeu. Um ponto dourado avisa que há cupom de parceria pra pegar, e aí o toque abre Recompensas na página Parcerias. Com saldo zero a pílula escreve "Recompensas" no lugar do número. Com a tela ainda trancada, mostra um cadeado.',
        },
        gear: {
          title: 'Ajustes',
          body: 'A engrenagem ao lado do (i) abre os Ajustes.',
          ai: 'Ajustes saiu da barra de baixo: abre pela engrenagem, no mesmo canto em Práticas, Perfil, Aprender e Módulos. Lá ficam conta, preferências, notificações, o tutorial e os interruptores dos módulos. O voltar de Ajustes retorna pra tela de onde a engrenagem foi tocada.',
        },
        stats: {
          title: 'O dia em números',
          body: 'O XP e as moedas do dia. O rosto ao lado abre o humor.',
          ai: 'Os números são do dia selecionado; o rosto fica tracejado até o humor daquele dia ser registrado.',
        },
        closeDay: {
          title: 'Fechar o dia',
          body: 'Com duas ou mais práticas abertas, pula todas de uma vez.',
          ai: 'Pede confirmação e não perde nada: as práticas vão pra "Puladas" e dá pra retomar uma por uma.',
        },
        done: {
          title: 'Feitas',
          body: 'Toque no título pra abrir. +1 registra de novo; a seta desfaz.',
          ai: '+1 repete as estrelas e as moedas daquela conclusão. Desfazer devolve o XP e as moedas.',
        },
        skipped: {
          title: 'Puladas',
          body: 'As que você pulou no dia. "Retomar" devolve pra lista.',
          ai: 'Pular não tira XP nem moedas; só tira a prática daquele dia.',
        },
        mood: {
          title: 'Humor do dia',
          body: 'Uma carinha registra o dia. "Preencher" abre tags e nota.',
          ai: 'Depois de registrar, o cartão mostra a carinha, as tags e a nota, com "Editar". Com os botões de IA ligados, o ícone ao lado abre o Claude pra ditar o dia.',
        },
        redemptions: {
          title: 'Resgates do dia',
          body: 'O + resgata uma recompensa naquele dia; a seta desfaz.',
          ai: 'O resgate paga com o saldo de hoje, mesmo num dia passado. Desfazer devolve as moedas pagas.',
        },
        // `buttons` is the default layout's, `buttonsClassic` the classic
        // one's (Ajustes › Preferências); the guide shows only the active one.
        buttons: {
          title: 'Botão flutuante',
          body: 'O + dourado é onde você cria e organiza as práticas.',
          ai: 'Ele abre "Adicionar e organizar": "Criar a minha" monta uma prática do zero e "Escolher sugerida" adota uma do catálogo. Embaixo ficam as suas práticas: toque numa pra editar, arraste pela alça pra mudar a ordem, e as arquivadas ficam no fim da lista. O calendário não tem botão flutuante: ele abre quando você toca na data, no topo.',
        },
        buttonsClassic: {
          title: 'Botões flutuantes',
          body: 'O dourado abre todas as práticas; o de cima, o calendário.',
          ai: 'Em Todas as práticas aparecem também as que não são do dia, pra concluir; o + no topo de lá cria, adota do catálogo, edita, ordena e arquiva. A linha "Todas as práticas", no fim da lista, abre o mesmo lugar; num dia passado, registra naquele dia.',
        },
        quests: {
          title: 'Missões e metas',
          body: 'Os chips no topo mostram o progresso; toque pra abrir.',
          ai: 'Os botões "+ Missões" e "+ Metas" abrem os quadros completos. Só aparecem com os módulos Missões ou Metas ligados em Ajustes.',
        },
        week: {
          title: 'Minha Semana',
          body: 'O cartão da semana: as 3 grandes e o que precisa acontecer.',
          ai: 'Toque pra abrir a semana; vazia, ele convida a montar. Só aparece com o módulo Minha Semana ligado.',
        },
      },
    },
    coinsOfDayA11y: '{{count}} moedas neste dia',
    moodShortcut: {
      logA11y: 'Registrar o humor do dia',
      editA11y: 'Editar o humor do dia',
    },
    redemptions: {
      title: 'Resgates do dia',
      empty: 'Nenhum resgate neste dia.',
      addA11y: 'Resgatar uma recompensa neste dia',
    },
    allPracticesRow: {
      title: 'Todas as práticas',
      a11y: 'Abrir todas as práticas',
    },
    recantoCard: {
      eyebrow: 'Uma ideia do Recanto',
      cta: 'Abrir a ideia',
      a11y: 'Ideia do Recanto: {{title}}. Toque para abrir.',
    },
    laterPractices: {
      title: 'Criadas depois deste dia',
      caption: 'Dá pra registrar aqui; não contam pro dia fechado.',
    },
    completedBucket: {
      daily: 'Feitas hoje',
      weekly: 'Feitas nesta semana',
      all: 'Feitas hoje',
      day: 'Concluídas',
      // Legacy compat
      today: 'Feitas hoje',
      week: 'Feitas esta semana',
      recurring: 'Cadências em dia',
      empty: 'Nada registrado ainda. A primeira prática aparece aqui com o XP exato.',
      a11yExtra: 'Registrar de novo: {{title}}',
      a11yUndo: 'Desfazer {{title}} — devolve {{xp}} XP',
      a11yRow: '{{title}} — {{xp}} XP',
      a11yDayTotal: '{{xp}} XP no dia',
    },
    skippedBucket: {
      today: 'Puladas hoje',
      day: 'Puladas',
      rowMeta: 'Pulada · sem XP',
      resume: 'Retomar',
      a11yResume: 'Retomar {{title}} neste dia',
    },
    emptyPastDay: 'Nada em aberto neste dia.',
    daySeal: {
      // Tudo que estava marcado foi concluído — nada pulado.
      complete: {
        title: 'Dia completo.',
        body: 'Você fez tudo o que este dia pedia.',
      },
      // Parte feita, parte pulada: o dia foi decidido, não abandonado.
      cleared: {
        title: 'Dia fechado.',
        body: 'Fez ou pulou — nada ficou sem resposta.',
      },
      // Zero conclusões, só pulos. Reconhece a escolha, não parabeniza.
      settled: {
        title: 'Dia limpo.',
        body: 'Você olhou cada uma e decidiu deixar pra depois.',
      },
      // Nada caía neste dia. Nenhuma conquista a reivindicar.
      none: {
        day: 'Nada programado neste dia.',
        today: 'Nada programado pra hoje.',
      },
      trained: 'O que você treinou',
      a11yPillar: {
        one: '{{dimension}}: 1 prática',
        other: '{{dimension}}: {{count}} práticas',
      },
    },
    xpHero: {
      today: 'hoje',
      thatDay: 'neste dia',
    },
    views: {
      today: 'Hoje',
      all: 'Todas',
    },
    dayNav: {
      prev: 'Dia anterior',
      next: 'Próximo dia',
      today: 'Hoje',
      backToTodayA11y: 'Voltar para hoje',
      calendarA11y: 'Abrir o calendário',
    },
    dayCleared: {
      title: 'Dia fechado!',
      // Body variants — picked at random each time the celebration fires so
      // it doesn't read the same every day (see DayClearedCelebration).
      body: 'Cada prática de hoje foi um voto em quem você está se tornando.',
      body2: 'Dia fechado no capricho. É assim que se constrói.',
      body3: 'Mais um dia somando pra pessoa que você quer ser.',
      body4: 'Feito. Pequenos passos, todo dia — é o que muda tudo.',
      body5: 'Você apareceu hoje. É disso que a consistência é feita.',
      body6: 'Zerou o dia. Amanhã a gente continua a obra.',
      body7: 'Cada marca dessas é você honrando o que decidiu.',
      allSkippedTitle: 'Dia limpo.',
      allSkippedBody: 'Pular também é decidir. Amanhã tem mais.',
      allSkippedBody2: 'Descansar faz parte. O dia tá fechado.',
      allSkippedBody3: 'Nem todo dia é dia — e tá tudo bem.',
      statsDone: { one: '{{count}} prática feita', other: '{{count}} práticas feitas' },
      statsSkipped: { one: '{{count}} pulada', other: '{{count}} puladas' },
      statsXp: '+{{xp}} XP hoje',
      // Variantes retroativas — o usuário voltou pelas setas do topo e
      // fechou um dia PASSADO. `dateLabel` abre a linha de stats.
      statsXpDay: '+{{xp}} XP',
      retroBody: 'Voltou lá atrás e fechou. Nada fica pra trás.',
      retroBody2: 'Dia recuperado. O registro agora conta a história certa.',
      retroBody3: 'Fechado com atraso, mas fechado. Vale igual.',
      retroAllSkippedBody: 'Marcado como pulado. O dia está resolvido.',
      cta: 'Continuar',
    },
    ring: {
      toDo: { one: '{{count}} a fazer', other: '{{count}} a fazer' },
      allDone: 'Tudo feito! 🎉',
      subtitle: 'pra fechar o dia',
    },
    quests: {
      label: 'Quests ativas',
      empty: 'Nenhuma quest ativa.',
      browseCta: 'Explorar quests',
      browseChip: 'Missões',
      collapse: 'Recolher quests',
      expand: 'Expandir quests',
    },
    goals: {
      browseChip: 'Metas',
    },
    empty: {
      title: 'Tudo em dia.',
      body: 'Nada pendente agora. Adicione uma prática pra começar.',
      cta: 'Gerenciar práticas',
    },
    error: 'Algo deu errado ao carregar seus dados. Puxe pra tentar de novo.',
    manageCta: 'Gerenciar práticas',
    seeAllCta: 'Ver todas as práticas',
    clearDay: {
      cta: 'Fechar o dia',
      a11y: 'Fechar o dia e pular as práticas restantes',
      confirmTitle: 'Fechar o dia agora?',
      confirmTitleDay: 'Fechar {{date}}?',
      confirmBody: {
        one: '{{count}} prática fica pra depois — sem perder nada.',
        other: '{{count}} práticas ficam pra depois — sem perder nada.',
      },
      confirmOk: 'Fechar o dia',
    },
    actionErrors: {
      complete: 'Não foi possível concluir a prática',
      skip: 'Não foi possível pular',
      undo: 'Não foi possível desfazer',
      unskip: 'Não foi possível despular',
      unknown: 'Erro desconhecido.',
    },
    pullToRefresh: 'Puxe pra atualizar',
    swipe: {
      complete: 'Concluir',
      // Neutro em relação à data: a mesma pílula aparece em dias passados.
      skip: 'Pular',
      hint: 'Arraste direita pra concluir · esquerda pra pular',
    },
    notifOptIn: {
      title: 'Quer lembretes das suas práticas?',
      body: 'Um resumo de manhã e um toque à tarde. Nada além disso.',
      cta: 'Ativar lembretes',
      dismissA11y: 'Dispensar',
    },
  },

  tasks: {
    card: {
      holdHintA11y: 'Segure pra ver mais opções',
      completeA11y: 'Marcar {{title}} como feita',
    },
    new: 'Nova prática',
    edit: 'Editar prática',
    fields: {
      title: 'Título',
      titlePlaceholder: 'O que você quer fazer?',
      difficulty: 'Dificuldade',
      dimensions: 'Dimensões',
      dimensionsHint: 'Escolha até 3 dimensões que esta prática desenvolve.',
      schedule: 'Agendamento',
      target: 'Meta por período',
      targetHint: 'Quantas vezes por período esta prática conta pra sua meta.',
    },
    schedule: {
      daily: 'Diária',
      weekly: 'Semanal',
      monthly: 'Mensal',
      everyDay: 'Todo dia',
      weekDays: 'Dias selecionados',
      monthDay: 'Dia do mês',
    },
    actions: {
      complete: 'Concluir',
      skip: 'Pular hoje',
      unskip: 'Despular',
      logExtra: 'Registrar extra',
      undo: 'Desfazer',
      archive: 'Arquivar',
      unarchive: 'Desarquivar',
      delete: 'Excluir',
      confirmDelete: 'Excluir esta prática? Não dá pra desfazer.',
      confirmHighDifficulty: 'Esta é uma prática de {{stars}} estrelas. Marcar como concluída?',
    },
    actionSheet: {
      adjustStars: 'Ajustar estrelas',
      adjustStarsSub: 'Mude o peso só desta vez, por sub-área',
      skipToday: 'Pular hoje',
      /** Variante de dia passado — a folha também abre de um dia anterior. */
      skipDay: 'Pular em {{date}}',
      skipTodaySub: 'Esconde do dia sem concluir — sem perder nada',
      editTask: 'Editar prática',
      editTaskSub: 'Título, sub-áreas, frequência…',
    },
    completeSheet: {
      times: 'Quantas vezes',
      timesLessA11y: 'Uma vez a menos',
      timesMoreA11y: 'Uma vez a mais',
      totalStars: 'Estrelas totais',
      reset: 'Resetar',
      log: 'Registrar',
    },
    coinMultiplier: {
      explain: {
        double: 'Paga o dobro da Dedicação em moedas.',
        same: 'Paga em moedas o mesmo que rende de Dedicação.',
        half: 'Paga em moedas metade do que rende de Dedicação.',
        none: 'Não rende moedas. A Dedicação conta do mesmo jeito.',
      },
      badge: {
        none: 'nada',
        half: '½',
        double: '2×',
      },
      label: 'Moedas',
      hint: 'As estrelas dão a Dedicação. Aqui você decide quantas moedas ela rende.',
      none: 'Nada',
      half: 'Metade',
      same: 'Igual',
      double: 'Dobro',
    },
    subPicker: {
      fewerStarsA11y: 'Uma estrela a menos em {{sub}}',
      moreStarsA11y: 'Mais uma estrela em {{sub}}',
      starsScale: 'Dedicação por sub-área, a cada vez que você marca:',
      starsHelp: 'As estrelas dizem o quanto a prática puxa de você em cada sub-área: 1★ é leve, 5★ é puxado. Cada estrela vale 10 de Dedicação.',
      countSubs: {
        other: '{{count}} sub-áreas',
        one: '{{count}} sub-área',
      },
      pickAtLeastOne: 'Nenhuma sub-área escolhida ainda.',
      total: 'no total',
      noArea: 'Sem área',
      coinsOnly: 'Só moedas',
      coinsOnlyHeader: 'Sem área · {{stars}}★ em moedas',
      coinsOnlyHelp: 'Sem área: escolha "Só moedas". A prática rende só moedas (10 por estrela, vezes o multiplicador) e nenhuma Dedicação, então não mexe no hexágono.',
    },
    difficultyLabel: {
      1: 'Trivial',
      2: 'Fácil',
      3: 'Constante',
      4: 'Difícil',
      5: 'Heroica',
    },
    history: {
      title: 'Histórico',
      empty: 'Nenhum histórico ainda',
      tapToLog: 'Toque em um dia passado pra registrar uma conclusão retroativa.',
      logFor: 'Registrar em {{date}}',
      removeEntry: 'Remover este registro?',
    },
  },

  firstLaunchUpdate: {
    preparing: 'Preparando a versão mais nova do Perceva…',
  },
  minVersion: {
    title: 'Hora de atualizar o Perceva',
    body: 'Esta versão do app saiu de uso. Baixe a nova pra continuar: seus dados ficam guardados na sua conta.',
    cta: 'Abrir a Play Store',
    ctaIos: 'Abrir a App Store',
  },
  allPractices: {
    title: 'Todas as práticas',
    eyebrow: 'PRÁTICAS',
    lead: 'Semanais e mensais aqui em cima; as diárias, no bloco Diárias.',
    loggingFor: 'Registrando em {{date}}',
    dailies: 'Diárias',
    emptyTitle: 'Nenhuma prática ainda',
    emptyBody: 'Toque no + pra criar uma prática ou escolher uma sugerida.',
    emptyCta: 'Criar prática',
  },
  tasksHub: {
    title: 'Adicionar e organizar',
    calendarA11y: 'Abrir o calendário',
    /** The screen's guide (its (i)) — ManagePracticesGuide,
     *  docs/informativo-de-tela.md. `items` follow
     *  MANAGE_PRACTICES_GUIDE_ITEMS: title + body on the sheet, `ai` only in
     *  the AI prompt. No personal data here. */
    help: {
      title: 'Como adicionar e organizar',
      a11y: 'Como usar esta tela',
      screenName: 'Adicionar e organizar (as minhas práticas)',
      purpose: 'É onde eu crio, adoto do catálogo, edito, ordeno e arquivo as minhas práticas.',
      examples: 'das minhas próprias práticas',
      listLabel: 'Na lista',
      tryIt: 'Experimente nestas práticas',
      screenLabel: 'Na tela',
      sampleA: 'Beber 2 L de água',
      sampleB: 'Meditar 10 minutos',
      sampleC: 'Ligar pra um amigo',
      sampleArchived: 'Treino de força',
      demoEdit: 'Aqui abriria a edição: nome, ícone, áreas, estrelas e frequência.',
      demoReorder: 'Nova ordem! Na tela, é só arrastar pela alça. A tela Hoje segue essa ordem.',
      demoPeriodic: 'Caiu em Periódicas. Na tela, viria a pergunta: quais dias ou quantas vezes.',
      demoDaily: 'Caiu em Diárias: agora ela aparece todo dia em Hoje.',
      items: {
        edit: {
          title: 'Toque na prática',
          body: 'Abre a edição.',
          ai: 'Na edição dá pra mudar nome, ícone, as áreas que ela treina com as estrelas de cada uma, a frequência e as moedas. É lá também que se arquiva.',
        },
        drag: {
          title: 'Arraste pela alça',
          body: 'As três linhas à direita mudam a ordem.',
          ai: 'Só a alça arrasta: tocar no resto da linha edita, e deslizar rola a lista. A tela Hoje mostra as práticas nessa mesma ordem.',
        },
        regroup: {
          title: 'Solte no outro grupo',
          body: 'Muda quando a prática acontece.',
          ai: 'Soltar em Diárias deixa a prática todo dia, na hora. Soltar em Periódicas abre a pergunta: quais dias da semana, quantas vezes por semana ou por mês. Cancelar devolve a prática pro lugar.',
        },
        create: {
          title: 'Criar a minha',
          body: 'Uma prática do zero, do seu jeito.',
          ai: 'O formulário pede nome, ícone, as áreas que ela treina com as estrelas de cada uma e a frequência. Também dá pra criar uma prática só de moedas, sem área.',
        },
        suggested: {
          title: 'Escolher sugerida',
          body: 'O catálogo, por área. As do catálogo não contam no limite grátis.',
          ai: 'No catálogo, o + adiciona a sugestão como está, depois de escolher a frequência. Tocar na sugestão abre o formulário pra ajustar antes: aí ela vira sua e conta no limite. Os chips filtram por área, e "Suas práticas" volta pra lista.',
        },
        groups: {
          title: 'Diárias e Periódicas',
          body: 'Diárias aparecem todo dia em Hoje; Periódicas, nos dias combinados.',
          ai: 'Periódicas são as de dias da semana marcados, de algumas vezes por semana ou por mês. Tocar no cabeçalho recolhe ou abre o grupo. Puxar a lista pra baixo atualiza.',
        },
        search: {
          title: 'Buscar',
          body: 'A lupa procura pelo nome, na lista ou no catálogo.',
          ai: 'No catálogo, a busca olha também a descrição. O X fecha a busca e limpa o texto.',
        },
        calendar: {
          title: 'Calendário',
          body: 'Abre o histórico do que você fez, dia a dia.',
          ai: 'O calendário abre na frente Rotina: cada dia mostra o quanto você treinou, e tocar num dia mostra o que foi feito, com a opção de registrar o que você esqueceu.',
        },
        archived: {
          title: 'Arquivadas',
          body: 'No fim da lista. Toque pra ver e restaurar.',
          ai: 'Arquiva-se pela edição da prática: ela sai de Hoje, mas o histórico fica. Restaurar traz de volta. A lixeira apaga pra sempre só a prática que nunca foi concluída nem está numa missão; com histórico, arquivar é a saída.',
        },
        limit: {
          title: 'Plano gratuito',
          body: 'Até 10 práticas criadas por você. As do catálogo são ilimitadas.',
          ai: 'Perto do limite, um contador (8/10) aparece em Criar a minha. Arquivar libera vaga; restaurar uma arquivada volta a contar. O Premium tira o limite.',
        },
      },
    },
    doors: {
      create: 'Criar a minha',
      createDesc: 'Nome, o que treina e com que frequência.',
      suggested: 'Escolher sugerida',
      suggestedDesc: '{{count}} no catálogo, por área.',
      back: 'Suas práticas',
    },
    tabs: {
      mine: 'Minhas',
      suggested: 'Sugeridas',
    },
    search: {
      open: 'Buscar',
      close: 'Fechar busca',
      placeholderMine: 'Buscar nas suas práticas…',
      placeholderCatalog: 'Buscar no catálogo…',
    },
    buckets: {
      daily: 'Diárias',
      dailyDesc: 'Todo dia, na tela Hoje',
      periodic: 'Periódicas',
      periodicDesc: 'Dias marcados, algumas vezes por semana ou por mês',
    },
    bucketEmpty: 'Nenhuma prática aqui. Arraste uma pra cá pela alça.',
    customChip: 'PRÓPRIA',
    row: {
      editA11y: 'Editar {{title}}',
      // Ações de leitor de tela — a alça é só toque, então subir/descer/
      // trocar de grupo existem como ações na própria linha.
      a11yMoveUp: 'Mover pra cima',
      a11yMoveDown: 'Mover pra baixo',
      a11ySwitchGroup: 'Trocar de grupo',
    },
    periodicity: {
      eyebrow: 'Quando acontece',
      save: 'Salvar',
      saveFail: 'Não consegui mudar quando ela acontece',
    },
    archived: {
      section: 'Arquivadas',
      restore: 'Restaurar',
      restoreA11y: 'Restaurar {{title}}',
      restoreFail: 'Não consegui restaurar',
      deleteA11y: 'Apagar {{title}} pra sempre',
      deleteConfirmTitle: 'Apagar "{{title}}" pra sempre?',
      deleteConfirmBody:
        'A prática e o histórico dela somem do app e do calendário, sem volta. O XP e as moedas que ela já rendeu continuam com você.',
      deleteOk: 'Apagar',
      deleteFail: 'Não consegui apagar',
      deleteBlockedHistory: 'Essa prática já tem conclusões registradas — só dá pra arquivar.',
      deleteBlockedQuest: 'Essa prática está ligada a uma missão — só dá pra arquivar.',
    },
    adopt: {
      adoptA11y: 'Adotar {{title}}',
      added: 'Adicionada',
    },
    suggested: {
      hint: 'Toque numa sugestão pra ajustar do seu jeito antes de adicionar — ou no + pra usar como está.',
      premiumHint: '{{count}}/{{limit}} práticas criadas por você no plano gratuito · as do catálogo são ilimitadas',
      allDims: 'Todas',
      customizeA11y: 'Ajustar {{title}} antes de adicionar',
    },
    empty: {
      noMatchesTitle: 'Nada encontrado',
      noMatchesBody: 'Nada corresponde a "{{query}}".',
      noMatchesCatalog: 'Nada no catálogo corresponde a "{{query}}".',
      noTasksTitle: 'Sem práticas ainda',
      noTasksBody: 'Crie a sua ou escolha uma sugerida, aqui em cima.',
      cta: 'Nova prática',
    },
    errors: {
      couldNotAdoptTitle: 'Não consegui adotar',
      unknown: 'Erro desconhecido.',
    },
  },

  rewardsHub: {
    title: 'Gerenciar recompensas',
    calendarA11y: 'Abrir o calendário',
    doors: {
      create: 'Criar a minha',
      createDesc: 'Nome, preço em moedas e categoria.',
      suggested: 'Escolher sugerida',
      suggestedDesc: '{{count}} no catálogo, por categoria.',
      back: 'Suas recompensas',
    },
    /** The screen's guide (its (i)) — ManageRewardsGuide,
     *  docs/informativo-de-tela.md. `items` follow
     *  MANAGE_REWARDS_GUIDE_ITEMS: title + body on the sheet, `ai` only in
     *  the AI prompt. No personal data here. */
    help: {
      title: 'Como gerenciar recompensas',
      a11y: 'Como usar esta tela',
      screenName: 'Gerenciar recompensas',
      purpose: 'É onde eu crio, adoto do catálogo, edito, ordeno e arquivo as recompensas da minha loja.',
      examples: 'das minhas próprias recompensas',
      listLabel: 'Na lista',
      tryIt: 'Experimente nestas recompensas',
      screenLabel: 'Na tela',
      sampleA: 'Café especial',
      sampleB: 'Episódio de série',
      sampleC: 'Jantar fora',
      sampleArchived: 'Pizza no sábado',
      demoEdit: 'Aqui abriria a edição: nome, preço, ícone, categoria e compra única.',
      demoReorder: 'Nova ordem! Na tela, é só arrastar pela alça. Na Loja, Disponíveis agora segue essa ordem.',
      items: {
        edit: {
          title: 'Toque na recompensa',
          body: 'Abre a edição.',
          ai: 'Na edição dá pra mudar nome, preço em moedas, ícone, categoria e se é compra única. É lá também que se arquiva.',
        },
        drag: {
          title: 'Arraste pela alça',
          body: 'As três linhas à direita mudam a ordem.',
          ai: 'Só a alça arrasta: tocar no resto da linha edita, e deslizar rola a lista. Na Loja, Disponíveis agora segue essa ordem; Quase lá e Grandes metas se ordenam pela distância do preço.',
        },
        create: {
          title: 'Criar a minha',
          body: 'Uma recompensa do zero, com o preço que você decidir.',
          ai: 'O formulário pede nome, preço em moedas, ícone e categoria (Indulgência, Bem ou Experiência). Uma compra única sai da Loja depois do primeiro resgate.',
        },
        suggested: {
          title: 'Escolher sugerida',
          body: 'O catálogo, por categoria.',
          ai: 'No catálogo, o + adiciona a sugestão como está; tocar nela abre o formulário pra ajustar antes. Os chips filtram por categoria, e "Suas recompensas" volta pra lista.',
        },
        search: {
          title: 'Buscar',
          body: 'A lupa procura pelo nome, na lista ou no catálogo.',
          ai: 'No catálogo, a busca olha também a descrição. O X fecha a busca e limpa o texto.',
        },
        calendar: {
          title: 'Calendário',
          body: 'Abre os seus resgates, dia a dia.',
          ai: 'O calendário abre na frente Vault: tocar num dia lista os resgates, com Desfazer (as moedas voltam) e "Resgatar neste dia" pra lançar um que passou. A visão Lista mostra todos em sequência.',
        },
        archived: {
          title: 'Arquivadas',
          body: 'No fim da lista. Toque pra ver e restaurar.',
          ai: 'Arquiva-se pela edição ou segurando a recompensa na Loja: ela sai da Loja e o histórico fica. Restaurar traz de volta. A lixeira apaga pra sempre só a recompensa que nunca foi resgatada; com resgate, arquivar é a saída.',
        },
        limit: {
          title: 'Plano gratuito',
          body: 'Até 5 recompensas ativas.',
          ai: 'As adotadas do catálogo também contam. Perto do limite, um contador (4/5) aparece em Criar a minha. Arquivar libera vaga; restaurar volta a contar. O Premium tira o limite.',
        },
      },
    },
    tabs: {
      mine: 'Minhas',
      suggested: 'Sugeridas',
    },
    search: {
      open: 'Buscar',
      close: 'Fechar busca',
      placeholderMine: 'Buscar nas suas recompensas…',
      placeholderCatalog: 'Buscar no catálogo…',
    },
    customChip: 'PRÓPRIA',
    // Mesmo nome do formulário ("Compra única") — "ÚNICA" sozinha lia como
    // "exclusiva".
    oneShotChip: 'COMPRA ÚNICA',
    // Compra única já comprada: some da Loja, continua aqui pra editar.
    boughtChip: 'COMPRADA',
    row: {
      editA11y: 'Editar {{title}}',
      // Ações de leitor de tela — a alça é só toque, então subir/descer
      // existem como ações na própria linha.
      a11yMoveUp: 'Mover pra cima',
      a11yMoveDown: 'Mover pra baixo',
      // Os chips são só visuais; isto vai no valor falado da linha.
      a11yOneShot: 'compra única',
      a11yBought: 'já comprada',
    },
    archived: {
      section: 'Arquivadas',
      restore: 'Restaurar',
      restoreA11y: 'Restaurar {{title}}',
      restoreFail: 'Não consegui restaurar',
      deleteA11y: 'Apagar {{title}} pra sempre',
      deleteConfirmTitle: 'Apagar "{{title}}" pra sempre?',
      deleteConfirmBody:
        'Vai sumir do app sem volta. Só dá pra apagar recompensas sem histórico de compra.',
      deleteOk: 'Apagar',
      deleteFail: 'Não consegui apagar',
      deleteBlockedRedemptions: 'Você já comprou essa recompensa antes — só dá pra arquivar.',
    },
    adopt: {
      adoptA11y: 'Adicionar {{title}}',
      added: 'Adicionada',
    },
    suggested: {
      hint: 'Toque numa sugestão pra ajustar do seu jeito antes de adicionar — ou no + pra usar como está.',
      premiumHint: '{{count}}/{{limit}} recompensas ativas no plano gratuito · Premium libera ilimitadas',
      allCategories: 'Todas',
      customizeA11y: 'Ajustar {{title}} antes de adicionar',
    },
    empty: {
      noMatchesTitle: 'Nada encontrado',
      noMatchesBody: 'Nada corresponde a "{{query}}".',
      noMatchesCatalog: 'Nada no catálogo corresponde a "{{query}}".',
      noRewardsTitle: 'Sem recompensas ainda',
      noRewardsBody: 'Crie a sua ou escolha uma sugerida, aqui em cima.',
      cta: 'Nova recompensa',
    },
    errors: {
      couldNotAdoptTitle: 'Não consegui adicionar',
      unknown: 'Erro desconhecido.',
    },
  },

  rewards: {
    pages: {
      mine: 'Minhas',
      partners: 'Parcerias',
    },
    /** Um bloco por parceria na aba Parcerias (components/PartnerCouponGrid). */
    partnerSection: 'Parceria · {{partner}}',
    partnerAbout: 'Sobre a parceria',
    /** O código do Premium da parceria, pra quem ainda não assina. */
    partnerPremiumTitle: '{{pct}}% no 1º ano do Premium anual',
    partnerPremiumBody: 'Use o código {{code}} na tela do Premium.',
    /** The tab's guide (its (i)) — RewardsGuide, docs/informativo-de-tela.md.
     *  `items` follow REWARDS_GUIDE_ITEMS: title + body on the sheet, `ai`
     *  only in the AI prompt. No personal data here. */
    help: {
      title: 'Como usar as Recompensas',
      a11y: 'Como usar as Recompensas',
      screenName: 'Recompensas',
      purpose: 'É a minha loja: eu gasto as moedas que ganho nas práticas em recompensas que eu mesmo defino.',
      examples: 'das minhas próprias recompensas',
      cardLabel: 'Nas recompensas',
      tryIt: 'Experimente nestas recompensas',
      screenLabel: 'Na tela',
      menuLabel: 'O menu da recompensa',
      sampleA: 'Café especial',
      sampleB: 'Jantar fora',
      demoRedeem: 'Aqui abriria a confirmação: quantidade, total e Resgatar. As moedas sairiam na hora.',
      demoTrack: 'Mirada! Ela foi pro topo como a sua meta; o X para de mirar.',
      items: {
        redeem: {
          title: 'Resgatar',
          body: 'O botão dourado aparece quando o saldo paga. Resgatar já conta como usado.',
          ai: 'Tocar em Resgatar abre a confirmação: escolha a quantidade (até 50; nas de uma vez só, uma) e confirme. As moedas saem na hora e o resgate fica registrado no dia; a comemoração tem "Desfazer". Não existe guardar pra usar depois.',
        },
        hold: {
          title: 'Segure',
          body: 'Abre o menu: resgatar quantidade, editar ou arquivar.',
          ai: 'Resgatar quantidade abre a mesma confirmação, pra várias de uma vez. Arquivar tira a recompensa da loja sem apagar o histórico; dá pra restaurar em Gerenciar.',
        },
        track: {
          title: 'Mirar',
          body: 'Nas que ainda faltam moedas, Mirar fixa a recompensa como meta no topo.',
          ai: 'Só uma meta por vez: mirar outra troca a atual. O cartão da meta mostra quanto falta; tocar nele troca a meta, o X para de mirar e o Resgatar aparece quando o saldo chega.',
        },
        partners: {
          title: 'Minhas e Parcerias',
          body: 'Minhas é a sua loja. Parcerias guarda os cupons de marcas parceiras, como a Paker Health.',
          ai: 'Em Parcerias, Resgatar entrega o código do cupom, que vale no site da marca; ele fica no card, com o botão Copiar. Um resgate por cupom, sem gastar moedas. O cupom maior é dos assinantes Premium, e quem ainda não assina vê ali o código de desconto do Premium anual. "Sobre a parceria" abre a tela da marca, com o material do Recanto e uma prática opcional pra lembrar todo dia.',
        },
        balance: {
          title: 'Saldo',
          body: 'As moedas que você tem. Práticas somam; resgates descontam.',
          ai: 'Puxar a tela pra baixo atualiza o saldo e a loja.',
        },
        chips: {
          title: 'Categorias',
          body: 'Indulgência, Bem e Experiência filtram a loja. Dá pra marcar mais de uma.',
          ai: 'Nenhuma marcada mostra tudo. O filtro nunca esconde a meta.',
        },
        sections: {
          title: 'Seções',
          body: 'Disponíveis agora, Quase lá e Grandes metas.',
          ai: 'Disponíveis agora são as que o saldo paga, na ordem que você define em Gerenciar. Quase lá são as que faltam até 30% do preço. Grandes metas são o resto, das mais caras pras mais baratas.',
        },
        undo: {
          title: 'Desfazer depois',
          body: 'Passou da comemoração? Desfaça no calendário.',
          ai: 'No calendário, na frente Vault, e no cartão "Resgates do dia" das Práticas, toque na seta do resgate. O calendário abre pelo ícone no topo de Gerenciar. Desfazer devolve o que foi pago.',
        },
        buttons: {
          title: 'Botão flutuante',
          body: 'O + dourado abre Gerenciar: criar a sua, escolher uma sugerida, editar e ordenar.',
          ai: 'Em Gerenciar também ficam as arquivadas e, no topo, ao lado da busca, o calendário, que abre na frente Vault com os seus resgates.',
        },
      },
    },
    title: 'Recompensas',
    new: 'Nova recompensa',
    edit: 'Editar recompensa',
    fields: {
      title: 'Título',
      titlePlaceholder: 'O que você quer ganhar?',
      cost: 'Custo (moedas)',
      icon: 'Ícone',
      category: 'Categoria',
    },
    categories: {
      indulgence: 'Indulgência',
      good: 'Bem',
      experience: 'Experiência',
    },
    actions: {
      redeem: 'Resgatar',
      confirmRedeem: 'Gastar {{cost}} moedas em "{{title}}"?',
      archive: 'Arquivar',
      unarchive: 'Desarquivar',
      delete: 'Excluir',
      confirmDelete: 'Excluir esta recompensa?',
    },
    insufficient: 'Moedas insuficientes. Faltam {{short}}.',
    coins: { one: '{{count}} moeda', other: '{{count}} moedas' },
    // Resgates — o livro-razão. Resgatar = usar na hora; o Banco acabou.
    history: {
      title: 'Resgates',
      emptyTitle: 'Nenhum resgate ainda',
      emptySub: 'Cada recompensa que você resgata na Loja aparece aqui.',
      lead: 'Segure um resgate pra desfazer. Pra lançar num dia que passou, use o calendário.',
      rowHint: 'Segure pra desfazer.',
    },
    vault: {
      eyebrow: 'RECOMPENSAS',
      heroTitle: 'Sua colheita',
      heroEyebrow: 'SUA COLHEITA',
      heroStatusIdle: 'Continue treinando pra abrir cofres maiores',
      heroStatusReady: '{{title}} é seu!',
      sections: {
        available: 'Disponíveis agora',
        almost: 'Quase lá',
        big: 'Grandes metas',
      },
      itemsCount: { one: '{{count}} item', other: '{{count}} itens' },
      tracked: {
        eyebrow: 'SUA META',
        progress: '{{coins}} / {{cost}}',
        remaining: 'faltam {{deficit}} · {{pct}}%',
      },
      status: {
        ready: 'Pronto',
        almost: 'Quase',
        goal: 'Meta',
      },
      cta: {
        buy: 'Resgatar',
        track: 'Mirar',
      },
      remaining: 'faltam {{deficit}}',
      trackCtaTitle: 'Mirar uma recompensa',
      trackCtaSub: 'Fixe uma pra acompanhar o progresso de perto.',
      emptyTitle: 'Sua loja está vazia',
      emptyBody: 'Comece pelas sugestões ou crie uma recompensa sua.',
      seeSuggestions: 'Ver sugestões',
      createOwn: 'Criar a minha',
    },
    celebration: {
      eyebrow: 'RESGATADA',
      title: 'Resgatou "{{title}}"',
      titleN: 'Resgatou {{qty}}× "{{title}}"',
      enjoy: 'Aproveita!',
      undo: 'Desfazer',
    },
    buyConfirm: {
      qtyLabel: 'Quantidade',
      total: 'Total',
      confirm: 'Resgatar',
      cancel: 'Cancelar',
      deficit: 'Faltam {{deficit}} moedas',
    },
    historyActionSheet: {
      undo: 'Desfazer resgate',
      undoSub: 'Some do histórico e as moedas voltam',
    },
    undoConfirm: {
      eyebrow: 'DESFAZER RESGATE',
      refundLabel: 'Você recebe de volta',
      confirm: 'Desfazer',
      cancel: 'Manter',
      failTitle: 'Não consegui desfazer',
    },
    actionSheet: {
      edit: 'Editar recompensa',
      editSub: 'Mudar título, custo, ícone ou categoria',
      archive: 'Arquivar',
      archiveSub: 'Some da Loja. Dá pra restaurar em Gerenciar',
      buyQuantity: 'Resgatar quantidade',
      buyQuantitySub: 'Escolha quantas pra resgatar de uma vez',
    },
  },

  dimensionScreen: {
    topTitle: 'Dimensão',
    eyebrow: 'DIMENSÃO',
    yourLevel: 'Seu nível',
    xpTotal: '{{xp}} XP no total',
    twoFaces: 'DUAS FACES',
    unknown: 'Dimensão desconhecida.',
    unknownSub: 'Sub desconhecido.',
  },

  historyScreen: {
    eyebrow: 'HISTÓRICO',
    title: 'Sua trilha',
    statDone: 'Feitas',
    statSkipped: 'Puladas',
    errUndo: 'Não foi possível desfazer',
    errLog: 'Não foi possível registrar',
    errSkip: 'Não foi possível pular',
    errUnskip: 'Não foi possível retomar',
  },

  calendar: {
    eyebrow: 'CALENDÁRIO',
    fronts: {
      rotina: 'Rotina',
      humor: 'Humor',
      vault: 'Vault',
    },
    views: {
      list: 'Lista',
      month: 'Mês',
    },
    legend: {
      less: 'menos',
      more: 'mais',
      moodScale: '1 → 5',
      spent: 'moedas gastas',
    },
    scope: {
      xpIn: '{{xp}} XP em {{area}}',
    },
    summary: {
      rotina: '{{days}} dias ativos · {{xp}} XP',
      rotinaScoped: '{{days}} dias ativos · {{xp}} XP em {{area}}',
      humor: 'humor médio {{avg}}',
      humorEmpty: 'nenhum humor registrado',
      vault: '{{days}} dias · {{count}} resgates · {{coins}} moedas',
      filtered: 'filtrado',
      byDimension: 'Por dimensão',
      openBreakdown: 'Resumo do mês',
      patterns: 'Ver padrões',
      askClaude: 'Perguntar ao Claude sobre este período',
      // Carried in the link when the AI chip opens a new chat; the ISO dates
      // are what get_period_digest takes. No personal data — only the ask.
      claudePrompt:
        'Como foi meu período de {{from}} a {{to}} no Perceva? Leia o resumo desse período e me conte o que se destaca, com os números que encontrar.',
      longRangeHint: 'Trimestre e total continuam na aba Perfil.',
    },
    filter: {
      title: 'Filtrar',
      open: 'Filtrar dias',
      moods: 'Humor do dia',
      practices: 'Práticas',
      dims: 'Dimensões',
      subs: 'Subs',
      dimsAndSubs: 'Dimensões e subs',
      tags: 'Marcações do humor',
      searchPractices: 'Buscar prática',
      noPracticeMatch: 'Nenhuma prática com esse nome.',
      rewardUnknown: 'Recompensa selecionada',
      minXp: 'XP mínimo',
      minXpAny: 'sem piso',
      minXpValue: '{{xp}} XP ou mais',
      minXpValueScoped: '{{xp}} XP ou mais em {{area}}',
      rewards: 'Recompensas',
      withRedemption: 'Só dias com resgate',
      explain:
        'O filtro escolhe quais dias contam — em todas as frentes, visões e resumos. Prática, dimensão e sub também escolhem qual XP é somado. Os outros dias apagam, nunca somem.',
      clear: 'Limpar',
      apply: 'Aplicar',
      applyCount: 'Aplicar ({{count}})',
      emptyPractices: 'Nenhuma prática registrada neste período ainda.',
      practiceUnknown: 'Prática selecionada',
    },
    list: {
      empty: 'Nenhum dia bate com este filtro.',
      hint: 'Toque num dia para abri-lo no mês.',
      scopedHint: 'Contando só o XP em {{area}}.',
    },
    day: {
      practices: 'Práticas',
      practicesXp: 'Práticas · {{xp}} XP',
      mood: 'Humor',
      rewards: 'Recompensas',
      noRewards: 'Nenhum resgate neste dia.',
      redeemed: 'Resgatou: {{title}}',
      retroRedeem: 'Resgatar neste dia',
      undoRedeemA11y: 'Desfazer resgate de {{title}}',
      stillOpen: 'Ainda dava pra fazer',
      unfiltered: 'O retro-log ignora filtros de propósito.',
      loadFailed: 'Não deu pra carregar as práticas deste dia.',
      undoTitle: 'Desfazer esta conclusão?',
      undoBody: '{{title}} — você devolve {{xp}} XP e {{coins}} moedas.',
      undoConfirm: 'Desfazer',
      undoCancel: 'Manter',
    },
    peek: {
      redeem: 'Resgatar',
      logMood: 'Registrar',
      editMood: 'Editar',
      logMoodA11y: 'Registrar humor neste dia',
      editMoodA11y: 'Editar o humor deste dia',
      todayDate: 'Hoje · {{date}}',
      dayXp: '{{xp}} XP',
      outside: '+{{xp}} XP fora de {{area}} · {{practices}}',
      filteredOut: 'fora do filtro',
      practiceCount: { one: '{{count}} prática', other: '{{count}} práticas' },
      more: { one: 'e mais {{count}} prática', other: 'e mais {{count}} práticas' },
      moreRewards: { one: 'e mais {{count}} registro', other: 'e mais {{count}} registros' },
      emptyDay: 'Nenhuma prática neste dia.',
      emptyToday: 'Nada feito ainda hoje.',
      emptyScoped: 'Nada em {{area}} neste dia.',
      noMood: 'Sem check-in de humor neste dia.',
      noMoodToday: 'Ainda sem check-in de humor hoje.',
      noNote: 'Sem anotação.',
      spent: '−{{coins}} moedas',
      untitled: 'Prática removida',
      open: 'Abrir o dia completo',
      openHintDone: 'Rola até {{title}}, com desfazer e +1 em cada registro.',
      openHintPractices: 'Rola até as práticas do dia, pra registrar o que faltou.',
      openHintMood: 'Rola até o humor do dia, onde dá pra editar.',
      openHintRewards: 'Rola até as recompensas do dia.',
      a11yReps: { one: '{{count}} vez', other: '{{count}} vezes' },
      loading: 'Carregando o dia…',
      loadFailed: 'Não deu pra carregar este mês.',
    },
  },

  character: {
    title: 'Personagem',
    level: 'Nível',
    xp: 'XP',
    coins: 'Moedas',
    failedToLoad: 'Não deu pra carregar o seu retrato. Puxe a tela pra baixo pra tentar de novo.',
    sections: {
      stats: 'Estatísticas',
      pillars: 'Pilares',
      weights: 'Pesos',
      skills: 'Habilidades',
      profile: 'Perfil',
    },
    weights: {
      label: 'Peso',
      hint: 'O quanto este pilar importa pra você, de 1 a 5 estrelas.',
    },
    selfAssessment: {
      title: 'Autoavaliação',
      subtitle: 'Toque pra atualizar sua percepção.',
      cta: 'Atualizar auto-avaliação',
      lastUpdated: 'Atualizado {{when}}',
    },
    questionnaire: {
      cta: 'Fazer questionário',
      lastTaken: 'Última {{when}}',
      never: 'Nunca feito',
      due: 'Hora de fazer',
    },
  },

  dimensions: {
    health: {
      label: 'Saúde',
      tagline: 'Seu corpo é o veículo.',
      description:
        'A base: sono + nutrição. Recuperação e combustível sustentam todas as outras dimensões. Sem isso, o resto desmorona.',
      examples: [
        'Dormir 7+ horas',
        'Beber 2L de água',
        'Refeição de verdade (sem porcaria)',
        'Sem telas 1h antes de dormir',
      ],
    },
    body: {
      label: 'Corpo',
      tagline: 'Conquistado, não dado.',
      description:
        'Força + mobilidade. Cardio, treino, esporte, alongamento. A prova visível de consistência ao longo do tempo.',
      examples: [
        '20 flexões',
        'Correr 5km',
        'Escalar / esporte / arte marcial',
        'Mobilidade 10 min',
      ],
    },
    mind: {
      label: 'Mente',
      tagline: 'Afie a lâmina.',
      description:
        'Aprender + contemplar. Leitura, foco profundo, estudo, meditação, journaling. O que você acumula aqui multiplica tudo que você consegue fazer no resto.',
      examples: [
        'Ler por 20 minutos',
        'Meditar 10 min',
        'Estudar ou fazer um curso',
        '90 min de foco profundo',
      ],
    },
    wealth: {
      label: 'Prosperidade',
      tagline: 'O você do futuro precisa disso.',
      description:
        'Dinheiro + carreira. Ganhar, poupar, investir, entregar. Pequenas repetições aqui valem muito mais que grandes movimentos esporádicos.',
      examples: [
        'Anotar gastos do dia',
        'Revisar o orçamento',
        'Poupar / investir um valor fixo',
        '90 min num projeto pessoal',
      ],
    },
    bonds: {
      label: 'Vínculos',
      tagline: 'Não jogue sozinho.',
      description:
        'Amigos, família + romance. Investimento de longo prazo de maior retorno. Fácil de pular; caro de pular por anos.',
      examples: [
        'Ligar / mandar mensagem pra família',
        'Almoçar com um amigo',
        'Tempo de qualidade com o(a) parceiro(a)',
        'Aparecer num encontro',
      ],
    },
    craft: {
      label: 'Ofício',
      tagline: 'Faça algo.',
      description:
        'Lazer + construir. Hobbies, trabalho criativo, projetos pessoais. A dimensão que faz o resto da grind valer a pena.',
      examples: [
        'Hobby por 30 min',
        'Entregar algo num projeto pessoal',
        'Praticar um instrumento',
        'Terminar uma peça criativa',
      ],
    },
  },

  // Each sub carries 5 strings:
  //   summary    — 1-line headline, always visible
  //   definition — full paragraph, what does this domain cover
  //   low        — day-to-day at 0-1 (concrete signs, no judgment)
  //   mid        — day-to-day at 2-3 (honestly mediocre, ambiguous)
  //   high       — day-to-day at 4-5 (concrete signs of flourishing)
  subs: {
    sleep: {
      label: 'Sono',
      summary: 'Quantidade, consistência e qualidade do descanso.',
      definition:
        'Como você dorme — quantidade, consistência e qualidade do descanso. É o pré-requisito biológico de tudo o resto: foco, humor, capacidade física, controle de impulso. Cobre tanto comportamento (horários, ambiente) quanto resultado (acordar restaurado).',
      low: 'Você dorme menos de 6h na maioria das noites, ou em horários muito irregulares. Acordar é luta. Cafeína sustenta o dia. Tarde é queda; à noite, segundo fôlego falso. Apneia, ronco ou ansiedade noturna fazem parte da paisagem.',
      mid: 'Você dorme 6-7h por noite, com algumas noites melhores. Funciona, mas não floresce. Algumas manhãs descansado, outras não — geralmente puxando do que você fez na véspera. Você nota quando a noite foi ruim, mas nem sempre o que causou.',
      high: 'Você dorme 7-9h consistentemente, com horários estáveis (variação <30 min). Acorda antes do despertador, restaurado. Sono é negociado como prioridade — telas longe, horários firmes. Sustenta foco e humor o dia inteiro sem precisar de muleta.',
    },
    nutrition: {
      label: 'Nutrição',
      summary: 'Como você come e a relação com comida.',
      definition:
        'O que você coloca no corpo, em que frequência, e a paz que você tem em torno disso. Cobre densidade nutricional (proteína, vegetais, hidratação), regularidade das refeições e a relação psicológica — sem culpa, sem obsessão, sem compulsão.',
      low: 'Refeições são caóticas: pula, repõe com fast food, decide no impulso. A maioria do que come é ultra-processado, açucarado ou líquido. A relação com comida tem culpa, ansiedade ou compulsão. Energia oscila com o estômago — pico-queda-pico.',
      mid: 'Você come razoavelmente bem na maioria dos dias, mas tem furos — fim de semana, viagem, dia estressado. Sabe o que seria melhor, nem sempre faz. Nem sempre se sente leve depois das refeições. Hidratação é instável.',
      high: 'Refeições reais, regulares, com proteína de qualidade e vegetais. Hidratação consistente. Ultra-processado é raro, não vergonhoso. A relação com comida é leve — sem dieta agressiva, sem culpa, sem compulsão. Come com prazer, fica satisfeito, segue o dia.',
    },
    strength: {
      label: 'Força',
      summary: 'Capacidade física pra carregar a vida.',
      definition:
        'Quão forte e capaz seu corpo é no dia a dia — pra esforço, esporte, autonomia. Cobre frequência de treino, qualidade do esforço (sair da zona de conforto), capacidade funcional (subir escada, carregar peso) e progresso visível ao longo do tempo.',
      low: 'Atividade física é rara ou ausente. Subir alguns lances de escada cansa. Carregar sacolas pesadas dói no dia seguinte. Esportes, brincadeiras com criança ou tarefas físicas exigem desproporcionalmente de você. Não há rotina nem progresso.',
      mid: 'Você treina 1-2x por semana, ou faz cardio leve regularmente. Suporta o dia a dia razoavelmente bem, mas não se sente forte. Algumas semanas saem inteiras sem treino. Não tem progresso medível em peso, reps ou volume.',
      high: 'Treino de força ou esporte intenso 3+ vezes por semana, com forma boa e progressão. Corpo se sente capaz: você confia em movimentos, não evita esforço, recupera rápido. Mais forte hoje do que era 6 meses atrás — em peso, reps ou volume — e tem evidência concreta disso.',
    },
    dexterity: {
      label: 'Mobilidade',
      summary: 'Amplitude de movimento, coordenação e equilíbrio.',
      definition:
        'Como o corpo se move — amplitude, controle, equilíbrio. Vai do básico (alongar, postura) a habilidades motoras (esporte de raquete, dança, escalada). É o que te mantém ágil e fluido com o passar dos anos, ou rígido e travado.',
      low: 'Movimentos amplos doem ou são impossíveis. Postura é ruim, costas ou pescoço cobram. Você tropeça em coisas e não recupera bem. Evita esportes ou movimentos novos por medo de se machucar. Não pratica nada que exija coordenação.',
      mid: 'Você se move sem dor na maioria dos dias, mas tem áreas teimosas — quadril, ombro, cervical. Faz alongamento esporádico. Equilíbrio é ok, não treinado. Não sente progresso de amplitude ou controle ao longo dos meses.',
      high: 'Mobilidade trabalhada regularmente — yoga, alongamento, mobility work. Movimento é fluido e sem dor. Equilíbrio e coordenação são reais — você reage bem a tropeço, joga esporte, dança. Sente que tá mais móvel hoje do que era 6 meses atrás.',
    },
    learn: {
      label: 'Aprender',
      summary: 'Estudo intencional e profundidade do que você aprende.',
      definition:
        'Quanto e quão fundo você estuda, lê, investiga. Não é só consumo — é estudo intencional, aplicado, conectado. Cobre frequência, qualidade do engajamento (ativo vs passivo) e se o que você aprende encontra uso na sua vida ou trabalho.',
      low: 'Você raramente lê ou estudo intencionalmente. Começa coisas e não termina. O que consome é principalmente passivo — vídeos curtos, scroll, notícias. Distração toma o tempo que seria de aprofundar. Não sabe mais nada novo de relevante hoje vs 6 meses atrás.',
      mid: 'Você lê ou estuda em alguns dias da semana, mas inconsistente. Termina algumas coisas, abandona outras na metade. O aprendizado é mais consumo que aplicação — entra na cabeça, raramente sai pra um uso. Sabe um pouco mais hoje, mas tem dificuldade de citar exemplos concretos.',
      high: 'Estudo intencional na maioria dos dias da semana — leitura, curso, ou aprofundamento técnico. Aplica, ensina ou conecta o que aprende. Termina o que começa. Pode apontar coisas concretas que sabe hoje e não sabia 6 meses atrás. Curiosidade tem foco e disciplina.',
    },
    contemplate: {
      label: 'Contemplar',
      summary: 'Pausa, reflexão e capacidade de se ancorar.',
      definition:
        'O lado interno: meditação, journaling, pausa consciente, capacidade de ficar com o que aparece. Cobre prática regular, profundidade da prática e o resultado funcional — clareza emocional, capacidade de se ancorar no estresse, autoconhecimento.',
      low: 'Você raramente para. Cabeça acelerada o dia inteiro. Estresse te derruba; ansiedade ou ruminação tomam por períodos longos sem você conseguir sair. Não sabe nomear bem o que sente. Sempre tem uma "coisa mais importante" do que parar e olhar pra dentro.',
      mid: 'Você medita ou para algumas vezes por semana. Funciona quando faz. Em momentos de calma você se conhece bem; em momentos de estresse, perde o eixo com facilidade. Sabe que precisa praticar mais, não consegue manter consistência.',
      high: 'Prática contemplativa quase diária — meditação, journaling, pausa intencional. Em estresse, consegue se ancorar — observa em vez de reagir. Tem clareza sobre o que sente e o que importa, mesmo na vida acelerada. Profundidade da prática cresceu nos últimos 6 meses.',
    },
    money: {
      label: 'Dinheiro',
      summary: 'Saúde financeira e tranquilidade com dinheiro.',
      definition:
        'Como o dinheiro entra, sai e fica. Cobre comportamento (poupar, gastar com intenção), conhecimento (saber pra onde vai), resultado (colchão financeiro, ativos crescendo) e atrito (dívida cara, postergação por aversão ao tema).',
      low: 'Você não sabe pra onde vai seu dinheiro. Não sobra ao fim do mês, ou sobra por sorte. Tem dívida cara (cartão, cheque especial) que não sai. Postergações financeiras pesam: imposto, abrir conta investidor, renegociar. Dinheiro é fonte constante de ansiedade.',
      mid: 'Você fecha o mês no positivo na maioria das vezes, mas sem clareza fina. Tem alguma reserva, não suficiente. Sabe que deveria investir mais, não age sempre. Compras por impulso acontecem mas não dominam. Dinheiro pesa às vezes, não constantemente.',
      high: 'Você sabe pra onde vai cada faixa do dinheiro. Poupa 10%+ todo mês, sem sufoco. Ativos líquidos cresceram nos últimos 12 meses. Sem dívida cara. Decisões de gasto são intencionais. Dinheiro deixou de ser ansiedade — vira ferramenta.',
    },
    career: {
      label: 'Carreira',
      summary: 'Trabalho profundo, entrega e trajetória.',
      definition:
        'Como você trabalha e pra onde vai. Cobre frequência de deep work, qualidade do engajamento, sustentabilidade energética (sobra pra vida fora do trabalho), entrega concreta e sensação de trajetória — meu trabalho tá indo pra algum lugar?',
      low: 'Dia é tomado por reuniões inúteis, mensagens, interrupções. Quase não consegue blocos de deep work. Trabalha no automático ou só preenche expediente. Chega em casa zerado. Confronto necessário com chefe/cliente fica engavetado. Sente que tá rodando no lugar.',
      mid: 'Você consegue alguns blocos de foco por semana, e entrega coisas concretas — mas não em todos os dias. Energia sobra em alguns dias, em outros não. A trajetória faz algum sentido, mas tem momentos de "pra onde tô indo?". Confronto difícil é adiado às vezes.',
      high: 'Deep work na maioria dos dias da semana, em algo que importa. Toma decisões difíceis com clareza. Energia sobra pra vida fora do trabalho. Sua trajetória faz sentido — você consegue articular pra onde vai e por quê. Entrega concreta e regular.',
    },
    circle: {
      label: 'Amigos e Família',
      summary: 'Proximidade real com família e amigos.',
      definition:
        'Quão conectado você tá com as pessoas importantes — não no plano abstrato, mas no concreto. Cobre frequência de conversas significativas, iniciativa de buscar (não só esperar), presença real (sem celular, sem ensaiar resposta) e a sensação de que alguém te conhece de verdade.',
      low: 'Você se sente sozinho mesmo cercado de gente. Conversas são logística. Não toma iniciativa — espera convite. Quando tá com alguém querido, tá meio fora — celular, distração, mente em outro lugar. Conflitos não resolvidos pesam por dias.',
      mid: 'Você tem 1-2 pessoas próximas que conhece bem. Conversas significativas acontecem, mas raramente. Toma iniciativa às vezes. Presença é parcial — tá ali, não 100%. Algumas semanas vão sem contato real com alguém querido.',
      high: 'Conversas significativas semanais com família ou amigos. Você toma iniciativa de marcar e buscar. Presença real quando tá com alguém — sem celular, ouvindo de verdade. Você compartilha o que vive, não filtra. Tem gente que ligaria se você sumisse — e vice-versa.',
    },
    romance: {
      label: 'Romance',
      summary: 'Conexão romântica — parceria, intimidade, presença.',
      definition:
        'O lado romântico da vida — em parceria ou sozinho com intenção. Cobre frequência de momentos reais (parceria, encontros, intimidade), qualidade da presença, expressão honesta de desejo e necessidade, e satisfação geral com como esse domínio está hoje.',
      low: 'Vida romântica seca — sem parceria ativa, sem encontros, sem iniciativa de buscar. Em relação, conexão real é rara: distância, briga não resolvida, silêncio pra evitar conflito. Não expressa o que quer. Sente que algo importante tá ausente, não age.',
      mid: 'Você tem alguma vida romântica funcionando, mas tem áreas estagnadas. Em parceria: confortável, não vibrante. Solo: às vezes busca, às vezes desiste. Presença é parcial. Conflitos atrasam por dias. Satisfeito-mas-sem-energia descreve bem.',
      high: 'Vida romântica em um lugar bom — em parceria ou solteiro com intenção. Conexão real, regular, expressiva. Você expressa o que quer, ouve, presente. Carinho, desejo e segurança coexistem. Conflito é resolvido em horas, não dias.',
    },
    play: {
      label: 'Lazer',
      summary: 'Lazer real — recarrega, não consome.',
      definition:
        'Brincar, jogar, hobby — sem objetivo de produção. Cobre frequência de momentos de lazer real, presença durante (não checando rede social), permissão pra ser ruim em algo, e o efeito: termina mais leve ou mais cansado? Diferencia lazer ativo de consumo passivo.',
      low: 'Não sabe quando foi a última vez que brincou de verdade. Lazer virou rolar feed, séries de fundo, TV pra desligar. Termina mais cansado, não mais leve. Sente culpa por descansar quando "tem coisa pra fazer". Não experimenta nada novo.',
      mid: 'Você tem 1-2 hobbies, mas pratica esporadicamente. Lazer mistura ativo com passivo — algumas horas presentes, algumas escapando. Termina às vezes recarregado, às vezes só cansado. Culpa de descansar aparece de vez em quando.',
      high: 'Você tem hobby ativo na maioria das semanas. Presente quando faz — sem celular, sem fundo de trabalho. Permite-se ser ruim em algo só pelo gosto. Termina mais leve, recarregado. Alegria, leveza e curiosidade aparecem regularmente na rotina.',
    },
    build: {
      label: 'Construir',
      summary: 'Projeto pessoal — terminar e mostrar.',
      definition:
        'Sua vida de criador. Cobre tempo dedicado a projetos pessoais (criativo, técnico, manual), profundidade do trabalho (flow vs distração), capacidade de iterar com feedback e — o teste honesto — terminar e compartilhar, ou só acumular abandonados.',
      low: 'Você tem 5 projetos começados, nenhum terminado. Distração ou indecisão tira do que tava fazendo. Perfeccionismo trava na metade. Quando trabalha, não entra em flow — checa rede a cada 5 minutos. Não compartilha o que faz, ou faz raríssimas vezes.',
      mid: 'Você dedica algumas horas por semana a projetos pessoais. Termina alguns, abandona outros. Compartilha de vez em quando — quando o resultado fica bom o suficiente. Itera às vezes, defende-se outras. Tem coisas no portfólio, não tantas quanto gostaria.',
      high: 'Você dedica tempo regular a projetos. Flow é frequente, distração é controlada. Termina o que começa e compartilha. Itera sem ego — escuta feedback e melhora. Tem coisas concretas que existem por sua causa — pode apontar e mostrar.',
    },
  },

  subScoreLabels: {
    0: 'Ausente',
    1: 'Difícil',
    2: 'Abaixo',
    3: 'OK',
    4: 'Forte',
    5: 'Domínio',
  },

  profile: {
    title: 'Ajustes',
    sections: {
      account: 'Conta',
      preferences: 'Preferências',
      modules: 'Módulos',
      notifications: 'Notificações',
      data: 'Dados',
      tutorial: 'Tutorial',
      ai: 'Sua IA',
      about: 'Sobre',
    },
    aiRow: 'Conecte gratuitamente a sua IA',
    dayVoiceAi: 'Conte seu dia com IA',
    aiCredits: 'Créditos de IA',
    aiCreditsValue: '{{left}} de {{total}}',
    aiCreditsHint: 'Renovam no dia 1º. Cada envio do Conte seu dia gasta {{cost}}.',
    dayVoiceAiOnPlain: 'Ligada. Aparece no cartão de humor.',
    dayVoiceAiOff: 'Desligada. Nada do seu dia vai pra IA.',
    dayVoiceAiOffConfirm: 'Desligar a IA?',
    dayVoiceAiOffConfirmBody: 'O Conte seu dia e as observações da semana param até você aceitar de novo. As observações já escritas ficam até você apagar no Resumo da semana.',
    dayVoiceAiOffOk: 'Desligar',
    dayVoiceAiOffFail: 'Não deu pra desligar agora. Confira a internet e tente de novo.',
    modules: {
      missoes: 'Missões',
      missoesDesc:
        'Desafios com prazo: junte estrelas nas práticas e resgate a recompensa.',
      metas: 'Metas',
      metasDesc:
        'Objetivos com prazo, sem precisar atrelar às práticas do dia.',
      semana: 'Minha Semana',
      semanaDesc: 'A folha da semana: as 3 da semana + o que precisa acontecer.',
      skills: 'Habilidades',
      skillsDesc: 'Recordes pessoais com escada de medalhas, por área da vida.',
      vida: 'A vida que eu quero',
      vidaDesc: 'Sua vida dos sonhos em três coisas, no topo da Desejada.',
      conectividades: 'Conectividades',
      conectividadesDesc: 'Sono, exercício, passos e tempo de tela, lidos no seu celular. Grátis.',
      /** iPhone sem o Tempo de Uso no binário: só a saúde (moduleTextKey). */
      conectividadesDescIos: 'Sono, exercício e passos do app Saúde, lidos no seu celular. Grátis.',
      footnote: 'Desligar nunca apaga nada. Religou, voltou tudo.',
      premiumNote: 'Os módulos fazem parte do Premium, menos Conectividades, que é grátis. Toque num deles para conhecer.',
    },
    fields: {
      displayName: 'Nome de exibição',
      email: 'Email',
      avatar: 'Avatar',
      username: 'Nome de usuário',
      theme: 'Tema',
      language: 'Idioma',
      weekStart: 'Início da semana',
      hexGrain: 'Hexágono abre em',
      practicesLayout: 'Aba Práticas',
      confirmHighDifficulty: 'Confirmar práticas difíceis',
      confirmHighDifficultyDescription: 'Pede confirmação antes de concluir práticas de 4★ ou 5★. Evita toques acidentais.',
    },
    theme: {
      light: 'Claro',
      dark: 'Escuro',
      system: 'Sistema',
      note: 'A troca aplica com um recarregamento rápido do app.',
      apply: 'Aplicar tema',
      activeNow: 'Tema ativo agora: {{theme}}',
      activeNowSystem: 'Tema ativo agora: {{theme}} · seguindo o sistema',
    },
    language: {
      english: 'English',
      portuguese: 'Português',
    },
    weekStart: {
      sunday: 'Domingo',
      monday: 'Segunda',
    },
    practicesLayout: {
      tabs: 'Hoje · Todas',
      classic: 'Clássica',
      note: 'Clássica: sem as páginas Hoje e Todas; deslizar no topo troca o dia e voltam os botões de calendário e Todas as práticas.',
    },
    hexGrain: {
      dims: '6 dimensões',
      subs: '12 subs',
      note: 'Vale pros hexágonos da aba Perfil. O botão 6/12 ao lado de cada um continua trocando na hora.',
    },
    notifications: {
      master: 'Ativar notificações',
      masterDescription: 'Chave geral pros lembretes abaixo.',
      mood: 'Check-in de humor',
      moodDescription:
        'Um lembrete gentil pra registrar como você se sentiu, no horário que você escolher abaixo.',
      daily: 'Lembrete diário',
      dailyDescription:
        'O resumo da manhã, mais um cutucão no meio-dia se você não abrir o app.',
      weekly: 'Resumo da semana',
      weeklyDescription: 'Toda segunda às 8h, a semana que passou.',
      practices: 'Lembretes de práticas',
      practicesCount: { zero: 'Nenhum ligado', one: '1 ligado', other: '{{count}} ligados' },
      practicesHelp: 'Cada prática tem o próprio lembrete. Pra ligar ou mudar o horário, edite a prática.',
      quest: 'Lembrete de missão',
      questDescription: 'Aviso antes do prazo de uma missão.',
      time: 'Horário',
      moodTimeHelp:
        'Quando o Perceva pergunta como foi seu dia — no push e dentro do app.',
      dailyTimeHelp:
        'Quando chega o resumo da manhã. O cutucão do meio-dia continua às 12:30.',
      startsTomorrow: 'Esse horário já passou hoje — os lembretes começam amanhã.',
      footnote:
        'Os horários seguem o relógio do seu celular. O Android pode segurar um lembrete alguns minutos pra economizar bateria.',
    },
    actions: {
      replayOnboarding: 'Tutorial e vídeos das telas',
      checkForUpdates: 'Buscar atualizações',
      checking: 'Verificando…',
      signOut: 'Sair',
      confirmSignOut: 'Sair?',
      confirmSignOutBody: 'Você pode entrar de novo com o mesmo email.',
      deleteAccount: 'Excluir conta',
      confirmDelete: 'Excluir conta?',
      confirmDeleteBody:
        'Isto vai excluir permanentemente seu personagem, práticas, recompensas e histórico. Não dá pra desfazer.\n\nSe você assina o Premium, excluir a conta não cancela a assinatura: cancele na loja do celular.',
      deleteNotYet: 'Ainda não disponível',
      deleteNotYetBody: 'A exclusão de conta está conectada ao servidor mas o endpoint admin ainda não está ativo. Por enquanto, saia da conta e entre em contato se precisar remover.',
      deleteFailTitle: 'Não foi possível excluir a conta',
    },
    update: {
      devMode: 'Modo dev',
      devModeBody: 'Updates OTA só funcionam no APK instalado, não no Expo Go / modo dev.',
      ready: 'Atualização pronta',
      readyBody: 'Reiniciar o app agora pra aplicar?',
      restart: 'Reiniciar',
      later: 'Depois',
      upToDate: 'Tudo atualizado',
      upToDateBody: 'Você está na versão mais recente.',
      couldNotCheck: 'Não foi possível verificar',
      unknownError: 'Erro desconhecido',
    },
    footer: 'Perceva · v{{version}}',
    footerUpdate: 'atualização {{id}}',
    version: 'Versão {{version}}',
  },

  skills: {
    title: 'Habilidades',
    allTitle: 'Todas as Skills',
    statTracked: 'Skills acompanhadas',
    statMedals: 'Medalhas ganhas',
    statBestTier: 'Melhor tier',
    searchPlaceholder: 'Buscar em {{dimension}}...',
    emptyNoResults: 'Sem resultados',
    emptyNoMatch: 'Nada combina com "{{query}}"',
    emptyNoSkills: 'Nada em {{dimension}}',
    emptyCta: 'Toque + pra criar uma skill nessa categoria.',
    othersLabel: 'Outros',
    new: 'Nova habilidade',
    edit: 'Editar habilidade',
    fields: {
      name: 'Nome',
      unit: 'Unidade',
      dimension: 'Dimensão',
      icon: 'Ícone',
    },
    log: {
      cta: 'Registrar PR',
      placeholder: 'Novo recorde',
      submit: 'Salvar PR',
      success: 'Novo PR registrado',
    },
    tier: {
      beginner: 'Iniciante',
      bronze: 'Bronze',
      silver: 'Prata',
      gold: 'Ouro',
      master: 'Mestre',
    },
    history: {
      title: 'Histórico de PRs',
      empty: 'Nenhum PR registrado ainda',
    },
  },

  quests: {
    title: 'Missões',
    new: 'Nova missão',
    errStart: 'Não foi possível começar a missão',
    errClaim: 'Não foi possível resgatar',
    errAbandon: 'Não foi possível abandonar',
    completeTitle: 'Missão concluída!',
    completeBody: '+{{xp}} XP e +{{coins}} moedas.',
    sections: {
      active: 'Ativas',
      completed: 'Concluídas',
      failed: 'Falhadas',
    },
    fields: {
      title: 'Título',
      deadline: 'Prazo',
      reward: 'Recompensa',
      requirements: 'Requisitos',
    },
    status: {
      active: 'Ativa',
      completed: 'Concluída',
      failed: 'Falhada',
      expired: 'Expirada',
      abandoned: 'Abandonada',
    },
    actions: {
      complete: 'Resgatar recompensa',
      abandon: 'Abandonar',
      confirmAbandon: 'Abandonar esta missão?',
    },
    progress: '{{done}} / {{total}}',
    progressLabel: 'Progresso',
    inProgress: 'Em andamento',
    readyToClaim: 'Pronto pra resgatar',
    claim: 'Resgatar',
    daysLeft: { one: '{{count}} dia restante', other: '{{count}} dias restantes' },
    dueToday: 'Termina hoje',
    overdue: 'Atrasada',
    empty: 'Nenhuma missão ainda. Escolha um modelo pra começar.',
    partialOk: 'parcial OK',
    longPressHint: 'Segure para ver mais',
    board: {
      title: 'Missões',
      subtitle: 'Acumule estrelas no que importa essa quinzena.',
      activeChip: { one: '{{count}} em andamento', other: '{{count}} em andamento' },
      activeSection: 'Em andamento',
      inactiveSection: 'Missões de estrelas',
      createCta: 'Nova missão personalizada',
      comingSoon: 'Em breve',
      subtitleDays: 'Saúde em dias, áreas em estrelas.',
    },
    days: {
      sectionTitle: 'Missões de saúde',
      sectionSub: 'O app conta os dias. Com ⚡, a prática marca sozinha.',
      heroTitle: 'Comece uma missão de saúde',
      heroSub: 'Escolha uma. O app conta os dias por você.',
      goal: {
        nights: '{{target}} de {{span}} noites',
        days: '{{target}} de {{span}} dias',
      },
      progress: {
        nights: '{{done}} de {{target}} noites',
        days: '{{done}} de {{target}} dias',
      },
      open: { one: 'último dia', other: '{{count}} dias pela frente' },
      status: {
        met: 'Meta batida! Resgate o prêmio.',
        tight: 'Agora vale todo dia.',
        out: 'Não fecha mais nesta janela.',
        over: 'A janela acabou.',
      },
      counts: 'Conta: {{title}}',
      practiceGone: 'A prática saiu da sua lista',
      willUse: 'Vai contar: {{title}}',
      willCreate: 'Cria a prática: {{title}}',
      willAsk: 'Você escolhe a prática que conta',
      weekdayLetters: 'D,S,T,Q,Q,S,S',
      dotsA11y: '{{done}} de {{count}} dias feitos',
      picker: {
        title: 'Qual prática conta?',
        match: {
          auto: 'Marca sozinha',
          kind: 'A sua prática de refeições',
          catalog: 'Do catálogo',
          area: 'Mesma área',
        },
        createAuto: 'Criar {{title}} como Automática',
        create: 'Criar {{title}}',
        bindAuto: 'Deixar {{title}} Automática',
        autoNote: 'Marca sozinha com os dados de saúde do celular.',
      },
      err: {
        alreadyActive: 'Essa missão já está em andamento.',
        taskGone: 'Essa prática não está mais na sua lista.',
        notMet: 'Ainda faltam dias pra essa missão.',
      },
    },
    create: {
      title: 'Nova Meta',
      titleMissao: 'Nova Missão',
      modeLabel: 'Tipo',
      modeSubStars: 'Estrelas em subs',
      modeTasks: 'Práticas vinculadas',
      subsLabel: 'O que acumular',
      subsHint: 'Escolha os subs e quantas estrelas juntar até o prazo.',
      subsEmpty: 'Escolha pelo menos um sub.',
      subsTotal: '%{count} subs · %{stars}★ no total',
      nameLabel: 'Nome da quest',
      namePlaceholder: 'Ex: Foco matinal 30 dias',
      descLabel: 'Descrição',
      descPlaceholder: 'O que você quer treinar?',
      durationLabel: 'Duração',
      tasksLabel: 'Práticas vinculadas',
      tasksEmpty: 'Você não tem práticas ativas pra vincular.',
      partialTitle: 'Aceita parcial',
      partialSub: 'Dias incompletos não resetam o progresso',
      rewardLabel: 'Recompensa',
      rewardNote: 'Sugerida pelas estrelas exigidas — a moeda você ajusta',
      rewardNoteCustom: 'Moedas definidas por você',
      coinsA11y: 'Moedas que esta missão paga',
      coinsReset: 'voltar para {{coins}}',
      saveFail: 'Não foi possível criar a quest',
    },
    detail: {
      title: 'Detalhe da Quest',
      notFound: 'Quest não encontrada.',
      yourProgress: 'Seu progresso',
      notStarted: 'Não iniciada',
      linkedTasks: 'Práticas vinculadas',
      rules: 'Regras',
      rulePartialOn: 'Partial OK: dias incompletos não resetam o progresso.',
      rulePartialOff: 'Sem partial: dias incompletos resetam o contador.',
      ruleDeadline: '{{days}} dias para completar a partir do início.',
      xpOnComplete: 'XP ao completar',
      coinsOnComplete: 'Moedas ao completar',
      start: 'Iniciar quest',
      keep: 'Manter',
      openSkill: 'Abrir skill {{name}}',
      logProgress: 'Registrar progresso',
      logProgressIn: 'Registrar progresso em {{unit}}',
      logPlaceholder: 'Quantos {{unit}}?',
      logPlaceholderShort: 'Digite um número',
      logCta: 'Logar',
      logHint: 'Registre seu melhor valor — auto-completa ao atingir o target.',
      logFail: 'Não foi possível registrar',
      invalidValue: 'Valor inválido',
      invalidValueBody: 'Digite um número válido.',
    },
    templates: {
      title: 'Modelos de missão',
      start: 'Começar missão',
    },
  },

  // Metas — the /goals board (a sibling of /quests, but for non-sub_stars
  // quest kinds). Quest detail / quest_template rendering still resolves
  // through the quests.* namespace; this is just the board chrome.
  goals: {
    board: {
      title: 'Metas',
      subtitle: 'Onde eu quero chegar.',
      activeChip: { one: '{{count}} em andamento', other: '{{count}} em andamento' },
      activeSection: 'Em andamento',
      inactiveSection: 'Inativas',
      createCta: 'Criar meta',
    },
    empty: 'Sem metas ainda. Escolha uma das categorias acima.',
    errStart: 'Não foi possível começar a meta',
    errClaim: 'Não foi possível resgatar',
    completeTitle: 'Meta concluída!',
    completeBody: '+{{xp}} XP e +{{coins}} moedas.',
  },

  selfAssessment: {
    title: 'Autoavaliação',
    subtitle: 'Como você sente cada pilar agora?',
    pillarPrompt: 'Como está {{pillar}}?',
    subAttribute: 'sub-área',
    recommendedTasks: 'Práticas recomendadas',
    scale: {
      0: 'Nada',
      1: 'Mal',
      2: 'Pouco',
      3: 'Razoável',
      4: 'Bom',
      5: 'Ótimo',
    },
    insights: {
      0: 'Não rastreado ainda. Começa com 1 prática pequena.',
      1: 'Atenção. Uma prática diária aqui muda o jogo.',
      2: 'Abaixo da linha de base. Vale aumentar foco.',
      3: 'Sólido. Mantém a consistência.',
      4: 'Forte. Próximo passo: uma skill avançada.',
      5: 'Mastery. Expanda os limites com quests longas.',
    },
    save: 'Salvar auto-avaliação',
    saved: 'Autoavaliação atualizada',
  },

  questionnaire: {
    title: 'Questionário',
    intro: {
      heading: 'Avaliação',
      body:
        '48 perguntas, 5-10 min. 4 ângulos por dimensão (comportamento, ' +
        'qualidade, resultado, atrito) — pra ver onde você tá honestamente, ' +
        'sem ficar refém de uma única lente.',
      bullets: {
        fast: 'Resposta rápida — 5 opções por pergunta. Toque pra avançar.',
        private: 'Privado. Resultado só fica no seu hero.',
        retake: 'Pode refazer a cada 30-90 dias pra ver evolução.',
      },
      start: 'Começar',
      skip: 'Agora não',
    },
    loading: {
      preparing: 'Preparando…',
      calculating: 'Calculando…',
    },
    exit: {
      title: 'Sair do questionário?',
      body: 'Suas respostas até aqui não serão salvas.',
      stay: 'Continuar',
      leave: 'Sair',
    },
    errors: {
      openTitle: 'Não foi possível abrir o questionário',
      saveTitle: 'Não foi possível salvar',
      tryAgain: 'Tente novamente.',
    },
    result: {
      done: 'Pronto.',
      cta: 'Concluir',
      aligned: {
        one: '{{count}} dimensão calibrada',
        other: '{{count}} dimensões calibradas',
      },
      needsAttention: {
        one: '{{count}} precisa de atenção',
        other: '{{count}} precisam de atenção',
      },
      feedback: {
        attention_overestimating: 'Você se vê melhor em {{label}} do que a âncora sugere. Vale uma olhada honesta.',
        slight_overestimate: 'Razoável em {{label}}, mas talvez um leve ajuste pra baixo na sua percepção.',
        aligned: 'Calibrado em {{label}} — sua percepção bate com a âncora.',
        slight_underestimate: 'Bom em {{label}} — talvez você esteja sendo um pouco duro consigo mesmo.',
        attention_underestimating: 'Você se subestima em {{label}}. Reconhece o que tá funcionando.',
      },
    },
  },

  dedicacao: {
    hexAxisA11y: '{{dim}}: {{xp}} XP nesse período',
    saturation30:
      'Cada área enche o hex com {{xp}} XP em 30 dias. Nas barras, o traço marca esse ponto e o trecho aceso é o que passou dele. O botão ao lado do hex sobe a régua.',
    saturationWindow:
      'Neste período cada área enche o hex com {{xp}} XP (300 a cada 30 dias). Nas barras, o traço marca esse ponto e o trecho aceso é o que passou dele. O botão ao lado do hex sobe a régua.',
    double30:
      'Nesta visão cada área enche o hex com {{rim}} XP em 30 dias, o dobro da régua.',
    doubleWindow:
      'Nesta visão cada área enche o hex com {{rim}} XP neste período, o dobro da régua.',
    uncapped30:
      'Nesta visão cada área enche o hex com {{rim}} XP em 30 dias, o triplo da régua — o fim das barras.',
    uncappedWindow:
      'Nesta visão cada área enche o hex com {{rim}} XP neste período, o triplo da régua — o fim das barras.',
    rimLabel: 'Até {{xp}}',
    rimShow: 'Mostrar o hex até {{xp}} XP',
    levelTotal: 'Nível {{level}} · {{xp}} XP no total',
    dimHistory: 'Histórico de {{dim}}',
    fullHistory: 'Histórico completo',
    weekSummary: 'Resumo da semana',
    activeDays: '{{n}} de {{total}} dias',
    activeWeeks: '{{n}} de {{total}} semanas',
    activeMonths: '{{n}} de {{total}} meses',
    stripA11y: '{{sub}}: praticou em {{active}}',
    subA11yOver: '{{sub}}: {{xp}} XP, passou de {{cap}}',
    subA11yUnder: '{{sub}}: {{xp}} de {{cap}} XP',
    hexEmpty: 'Nenhum XP nesse período',
    deltaNew: '+{{xp}} novo',
  },

  errors: {
    network: 'Erro de rede. Verifique sua conexão e tente novamente.',
    notAuthenticated: 'Você precisa estar logado pra isso.',
    notFound: 'Não encontrado',
    unknown: 'Erro inesperado. Tente novamente.',
  },

  insights: {
    title: 'Insights',
    window90: 'últimos 90 dias',
    lensFeeling: 'Por humor',
    lensActivity: 'Por atividade',
    bandGreat: 'Ótimo',
    bandOk: 'Neutro',
    bandLow: 'Baixo',
    feelingPrompt: 'Mostrar dias:',
    activityPrompt: 'Escolha uma atividade:',
    activityHint: 'Escolha uma atividade acima pra ver como foi seu humor nesses dias.',
    headlineFeeling: 'Nos seus {{count}} dias {{label}}, o que aparece mais que o normal:',
    liftMore: '{{n}}× mais',
    onlyOnThese: 'só nesses dias',
    noPattern: 'Nada se destaca ainda nesses dias.',
    cooccurNote: 'co-ocorrência, não causa · por que isso pode enganar',
    whyMisleadTitle: 'Por que isso pode enganar',
    whyMisleadBody:
      'Isso mostra o que acontece JUNTO, não o que causa o quê. Em dias bons você costuma fazer várias coisas boas ao mesmo tempo — então várias aparecem juntas. Use como pista pra reparar, não como regra.',
    subMoodHeadline: '{{label}} · seu humor nos dias que você praticou',
    avgWith: 'em {{n}} dias que você praticou',
    avgWithout: 'vs {{avg}} nos dias sem · {{days}} dias com humor',
    topTags: 'costuma vir com:',
    notEnoughGlobal: 'Registre humor por mais uns dias pra revelar padrões — faltam ~{{n}}.',
    notEnoughFeeling: 'Poucos dias assim ainda ({{n}}). Registre mais uns dias pra revelar o padrão.',
    notEnoughSub: 'Poucos dias com {{label}} ainda. Registre mais uns dias pra comparar.',
  },

  timePicker: {
    hourLabel: 'Hora',
    minuteLabel: 'Minutos',
    a11ySelect: 'Definir para {{time}}',
  },

  mood: {
    title: 'Check-in de humor',
    question: 'Como você se sentiu hoje?',
    subtitle: 'no geral, olhando o dia todo',
    levels: {
      terrible: 'Péssimo',
      bad: 'Mal',
      ok: 'Mais ou menos',
      good: 'Bem',
      great: 'Ótimo',
    },
    notePlaceholder: 'Quer contar mais? (opcional)',
    noteLabel: 'Escreva sobre o dia',
    noScore: 'sem XP · sem streak · sem cobrança',
    save: 'Salvar',
    saving: 'Salvando…',
    saveError: 'Não foi possível salvar seu humor',
    discardTitle: 'Descartar?',
    discardBody: 'Você marcou um humor mas não salvou. Descartar?',
    keep: 'Continuar',
    discard: 'Descartar',
    todayCard: {
      eyebrow: 'Humor de hoje',
      promptTitle: 'Como você se sentiu hoje?',
      loggedPrefix: 'Você se sentiu',
    },
    questionPast: 'Como você se sentiu nesse dia?',
    emotionPrompt: 'Que sentimentos marcaram o dia?',
    contextPrompt: 'O que mais influenciou seu dia?',
    tagsOptional: 'opcional',
    showAllTags: 'Ver todos ({{count}})',
    showFewerTags: 'Ver menos',
    cta: {
      full: 'Registrar com tags e nota',
      addTagsNote: 'Adicionar tags e nota',
      editTagsNote: 'Editar tags e nota',
      dictateClaude: 'Ditar no Claude',
      // The header chips: one short word each; the sentences above stay as
      // the accessible names.
      fill: 'Preencher',
      edit: 'Editar',
    },
    // Prefilled in the Claude composer when the shortcut opens a NEW chat;
    // the dictation lands right after it, in the same message. Generic on
    // purpose — the day's content never travels in a URL.
    claudePrompt:
      'Check-in de humor do dia no Perceva. O que vem a seguir é o meu dia, ditado. Registre com log_mood e leia de volta o que salvou: ',
    // Same, for a past day: the date goes in so log_mood writes THAT day.
    claudePromptPast:
      'Check-in de humor de {{date}} no Perceva. O que vem a seguir é como foi esse dia, ditado. Registre com log_mood nessa data e leia de volta o que salvou: ',
    claudeOpenError: 'Não deu pra abrir o Claude. O app está instalado?',
    history: {
      title: 'Como me senti',
      seeHistory: 'Ver histórico',
    },
    day: {
      eyebrow: 'Humor do dia',
      empty: 'Você não registrou humor nesse dia.',
      register: 'Registrar humor',
      edit: 'Editar',
    },
    prompt: {
      title: 'Como foi seu dia?',
      notNow: 'Agora não',
      savedTitle: 'Anotado.',
      savedBody: 'Você se sentiu {{level}}. Quer contar mais?',
      done: 'Pronto',
    },
  },

  /**
   * Minha Semana — a folha da semana (3 grandes + itens de vida). NÃO é
   * calendário, NÃO é prática, zero gamificação: o check é a recompensa.
   */
  week: {
    title: 'Minha Semana',
    big3: 'As 3 da semana',
    more: 'Mais desta semana',
    addPlaceholder: 'Adicionar à semana…',
    emptySlot: 'Escolher a {{n}}ª…',
    deleteConfirmTitle: 'Tirar da folha?',
    dayChipA11y: 'Escolher um dia da semana',
    prevWeek: 'Semana anterior',
    nextWeek: 'Próxima semana',
    thisWeek: 'Voltar pra esta semana',
    doneDrawer: 'Feitas · {{count}}',
    bigMenu: {
      unslot: 'Tirar das 3',
    },
    editor: {
      titlePlaceholder: 'Nome do item…',
      dayLabel: 'Dia',
      toWeek: 'Trazer pra esta semana',
      toPool: 'Mandar pra fila',
      save: 'Pronto',
      openA11y: 'Gerenciar {{title}}',
    },
    steps: {
      add: '+ passo',
      placeholder: 'Escreva o passo…',
    },
    dayModal: {
      title: 'Que dia?',
      none: 'Sem dia',
    },
    pool: {
      title: 'Pra depois · {{count}}',
      pull: 'Trazer',
    },
    pick: {
      slotTitle: 'Escolher a {{n}}ª',
      counter: '{{n}} de 3',
      empty: 'Nada na fila nem na semana ainda — adiciona itens primeiro.',
      newPlaceholder: 'Nova — entra na fila…',
      fromPool: 'na fila',
    },
    empty: {
      title: 'Semana ainda sem folha',
      body: 'Três que importam, mais o resto da vida. Dois minutos e a semana ganha forma.',
      cta: 'Montar a semana',
    },
    strip: {
      label: 'Minha Semana',
      setupCta: 'Montar a sua semana',
      setupSub: 'As 3 da semana + o que precisa acontecer',
      noBigs: 'As 3 ainda não foram escolhidas — toque pra escrever.',
      more: { one: '+ 1 item', other: '+ {{count}} itens' },
    },
    setup: {
      title: 'Montar a semana',
      targetNext: 'próxima semana',
      leftTitle: 'O que ficou?',
      leftSub: 'Sobrou da semana passada. Esta semana, ou de volta pra fila — sem culpa, é só decisão.',
      toWeek: 'Esta semana',
      toPool: 'Depois',
      nothingLeft: 'Nada ficou pendente. Semana limpa.',
      dumpLabel: 'O que mais está na cabeça?',
      dumpPlaceholder: 'Despeja aqui — vai pra fila…',
      bigTitle: 'Quais são as 3?',
      bigSub: 'Escolha da fila e da semana — se só isso sair, ainda foi uma boa semana.',
      slot1Hint: 'Se só uma sair, que seja a 1ª.',
      restTitle: 'Quando cada uma acontece?',
      restSub: 'Dê dias se quiser — ou deixe solto.',
      bigDays: 'As 3 escolhidas',
      next: 'Continuar',
      done: 'Pronto',
    },
  },

  /** "Conte seu dia" (/day-voice): ditar o dia, a IA propõe, a pessoa
   *  confirma. Entrada no card de humor da tela Hoje. */
  /** "Sobre você" (frente 2 do perfil completo): o card em /perfil e o
   *  editor /sobre-voce. 7 campos opcionais pra IA. */
  sobreVoce: {
    title: 'Sobre você',
    eyebrow: 'Pra sua IA',
    progress: '{{n}} de {{total}}',
    progressA11y: '{{n}} de {{total}} campos preenchidos',
    optional: 'tudo opcional',
    completeWithAi: 'Completar com a IA',
    completeA11y: 'Abrir o Claude pra completar o Sobre você',
    aiPrompt:
      'Quero completar o meu perfil no Perceva. Use o conector do Perceva: chame get_setup_checklist pra ver o que falta e me guie, um item de cada vez. No "Sobre você", me pergunte um campo por vez e, antes de gravar com update_about_me, me mostre exatamente o que vai ser salvo e espere o meu ok.',
    rowA11y: 'Editar {{field}}',
    fields: {
      ai: {
        title: 'Jeito da IA',
        purpose: 'Como a IA fala com você: o tom, quanto ela cobra e o que ela não puxa.',
      },
      rhythm: {
        title: 'Seu ritmo',
        purpose: 'Pra IA sugerir cada coisa na hora que cabe no seu dia.',
      },
      focus: {
        title: 'Foco dos 90 dias',
        purpose: 'Uma frase. A IA puxa as sugestões pro que importa agora.',
      },
      phase: {
        title: 'Fase e casa',
        purpose: 'Pra IA não sugerir o que não cabe na sua vida agora.',
      },
      blockers: {
        title: 'O que costuma travar',
        purpose: 'Pra IA propor saídas pro que mais te trava.',
      },
      work: {
        title: 'Trabalho ou estudo',
        purpose: 'Muda como a IA fala de carreira e do seu tempo.',
      },
      moment: {
        title: 'Seu momento',
        purpose: 'O que você está vivendo agora, nas suas palavras.',
      },
    },
    tone: { label: 'Tom', direct: 'Direta', warm: 'Acolhedora' },
    push: { label: 'Cobrança', none: 'Sem cobrar', light: 'Cobra leve', firm: 'Cobra firme' },
    avoid: {
      label: 'Assuntos que eu não quero',
      placeholder: 'ex.: peso',
      add: 'Adicionar',
      removeA11y: 'Tirar {{topic}}',
      count: '{{n}} de {{max}}',
    },
    rhythmLabels: {
      wake: 'Acordo',
      sleep: 'Durmo',
      workStart: 'Começo a trabalhar',
      workEnd: 'Paro de trabalhar',
      best: 'Minha melhor hora',
      unset: 'Definir',
      clearA11y: 'Limpar {{field}}',
    },
    best: { morning: 'Manhã', afternoon: 'Tarde', evening: 'Noite', night: 'Madrugada' },
    workPair: 'Preencha o início e o fim do trabalho, ou nenhum dos dois.',
    focusPlaceholder: 'ex.: Sair do trabalho às 18h três vezes por semana',
    focusSince: 'Escrito em {{date}}',
    phaseLabel: 'Sua fase',
    livingLabel: 'Com quem você mora',
    upTo: 'até {{max}}',
    phase: {
      studying: 'Estudando',
      early_career: 'Começando a carreira',
      career_growth: 'Crescendo no trabalho',
      changing_course: 'Mudando de rumo',
      between_jobs: 'Entre trabalhos',
      small_kids: 'Filhos pequenos',
      caregiving: 'Cuidando de alguém',
      retired: 'Aposentadoria',
    },
    living: {
      alone: 'Moro só',
      partner: 'Com parceiro(a)',
      kids: 'Com filhos',
      family: 'Com pais ou família',
      roommates: 'Com amigos',
    },
    blocker: {
      time: 'Falta de tempo',
      energy: 'Cansaço',
      money: 'Dinheiro',
      phone: 'Celular e telas',
      environment: 'O ambiente',
      forgetting: 'Esqueço',
      motivation: 'Falta de vontade',
      perfectionism: 'Tudo ou nada',
      other_people: 'Demandas dos outros',
    },
    professionPlaceholder: 'ex.: professora, estudante, autônomo',
    aboutPlaceholder: 'O que você está vivendo agora, o que quer mudar, o que ajuda a te entender…',
    left: 'Restam {{left}} caracteres',
    summary: {
      avoid: 'evita {{list}}',
      wake: 'acordo {{t}}',
      sleep: 'durmo {{t}}',
      work: 'trabalho {{from}}–{{to}}',
      best: 'melhor: {{best}}',
    },
    footer:
      'Fica só com você e com a sua IA: o conector e o Conte seu dia (depois do seu aceite) leem daqui. Nada é inferido: só vale o que você escreve.',
    clearAll: 'Apagar tudo',
    clearTitle: 'Apagar o Sobre você?',
    clearBody: 'Apaga os 7 campos. Não dá pra desfazer.',
    clearConfirm: 'Apagar',
    saveError: 'Não deu pra salvar. Tente de novo.',
  },

  weekSummary: {
    eyebrow: 'Resumo da semana',
    range: '{{from}} a {{to}}',
    lastWeek: 'Semana passada',
    thisWeek: 'Esta semana, ainda aberta',
    weeksAgo: 'Há {{count}} semanas',
    prevA11y: 'Semana anterior',
    nextA11y: 'Semana seguinte',
    loadError: 'Não deu pra carregar a semana.',
    retry: 'Tentar de novo',
    videoTitle: 'Aqui o seu boneco vai comemorar a semana.',
    videoSoon: 'Em breve',
    kpiPractices: 'Práticas',
    kpiXp: 'Dedicação',
    kpiClosed: 'Dias fechados',
    kpiClosedValue: '{{n}}/7',
    vsPrev: '{{delta}} vs anterior',
    samePrev: 'igual à anterior',
    firstWeek: 'primeira semana',
    avg: 'média: {{value}}',
    daysTitle: 'Dias',
    areasTitle: 'Por área',
    areasEmpty: 'Nenhuma prática com área nesta semana.',
    coinsOnly: {
      one: '+ {{count}} prática só de moedas',
      other: '+ {{count}} práticas só de moedas',
    },
    moodTitle: 'Humor',
    moodAvg: 'média {{value}}',
    moodDays: '{{n}} de 7 dias registrados',
    moodBest: 'Melhor dia',
    moodWorst: 'Dia mais difícil',
    moodEmpty: 'Sem humor registrado nesta semana.',
    coinsTitle: 'Moedas',
    coinsEarned: 'Ganhas nas práticas',
    coinsSpent: 'Gastas em recompensas',
    coinsBalance: 'Saldo hoje',
    rewardsTitle: 'Recompensas',
    rewardsEmpty: 'Nenhum resgate nesta semana.',
    rewardTimes: '{{count}}× · {{coins}} moedas',
    daysWithout: {
      one: '{{count}} dia sem',
      other: '{{count}} dias sem',
    },
    daysWithoutToday: 'hoje, desde o último',
    rewardBefore: 'ficou {{count}} dias sem antes',
    rewardRecord: 'recorde: {{count}} dias',
    lifeTitle: 'A vida que eu quero',
    lifeShare: '{{n}} de {{total}} práticas nas áreas das suas cenas',
    lifeScene: '{{count}} na semana',
    aiTitle: 'Observações da IA',
    aiSuggestion: 'Pra próxima semana',
    aiGenerate: 'Ler minha semana',
    aiGenerating: 'Lendo sua semana…',
    aiWeekOpen: 'As observações chegam quando a semana fechar, no domingo à noite.',
    aiLockedTitle: '3 observações sobre a sua semana',
    aiLockedBody:
      'A IA lê seus números, suas anotações e a vida que você quer, e sugere uma prática pra próxima semana.',
    aiLockedCta: 'Conhecer o Premium',
    aiSoon: 'A IA do Perceva ainda está chegando pra sua conta.',
    aiNoConsent: 'Pra IA ler a sua semana, ative a IA do Perceva uma vez.',
    aiNoConsentCta: 'Ativar a IA',
    aiEmptyWeek: 'Semana sem registros: ainda não há o que comentar.',
    aiTooOld: 'As observações saem só pras últimas 8 semanas.',
    aiRate: 'A IA já trabalhou bastante por hoje. Tente amanhã.',
    aiNoCredits: 'Seus créditos de IA deste mês acabaram. No dia 1º chegam mais.',
    aiCost: 'Gasta {{cost}} crédito de IA · restam {{left}}',
    aiFailed: 'Não deu pra ler a semana agora.',
    aiDelete: 'Apagar',
    aiDeleteTitle: 'Apagar as observações?',
    aiDeleteBody: 'As observações e a sugestão desta semana serão apagadas. A IA escreve só uma vez por semana, então não dá pra gerar de novo. Os números continuam aqui.',
    aiDeleteFailTitle: 'Não deu pra apagar',
    aiDeleteFailBody: 'Confira a internet e tente de novo.',
    aiWeekDone: 'As observações desta semana foram apagadas. A IA escreve só uma vez por semana, então não dá pra gerar de novo.',
    help: {
      title: 'Resumo da semana',
      a11y: 'Sobre o resumo da semana',
      items: {
        week: {
          title: 'A semana',
          body: 'Segunda a domingo, no fuso do seu celular. Ela fecha no domingo à meia-noite e o resumo chega na segunda às 8h. As setas passam pelas semanas anteriores.',
        },
        compare: {
          title: 'As comparações',
          body: 'Cada número vem com a semana anterior e a média das 4 semanas antes desta (ou das que a sua conta já viveu).',
        },
        days: {
          title: 'Dias fechados',
          body: 'Um dia fecha quando não sobra nada aberto. Ouro cheio: tudo feito. Anel de ouro: feito e pulado. Lua: só pulos. Ponto: nada agendado.',
        },
        rewards: {
          title: 'Recompensas em dias',
          body: 'Cada recompensa resgatada mostra há quantos dias foi o último resgate e o seu recorde. Serve também pra quem usa recompensa pra largar um hábito.',
        },
        ai: {
          title: 'Observações da IA',
          body: 'No Premium, a IA lê os números, os nomes das práticas, as recompensas, o humor com as tags e as anotações, parte do "Sobre você" e a vida que você quer. Uma vez por semana, escreve até 3 observações e 1 prática pra próxima.',
        },
        report: {
          title: 'Denunciar',
          body: 'Se as observações tiverem algo errado, toque em Denunciar, escolha um motivo e envie. A folha diz o que vai pra equipe do Perceva.',
        },
        delete: {
          title: 'Apagar',
          body: 'Apaga as observações e a sugestão daquela semana. Os números ficam, e a IA não escreve a mesma semana de novo.',
        },
      },
    },
  },
  /**
   * Carta pra 2027 — a campanha de fim de ano (lib/letter.ts, app/carta.tsx).
   * As datas estão escritas aqui porque são da campanha, não do calendário.
   */
  letter: {
    title: 'Carta pra 2027',
    stepA11y: 'Passo {{n}} de {{total}}',
    loadError: 'Não deu pra carregar a sua carta.',
    retry: 'Tentar de novo',
    closed: {
      title: 'A Carta pra 2027 fechou',
      body: 'Dava pra escrever até 31 de janeiro de 2027.',
    },
    wishes: {
      question: 'O que você quer em 2027?',
      hint: 'Até três desejos, um por área. Comece por "quero", não por "parar de".',
      placeholder1: 'Quero ter fôlego pra brincar com meus filhos',
      placeholder2: 'Quero fechar o ano sem dívida no cartão',
      placeholder3: 'Quero ver meus pais todo mês',
      inputA11y: 'Desejo {{n}}',
      needArea: 'Escolha a área deste desejo.',
      needFirst: 'Escreva pelo menos um desejo.',
      privacy: 'No app, só você lê. O texto do desejo não vai pro cartão nem pra testemunha.',
      cta: 'Continuar',
    },
    mic: {
      startA11y: 'Falar o desejo {{n}}',
      stopA11y: 'Parar de ouvir',
      listening: 'Ouvindo. Toque no botão pra parar.',
      permission: 'Libere o microfone pro Perceva nos ajustes do aparelho.',
      unavailable: 'O ditado não funciona neste aparelho. O microfone do teclado faz o mesmo.',
      failed: 'Não deu pra ouvir agora. Tente de novo.',
    },
    steps: {
      question: 'O primeiro passo de cada um',
      hint: 'Uma prática pra cada desejo. Ela entra nas suas Práticas quando você guardar a carta.',
      already: 'Já está nas suas práticas',
      showAll: 'Ver todas ({{count}})',
      none: 'Agora não',
      saveError: 'Não deu pra guardar. Confira a conexão e tente de novo.',
      cta: 'Guardar a carta',
    },
    sealed: {
      title: 'Guardada até 31/12/2027',
      sub: 'No app, só você lê, quando quiser. Eu volto em:',
      returns: {
        feb: '1º fev',
        jul: '1º jul',
        dec: '31 dez 2027',
      },
      notify: 'Ligar os avisos dessas datas',
      witness: 'Chamar uma testemunha',
      card: 'Ver meu cartão',
      read: 'Ler minha carta',
      hide: 'Esconder minha carta',
      stepLine: 'Primeiro passo: {{step}} · {{cadence}}',
      rewrite: 'Reescrever',
      erase: 'Apagar minha carta',
    },
    erase: {
      title: 'Apagar a carta?',
      body: 'Os desejos são apagados de vez, com todas as versões. As práticas que você adotou continuam.',
      ok: 'Apagar',
      fail: 'Não deu pra apagar agora. Tente de novo.',
    },
    /** O convite pra testemunha. Nunca leva o texto de um desejo. */
    share: {
      withStep: {
        one: 'Guardei {{count}} desejo pra 2027 no Perceva, lacrado até 31/12/2027.\nMeu primeiro passo: {{step}} ({{cadence}}).\nMe cobra em 1º de fevereiro?\n{{url}}',
        other: 'Guardei {{count}} desejos pra 2027 no Perceva, lacrados até 31/12/2027.\nMeu primeiro passo: {{step}} ({{cadence}}).\nMe cobra em 1º de fevereiro?\n{{url}}',
      },
      noStep: {
        one: 'Guardei {{count}} desejo pra 2027 no Perceva, lacrado até 31/12/2027.\nAbre comigo em 1º de fevereiro?\n{{url}}',
        other: 'Guardei {{count}} desejos pra 2027 no Perceva, lacrados até 31/12/2027.\nAbre comigo em 1º de fevereiro?\n{{url}}',
      },
    },
    /** O cartão pra print. Só áreas e o primeiro passo. */
    card: {
      title: {
        one: 'Guardei {{count}} desejo',
        other: 'Guardei {{count}} desejos',
      },
      sealed: 'lacrado até 31/12/2027',
      stepLabel: 'Meu primeiro passo',
      ask: 'Me cobra em fevereiro?',
    },
    cardScreen: {
      hint: 'Toque no cartão pra deixar só ele na tela e tire um print.',
      invite: 'Mandar o convite',
      hideA11y: 'Deixar só o cartão na tela',
      showA11y: 'Mostrar os botões de novo',
      /** Só no binário que gera a imagem (lib/shareImage). */
      shareImage: 'Compartilhar imagem',
      imageFailed: 'Não deu pra compartilhar a imagem. Toque no cartão e tire um print.',
    },
    /** O convite no topo de Práticas. */
    home: {
      eyebrow: 'Fim de ano',
      title: 'Carta pra 2027',
      line: 'Três desejos e o primeiro passo de cada um. Leva 2 minutos.',
      dismissA11y: 'Fechar o convite da Carta pra 2027',
    },
    /** A linha do cartão na aba Módulos. */
    hub: {
      invite: 'Três desejos e um primeiro passo',
      kept: 'Guardada até 31/12/2027',
    },
    /** "Em cartaz" na aba Módulos. */
    spotlight: {
      title: 'Carta pra 2027',
      line: 'Guarde três desejos e dê o primeiro passo',
    },
    help: {
      title: 'Como funciona a Carta pra 2027',
      a11y: 'Como funciona a Carta pra 2027',
      screenName: 'Carta pra 2027',
      purpose:
        'É onde eu guardo até três desejos pro ano que vem, escolho o primeiro passo de cada um e chamo uma pessoa pra me acompanhar.',
      examples: 'das práticas que eu já faço',
      items: {
        wishes: {
          title: 'Três desejos',
          body: 'Escreva até três coisas que você quer em 2027. Comece por "quero".',
          ai: 'Cada desejo tem até 140 caracteres e um só já basta pra continuar. Vale mais escrever o que a pessoa quer conquistar do que o que quer parar de fazer. O texto dos desejos é privado: no app só a pessoa lê, e ele não chega até você pelo conector, então não peça pra ler.',
        },
        areas: {
          title: 'Uma área por desejo',
          body: 'Cada desejo fica numa das seis áreas da sua vida, e cada área só entra uma vez.',
          ai: 'São as seis áreas do app. A área escolhida define quais práticas aparecem no passo seguinte. Uma área que outro desejo já usou fica apagada.',
        },
        mic: {
          title: 'Falar em vez de digitar',
          body: 'O microfone ao lado do campo escreve o que você falar. É grátis. O áudio não vem pro Perceva, mas o serviço de voz do celular pode enviá-lo aos próprios servidores.',
          ai: 'É o reconhecimento de fala do próprio celular, sem a IA do Perceva e sem crédito. Um toque começa e outro para. Dá pra ditar um desejo por vez.',
        },
        step: {
          title: 'O primeiro passo',
          body: 'Cada desejo ganha uma prática do catálogo. Ela entra nas suas Práticas quando você guarda a carta.',
          ai: 'O app sugere uma prática da área do desejo. Dá pra trocar por outra da mesma área ou escolher Agora não. Prática que a pessoa já tem não é adotada de novo. Depois de guardar, as escolhidas aparecem em Práticas com a frequência do catálogo, que dá pra mudar lá.',
        },
        seal: {
          title: 'O lacre',
          body: 'A carta fica guardada até 31/12/2027. No app, só você lê.',
          ai: 'O lacre é simbólico: a pessoa relê quando quiser. Quem vê de fora só vê as áreas e o primeiro passo, nunca o texto do desejo.',
        },
        returns: {
          title: 'As voltas',
          body: 'O app volta à carta em 1º de fevereiro, 1º de julho e 31 de dezembro de 2027.',
          ai: 'Com as notificações ligadas chega um aviso em cada data, e também em 1º de janeiro. Sem notificação, a carta continua no cartão Carta pra 2027 da aba Módulos.',
        },
        witness: {
          title: 'Uma testemunha',
          body: 'Mande o convite pra uma pessoa que você respeita. Vai um texto com o seu primeiro passo e o link.',
          ai: 'O botão abre o compartilhar do celular com um texto pronto: quantos desejos foram guardados, o primeiro passo e o pedido pra pessoa cobrar em 1º de fevereiro. O desejo em si nunca vai junto. A ideia é uma pessoa só, não uma postagem.',
        },
        card: {
          title: 'O cartão',
          body: 'Uma imagem no formato de story com o lacre, as áreas e o primeiro passo. Tire um print pra mandar.',
          ai: 'Tocar no cartão esconde os botões pro print sair limpo, e tocar de novo traz de volta. O app ainda não gera o arquivo da imagem sozinho.',
        },
        /** No lugar de `card`, no binário que gera a imagem. */
        cardImage: {
          title: 'O cartão',
          body: 'Uma imagem no formato de story com o lacre, as áreas e o primeiro passo. Na tela do cartão, Compartilhar imagem manda a foto dele.',
          ai: 'O botão Compartilhar imagem gera a foto só do cartão, sem os botões, e abre o compartilhar do celular. A imagem é o mesmo cartão da tela: nunca leva o texto dos desejos. O print também vale: tocar no cartão esconde os botões, e tocar de novo traz de volta.',
        },
        read: {
          title: 'Ler minha carta',
          body: 'Abre os seus desejos na tela, com a área e o primeiro passo de cada um.',
          ai: 'Fica fechado por padrão, pra ninguém ler por cima do ombro. Tocar de novo esconde.',
        },
        rewrite: {
          title: 'Reescrever',
          body: 'Dá pra mudar os desejos até 31 de janeiro de 2027.',
          ai: 'Reescrever guarda uma versão nova e mantém a anterior no histórico. As práticas adotadas antes continuam em Práticas.',
        },
        delete: {
          title: 'Apagar',
          body: 'Apaga a carta de vez, com todas as versões.',
          ai: 'As práticas adotadas não são apagadas. Depois de apagar dá pra escrever outra enquanto a campanha estiver aberta.',
        },
      },
    },
  },
  vida: {
    title: 'A vida que eu quero',
    subtitle: 'Sua vida dos sonhos',
    question: 'Se dinheiro e tempo não fossem problema, quais seriam as 3 coisas que você veria na sua vida?',
    questionHint: 'Pense no concreto: o que você estaria fazendo, onde, com quem. Cada coisa ganha uma área.',
    scenePlaceholder1: 'ex.: Ser dono da minha própria rotina',
    scenePlaceholder2: 'ex.: Comprar o básico sem olhar o preço',
    scenePlaceholder3: 'ex.: Ter uma casa legal pra receber as pessoas',
    sceneA11y: 'Coisa {{n}}',
    needArea: 'Escolha uma área para esta.',
    needFirst: 'Escreva pelo menos a primeira.',
    headlineTitle: 'Em poucas palavras',
    headlineHint: 'Opcional. O resumo das três.',
    headlinePlaceholder: 'ex.: Poder de escolha',
    guiltFreeTitle: 'Sem culpa',
    guiltFreeQuestion: 'Em que você gastaria mais, sem nenhuma culpa?',
    counter: '{{n}} de {{max}}',
    cutsTitle: 'O que sai',
    cutsQuestion: 'O que você corta sem sentir falta?',
    cutPlaceholder1: 'ex.: Delivery tarde da noite',
    cutPlaceholder2: 'ex.: Assinatura que não uso',
    cutPlaceholder3: 'ex.: Compra por impulso',
    cutA11y: 'Corte {{n}}',
    practiceTitle: 'Primeira prática',
    practiceQuestion: 'Que prática te aproxima da primeira coisa?',
    practiceNone: 'Nenhuma por enquanto',
    practiceShowAll: 'Ver todas ({{count}})',
    practiceCreate: 'Criar uma prática',
    practiceTied: 'Te aproxima da primeira coisa',
    practiceArchived: 'Arquivada · te aproximava da primeira coisa',
    purpose: 'Fica só com você. A sua IA lê a versão mais recente quando você usa o conector.',
    saveError: 'Não deu pra salvar. Tente de novo.',
    draw: 'Desenhar',
    entryEmptyTitle: 'Desenhe a vida que você quer',
    emptyLine: 'Três coisas, cada uma numa área. Leva uns 3 minutos.',
    entryA11y: 'Abrir A vida que eu quero',
    writtenOn: 'Desenhada em {{date}}',
    versions: {
      one: '{{count}} versão guardada',
      other: '{{count}} versões guardadas',
    },
    deleteAll: 'Apagar tudo',
    deleteTitle: 'Apagar a vida que você quer?',
    deleteBody: 'Apaga esta versão e as anteriores. As práticas continuam. Não dá pra desfazer.',
    deleteConfirm: 'Apagar',
    help: {
      title: 'Como usar A vida que eu quero',
      a11y: 'Como usar esta tela',
      screenName: 'A vida que eu quero',
      purpose: 'É onde eu escrevo a vida que eu quero: as três coisas que eu veria se dinheiro e tempo não fossem problema, onde eu gastaria sem culpa, o que eu corto e a primeira prática que me aproxima.',
      examples: 'com a vida que eu escrevi e as minhas práticas',
      screenLabel: 'Na tela',
      sampleHeadline: 'Poder de escolha',
      sampleScene1: 'Ser dono da minha própria rotina',
      sampleScene2: 'Comprar o básico sem olhar o preço',
      sampleScene3: 'Ter uma casa legal pra receber as pessoas',
      sampleCut1: 'Delivery tarde da noite',
      sampleCut2: 'Assinatura que não uso',
      samplePractice: 'Planejar a semana no domingo',
      sampleWritten: 'Desenhada em 18 de nov. de 2026 · 2 versões guardadas',
      items: {
        scenes: {
          title: 'Três coisas, cada uma numa área',
          body: 'O que você veria na sua vida se dinheiro e tempo não fossem problema. No concreto, e com a área de cada uma.',
          ai: 'São até 3 frases de até 140 caracteres. A primeira é obrigatória e cada uma escolhe uma das 6 áreas (Saúde, Corpo, Mente, Prosperidade, Vínculos, Ofício). Se a 2 ficar vazia e a 3 preenchida, ela sobe pra 2 ao salvar.',
        },
        headline: {
          title: 'Em poucas palavras',
          body: 'Um resumo das três, se quiser. Ex.: poder de escolha.',
          ai: 'Opcional, até 60 caracteres. Aparece em dourado no topo da tela e no cartão da aba Perfil.',
        },
        guiltFree: {
          title: 'Sem culpa',
          body: 'Até 3 subáreas em que você gastaria mais, sem nenhuma culpa.',
          ai: 'Escolho entre as 12 subáreas, como Sono, Lazer ou Amigos e Família. Não mexe em moedas nem em XP: é só a leitura de onde o meu dinheiro e o meu tempo valem mais.',
        },
        cuts: {
          title: 'O que sai',
          body: 'Até 3 coisas que você corta sem sentir falta.',
          ai: 'Frases curtas, até 60 caracteres, opcionais. Fazem par com o Sem culpa: gastar no que importa e cortar o resto.',
        },
        firstPractice: {
          title: 'Primeira prática',
          body: 'A prática que te aproxima da primeira coisa. Escolha uma sua ou crie uma nova.',
          ai: 'A lista mostra só as minhas práticas ativas. "Criar uma prática" abre a tela de Práticas (criar a minha ou escolher uma sugerida) e, ao voltar, ela já está na lista. Se a prática for apagada, o vínculo some; arquivada continua ligada.',
        },
        edit: {
          title: 'Editar guarda uma versão nova',
          body: 'Cada vez que você salva, a versão anterior fica guardada. A tela mostra a mais recente, com a data.',
          ai: 'Não existe sobrescrever: salvar cria uma versão. As anteriores ficam pra comparar depois.',
        },
        eu: {
          title: 'Na aba Perfil',
          body: 'As três coisas aparecem no topo de Perfil › Desejada, acima do Norte.',
          ai: 'O cartão abre esta tela. O módulo liga e desliga em Ajustes › Módulos e faz parte do Premium; desligar esconde, não apaga.',
        },
        ai: {
          title: 'A sua IA lê',
          body: 'Quando você usa o conector, a sua IA lê a versão mais recente.',
          ai: 'O conector do Perceva devolve a versão vigente junto com o autoconhecimento (get_self_knowledge). O "Conte seu dia" ainda não lê esta tela.',
        },
        delete: {
          title: 'Apagar tudo',
          body: 'No fim da tela: apaga esta versão e as anteriores. Não dá pra desfazer.',
          ai: 'As práticas ligadas continuam existindo. Depois de apagar, o cartão da aba Perfil volta a convidar a desenhar.',
        },
      },
    },
  },

  aiReport: {
    action: 'Denunciar',
    reported: 'Denunciado',
    title: 'O que há de errado?',
    reasons: {
      offensive: 'Ofensivo ou impróprio',
      wrong: 'Inventou ou errou algo',
      harmful: 'Pode fazer mal',
      other: 'Outro problema',
    },
    goes: 'Vai pra equipe do Perceva: o motivo, a função, o código do pedido, a data e a sua conta.',
    notCopied: 'A denúncia não copia o que você contou, suas notas nem o que a IA escreveu.',
    linked: 'No Resumo, ela pode ser ligada às observações salvas até você apagar.',
    kept: 'Some em até 181 dias, ou antes, se você excluir a conta.',
    send: 'Enviar',
    sent: 'Denúncia enviada. Obrigado por avisar.',
    fail: 'Não deu pra enviar.',
    failNetwork: 'Confira a internet e tente de novo.',
  },
  // Conectividades (app/conectividades*.tsx, components/connect): saúde e
  // tempo de tela lidos no aparelho. `help.items` segue CONNECT_GUIDE_ITEMS
  // (components/guide/screens/ConnectGuide.tsx): title + body na folha, `ai`
  // só no pedido da IA. Nenhum dado pessoal aqui.
  conectividades: {
    eyebrow: 'Módulo',
    title: 'Conectividades',
    connect: 'Conectar',
    disconnect: 'Desconectar',
    notNow: 'Agora não',
    retry: 'Tentar de novo',
    nothing: 'Nada registrado ainda',
    readFailed: 'Não deu pra ler agora. Puxe a tela pra atualizar.',
    notInBuild: 'Disponível no app atualizado (versão 1.5)',
    /** Uma letra por dia da semana, começando no DOMINGO (rótulo das barras). */
    weekInitials: 'DSTQQSS',
    offBody: 'O Perceva para de ler na hora. Dá pra conectar de novo quando quiser.',
    revokeFailTitle: 'Desconectado neste celular',
    revokeFailBody:
      'O Perceva já parou de ler. Só não deu pra anotar no servidor que você tirou o aceite. Confira a internet e tente de novo.',
    footer: 'O que aparece aqui é lido no seu celular e não vai pro servidor.',
    privacy: 'Política de privacidade',
    health: {
      title: 'Saúde',
      sourceAndroid: 'Health Connect · Samsung Health e outros apps',
      sourceIos: 'Apple Saúde',
      /** Nome da fonte em textos montados no código (providers). */
      platformAndroid: 'Health Connect',
      platformIOS: 'Apple Saúde',
      pitch: 'Seu sono, seus exercícios e seus passos, aqui ao lado das suas práticas.',
      disabled: 'A conexão com a saúde está pausada por enquanto. Volta numa atualização do app.',
      unsupportedAndroid: 'Este celular não tem o Health Connect. Ele pede o Android 9 ou mais novo.',
      unsupportedIos: 'Este aparelho não tem o app Saúde.',
      needsInstall:
        'Pra conectar, instale o Health Connect, o app do Google que guarda os dados de saúde do celular.',
      install: 'Instalar o Health Connect',
      noAccess: 'Falta permitir a leitura',
      noAccessHint:
        'O Perceva está conectado, mas o Health Connect ainda não deixou ler sono, exercício e passos.',
      noAccessHintIos:
        'O Perceva está conectado, mas o app Saúde ainda não deixou ler sono, exercício e passos.',
      grant: 'Dar permissão',
      sleepTitle: 'Sono da última noite',
      sleepWeek: 'Últimas 7 noites',
      exerciseTitle: 'Exercício de hoje',
      stepsTitle: 'Passos de hoje',
      stepsUnit: { one: 'passo', other: 'passos' },
      asleep: 'dormindo',
      exerciseUnit: 'de exercício',
      range: '{{start}} → {{end}}',
      via: 'via {{source}}',
      hintIos:
        'Faltou algo? No iPhone, o app Saúde não avisa quando a leitura está bloqueada. Confira se o Perceva pode ler sono, exercício e passos.',
      hintAndroid:
        'Faltou algo? Confira se o app do seu relógio ou do celular manda esses dados pro Health Connect.',
      openSourceIos: 'Abrir o app Saúde',
      openSourceAndroid: 'Abrir o Health Connect',
      offTitle: 'Desconectar a saúde?',
      offIosTitle: 'Tirar o acesso no app Saúde',
      offIosBody:
        'O Perceva já parou de ler. Pra tirar a permissão de vez, abra o app Saúde e desligue o Perceva lá.',
      stages: { deep: 'Profundo', light: 'Leve', rem: 'REM', awake: 'Acordado' },
      kinds: {
        walking: 'Caminhada',
        running: 'Corrida',
        cycling: 'Pedal',
        strength: 'Força',
        swimming: 'Natação',
        yoga: 'Yoga',
        hiit: 'HIIT',
        sports: 'Esporte',
        other: 'Exercício',
      },
    },
    screen: {
      title: 'Tempo de tela',
      sourceAndroid: 'Neste celular',
      sourceIos: 'Tempo de Uso do iPhone',
      pitch: 'Quanto tempo de tela você teve hoje, e em quais apps.',
      disabled: 'O tempo de tela está pausado por enquanto. Volta numa atualização do app.',
      unsupported: 'Este celular não deixa ler o tempo de tela.',
      iosLater: 'No iPhone, o tempo de tela chega numa próxima versão do app.',
      noAccess: 'Falta liberar o Acesso ao uso',
      noAccessHint: 'Nas Configurações, em Acesso ao uso, ative o Perceva e volte pro app.',
      openSettings: 'Abrir Configurações',
      noAccessIos: 'Falta permitir o Tempo de Uso',
      noAccessIosHint: 'O iPhone pede a sua confirmação com Face ID.',
      allow: 'Permitir',
      todayTitle: 'Hoje',
      noDataYet: 'Sem dados de hoje ainda',
      noDataYetHint: 'O Android ainda não juntou o uso de hoje. Desbloqueie o celular e puxe a tela pra atualizar.',
      ofScreen: 'de tela',
      vsAvgLess: '{{diff}} a menos que a média dos 7 dias',
      vsAvgMore: '{{diff}} a mais que a média dos 7 dias',
      vsAvgSame: 'Perto da média dos 7 dias',
      appsTitle: 'Seus apps',
      appsEmpty: 'Nenhum app escolhido',
      appsEmptyHint: 'Escolha os apps que você quer acompanhar.',
      chooseApps: 'Escolher apps',
      weekTitle: 'Últimos 7 dias',
      iosPicked: {
        one: '{{count}} app ou categoria escolhida',
        other: '{{count}} apps ou categorias escolhidos',
      },
      iosNonePicked: 'Nenhum app escolhido ainda.',
      offTitle: 'Desconectar o tempo de tela?',
      usageOffTitle: 'Tirar também o Acesso ao uso?',
      usageOffBody:
        'O Perceva já parou de ler. Se quiser, desligue o Perceva em Configurações › Acesso ao uso.',
    },
    /** /conectividades-conectar — o aceite mostrado antes do pedido do sistema. */
    consent: {
      headerTitle: 'Antes de conectar',
      lead: 'Antes de o celular pedir a permissão, veja o que o Perceva faz com esses dados.',
      readsTitle: 'O que vamos ler',
      neverTitle: 'O que não fazemos',
      neverServer: 'Não mandamos pro servidor: é lido e mostrado só no seu celular.',
      neverAds: 'Não vira anúncio e não é vendido.',
      neverShare: 'Não compartilhamos com ninguém, nem com a IA.',
      receipt: 'O servidor guarda só o registro de que você concordou, com a data.',
      offTitle: 'Como desligar',
      policy: 'Ler a política de privacidade',
      accept: 'Concordo e conectar',
      decline: 'Agora não',
      failTitle: 'Não deu pra conectar',
      failBody: 'Confira a internet e tente de novo. Nada foi lido.',
      failLimitBody: 'Você ligou e desligou muitas vezes hoje. Tente de novo amanhã. Nada foi lido.',
      unavailable: 'Esta conexão não está disponível neste aparelho agora.',
      health: {
        title: 'Conectar a saúde',
        readsSubAndroid: 'Do Health Connect, onde o Samsung Health e outros apps guardam.',
        readsSubIos: 'Do app Saúde do iPhone.',
        readSleep: 'Sono: horário, duração e fases',
        readExercise: 'Exercícios: tipo e duração',
        readSteps: 'Passos do dia',
        why: 'Pra mostrar aqui, ao lado das suas práticas. Só leitura: o Perceva não escreve nada lá.',
        offAndroid:
          'Em Conectividades, toque em Desconectar: o Perceva para de ler na hora e devolve a permissão do Health Connect.',
        offIos:
          'Em Conectividades, toque em Desconectar: o Perceva para de ler na hora. A permissão em si se tira no app Saúde.',
      },
      screen: {
        title: 'Conectar o tempo de tela',
        readsSubAndroid: 'Do próprio Android, pelo Acesso ao uso.',
        readsSubIos: 'Do Tempo de Uso do iPhone, num quadro desenhado pela Apple.',
        readTotal: 'Tempo de tela total de cada dia',
        readApps: 'Tempo nos apps que você escolher',
        readList: 'A lista de apps do celular, pra você escolher',
        why: 'Pra mostrar aqui, ao lado das suas práticas. O Perceva não bloqueia nem mexe em nenhum app.',
        offAndroid:
          'Em Conectividades, toque em Desconectar: o Perceva para de ler na hora. O Acesso ao uso se tira em Configurações › Acesso ao uso › Perceva.',
        offIos:
          'Em Conectividades, toque em Desconectar: o Perceva para de mostrar na hora. A permissão também sai nos Ajustes do iPhone.',
        nextTitle: 'Depois de concordar',
        nextAndroid: 'O Android abre a tela Acesso ao uso. Ative o Perceva e volte pro app.',
      },
    },
    /** /conectividades-apps (Android). */
    apps: {
      title: 'Escolher apps',
      lead: {
        one: 'O cartão mostra {{count}} app. A escolha fica só neste celular.',
        other: 'O cartão mostra {{count}} apps. A escolha fica só neste celular.',
      },
      search: 'Buscar app',
      clear: 'Limpar busca',
      suggested: 'Sugeridos',
      all: 'Todos os apps',
      weekUsage: '{{time}} nos últimos 7 dias',
      noMatch: 'Nenhum app com esse nome.',
      none: 'Nenhum app encontrado.',
      androidOnly: 'A escolha de apps desta tela é do Android.',
      needsConnect: 'Conecte o tempo de tela primeiro.',
    },
    help: {
      title: 'Como usar as Conectividades',
      a11y: 'Como usar as Conectividades',
      screenName: 'Conectividades',
      purpose:
        'É onde eu vejo meu sono, meus exercícios, meus passos e meu tempo de tela, lidos no meu celular, ao lado das minhas práticas.',
      /** iPhone sem o Tempo de Uso no binário: só a saúde. */
      purposeIos:
        'É onde eu vejo meu sono, meus exercícios e meus passos, lidos no meu celular, ao lado das minhas práticas.',
      examples: 'das minhas práticas e do meu humor',
      screenLabel: 'Na tela',
      sampleApp1: 'Rede social',
      sampleApp2: 'Mensagens',
      sampleApp3: 'Vídeos',
      items: {
        connectHealth: {
          title: 'Conectar a saúde',
          body: 'Toque em Conectar no cartão Saúde. Antes de o celular pedir a permissão, uma tela mostra o que lemos e o que nunca fazemos.',
          ai: 'No Android a saúde vem do Health Connect, onde o Samsung Health e outros apps guardam sono, exercício e passos; no Android 13 ou mais antigo, o cartão pode pedir pra instalar o Health Connect antes. No iPhone vem do app Saúde. Concordar grava só o registro do aceite; depois o sistema pede a permissão de leitura. Se a permissão faltar, o cartão mostra o botão Dar permissão.',
        },
        sleep: {
          title: 'Sono',
          body: 'A última noite em horas, com as fases quando o app que registrou tem, e as últimas 7 noites em barras.',
          ai: 'O número grande é o tempo dormindo, sem contar o tempo acordado na cama. A barra divide em profundo, leve, REM e acordado. Embaixo vêm o horário de início e fim e o app que registrou. Nas barras das 7 noites, a de hoje fica mais forte e noite sem registro vira um ponto.',
        },
        exercise: {
          title: 'Exercício',
          body: 'O total de hoje e uma linha por treino, com o tipo e os minutos.',
          ai: 'Os treinos vêm do app que registrou (relógio, Samsung Health, app de corrida). O ícone mostra o tipo: caminhada, corrida, pedal, força, natação, yoga, HIIT ou esporte.',
        },
        steps: {
          title: 'Passos',
          body: 'Os passos de hoje.',
          ai: 'Sem registro, aparece "Nada registrado ainda", nunca zero. No iPhone o app Saúde não avisa quando a leitura foi negada, então o cartão ensina a conferir a permissão no app Saúde.',
        },
        connectScreen: {
          title: 'Conectar o tempo de tela',
          body: 'Toque em Conectar no cartão Tempo de tela. A mesma tela de aceite vem antes.',
          ai: 'No Android, depois de concordar, abre a tela Acesso ao uso das Configurações: é só ativar o Perceva. Na primeira vez, Instagram, TikTok, Facebook e WhatsApp já vêm escolhidos, se estiverem instalados. No iPhone, o sistema pede a permissão do Tempo de Uso com Face ID, e os números ficam num quadro desenhado pela própria Apple, que o Perceva não consegue ler. Se o cartão disser que chega numa próxima versão, ainda não dá pra conectar no iPhone.',
        },
        total: {
          title: 'Total de hoje',
          body: 'Quanto tempo de tela você teve hoje, comparado com a média dos 7 dias anteriores.',
          ai: 'O total soma todos os apps em primeiro plano, sem contar a tela inicial. A comparação diz quanto a mais ou a menos que a média; perto da média, diz isso.',
        },
        apps: {
          title: 'Seus apps',
          body: 'Uma linha por app escolhido, com o tempo de hoje e uma barra.',
          ai: 'A barra é proporcional ao app mais usado da lista. Os apps vêm do mais usado pro menos usado. App desinstalado sai da lista sozinho.',
        },
        chooseApps: {
          title: 'Escolher apps',
          body: 'Abre a lista dos apps do celular pra marcar quais aparecem.',
          ai: 'No Android a lista tem busca, os sugeridos no topo (redes sociais, vídeo, mensagens) e depois todos os apps, dos mais usados nos últimos 7 dias pros menos usados. Cada toque marca ou desmarca e já salva. No iPhone abre o seletor da própria Apple.',
        },
        week: {
          title: 'Últimos 7 dias',
          body: 'O tempo de tela total de cada dia, em barras.',
          ai: 'A barra de hoje fica mais forte. Dia sem dado guardado vira um ponto.',
        },
        autofill: {
          title: 'Práticas automáticas',
          body: 'Uma prática pode se marcar sozinha com o que esta tela lê: sono, passos, exercício ou tempo de tela.',
          ai: 'Escolha o tipo Automática ao criar ou editar a prática, com a fonte e a meta do dia. Ao abrir o app, o Perceva confere hoje e os 6 dias antes e marca os dias em que a meta foi batida e que estavam sem registro. Ele nunca apaga nem muda um registro seu, e um dia que você desfez não volta. Tempo de tela é "no máximo" e só se julga quando o dia acaba. Só a conclusão vai pro servidor; os números ficam no celular.',
        },
        disconnect: {
          title: 'Desconectar',
          body: 'No rodapé de cada cartão. O Perceva para de ler na hora.',
          ai: 'Desconectar desliga a fonte neste celular e registra que você tirou o aceite. No Android, a saúde também perde a permissão no Health Connect; no tempo de tela, o app oferece abrir as Configurações pra tirar o Acesso ao uso. No iPhone, a permissão do app Saúde se tira no próprio app Saúde. Dá pra conectar de novo quando quiser.',
        },
        privacy: {
          title: 'Privacidade',
          body: 'O que aparece aqui é lido no seu celular e não vai pro servidor.',
          ai: 'O servidor guarda só o registro do aceite, com a data. Nada disso vira anúncio, é vendido ou vai pra IA. O módulo é grátis. O link no fim da tela abre a política de privacidade.',
        },
      },
    },
  },

  dayVoice: {
    title: 'Conte seu dia',
    entry: 'Conte como foi seu dia',
    entryPast: 'Conte como foi esse dia',
    entryHint: 'Fale, e a IA preenche tudo pra você conferir',
    entryA11y: 'Contar o dia por voz',
    placeholder: 'Toque no microfone do teclado e fale: o que você fez, o que não fez e um humor de 1 a 5.',
    placeholderMic: 'Toque no microfone e fale: o que você fez, o que não fez e um humor de 1 a 5. Ou escreva aqui.',
    micStart: 'Toque pra falar',
    micA11yStart: 'Começar a ditar',
    micA11yStop: 'Parar de ditar',
    listening: 'Ouvindo… toque pra parar',
    listeningDock: 'Ouvindo… fale com calma, a tela fica acesa.',
    micShort: 'Falar',
    micStopShort: 'Parar',
    micErrors: {
      permission: 'Sem permissão pro microfone. Libere nos ajustes do celular ou use o microfone do teclado.',
      unavailable: 'O reconhecimento de voz não está disponível neste celular. Use o microfone do teclado.',
      failed: 'A voz falhou agora. Tente de novo ou use o microfone do teclado.',
    },
    understand: 'Enviar',
    understanding: 'Lendo o seu dia…',
    quotaMonth: 'Restam {{left}} de {{total}} créditos este mês',
    cardEyebrow: 'A IA entendeu',
    moodRow: 'Humor {{value}} · {{label}}',
    moodKeep: 'Humor do dia mantido · {{label}}',
    moodPick: 'Humor: toque num rosto',
    moodRowShort: 'humor',
    moodChangeA11y: 'Mudar o humor',
    removeTagA11y: 'Tirar a tag {{tag}}',
    noteRow: 'Nota do dia',
    noteEditA11y: 'Editar a nota',
    noteStamp: 'por voz',
    completeRow: 'Concluir',
    skipRow: 'Pular',
    tapToChange: 'toque pra mudar',
    edit: 'Editar',
    register: 'Registrar',
    noneChecked: 'Marque ao menos uma linha.',
    needMood: 'Escolha um humor pra salvar a nota e as tags.',
    saveFailTitle: 'Não deu pra registrar tudo',
    partialFail: 'Estas linhas não foram salvas: {{items}}. O resto foi registrado.',
    refunded: 'Esse envio não gastou crédito.',
    errors: {
      disabled: 'A IA está desligada agora.',
      not_allowed: 'A IA ainda não está liberada pra sua conta.',
      rate_minute: 'Muitos pedidos seguidos. Espere um minuto e tente de novo.',
      rate_day: 'Você usou os {{total}} de hoje. Amanhã tem mais.',
      rate_month: 'Seus {{total}} créditos de IA deste mês acabaram. No dia 1º chegam mais.',
      no_consent: 'Aceite o uso da IA pra continuar.',
      budget: 'A IA está descansando até amanhã.',
      too_long: 'Texto longo demais. O máximo é {{max}} caracteres.',
      empty_text: 'Fale ou escreva algo primeiro.',
      bad_date: 'Não deu pra contar esse dia agora. Confira a data do celular e tente de novo.',
      past_unavailable: 'Contar dias passados não está disponível agora. Tente mais tarde.',
      not_understood: 'Não achei o que registrar. Diga o nome das práticas e um humor de 1 a 5.',
      ai_failed: 'A IA falhou agora. Tente de novo.',
      not_configured: 'A IA ainda não foi configurada no servidor.',
      network: 'Sem conexão com a IA. Confira a internet e tente de novo.',
    },
    help: {
      title: 'Como contar o seu dia',
      a11y: 'Como usar esta tela',
      screenName: 'Conte seu dia',
      purpose: 'É onde eu conto o meu dia falando, e a IA monta o registro do humor, da nota e das práticas pra eu conferir e registrar.',
      examples: 'com as minhas práticas de hoje',
      screenLabel: 'Na tela',
      sampleSaid: 'Fiz academia, não corri. Humor quatro, dormi mal.',
      samplePractice: 'Academia',
      sampleSkip: 'Corrida',
      sampleNote: 'Dormi mal.',
      sampleUnchecked: 'Ler 10 páginas',
      items: {
        speak: {
          title: 'Fale pelo microfone',
          body: 'Toque no microfone do teclado (ou no botão de microfone) e conte o dia. O áudio não vem pro Perceva, mas o serviço de voz do celular pode enviá-lo aos próprios servidores.',
          ai: 'Quem transcreve é o serviço de voz do celular ou do teclado (como o do Google ou o da Apple), que pode enviar o áudio aos próprios servidores. O áudio não vem pro Perceva. Só o texto vai pra IA, e o Perceva não guarda esse texto. Também dá pra escrever direto na caixa.',
        },
        days: {
          title: 'Esqueceu um dia?',
          body: 'Vá até o dia, na aba Práticas ou no calendário, e toque em "Conte como foi esse dia".',
          ai: 'Vale pra qualquer dia passado. A data aparece embaixo do título da tela, e o humor, a nota e as práticas são registrados naquele dia. É um dia por vez: prática que eu disser que fiz em outro dia fica de fora. Cada envio gasta 1 crédito, como no dia de hoje.',
        },
        practices: {
          title: 'Diga o nome das práticas',
          body: '"Fiz academia e meditei." A IA acha cada uma entre as suas, pelo sentido.',
          ai: 'Ela só propõe práticas que existem na minha lista: as abertas no dia e as outras ativas. Prática já feita no dia não entra de novo. Se eu citar algo que não é prática minha, ela avisa numa frase embaixo do cartão.',
        },
        skips: {
          title: 'Diga também o que não fez',
          body: '"Não corri" vira pular a prática naquele dia.',
          ai: 'Pular só vale pra prática aberta no dia e não gasta nada. O que eu não citar fica como está, aberto no dia.',
        },
        mood: {
          title: 'Dê um humor de 1 a 5',
          body: '"Humor quatro" ou "dia bom". Sem nota dita, a IA não chuta.',
          ai: 'A escala é 1 péssimo, 2 mal, 3 mais ou menos, 4 bem, 5 ótimo. Sentimentos e contextos que eu citar (cansado, trabalho) viram tags do humor. Toque na linha do humor pra trocar o rosto; toque numa tag pra tirar.',
        },
        note: {
          title: 'O resto vira nota',
          body: 'O que você contar além das práticas vira a nota do dia, nas suas palavras.',
          ai: 'A nota nova entra no fim da nota que já existir no dia, nunca no lugar dela, e as tags se somam. Toque na linha da nota pra corrigir o texto.',
        },
        review: {
          title: 'Confira no cartão',
          body: 'Cada linha tem uma caixa. Desmarque o que não quer registrar.',
          ai: 'Nada é salvo antes de Registrar. Desmarcar tira só aquela linha.',
        },
        report: {
          title: 'Denunciar',
          body: 'Se o rascunho tiver algo errado, toque em Denunciar, escolha um motivo e envie.',
          ai: 'Vai pra equipe do Perceva: o motivo, a função, o código do pedido, a data e a minha conta. A denúncia não copia o que eu contei, minhas notas nem o que a IA escreveu. Ela some em até 181 dias, ou antes, se eu excluir a conta.',
        },
        register: {
          title: 'Registrar',
          body: 'Salva tudo de uma vez. Pra desfazer, use a lista de feitas do dia, como sempre.',
          ai: 'Concluir dá XP e moedas como o check da prática. Num dia passado, a conclusão fica ao meio-dia daquele dia. Desfazer devolve. O humor e a nota podem ser mudados no check-in de humor.',
        },
        edit: {
          title: 'Editar',
          body: 'Volta pro texto pra corrigir e mandar de novo.',
          ai: 'Também dá pra tocar no texto ditado, acima do cartão. Mandar de novo gasta mais um crédito.',
        },
        privacy: {
          title: 'O que vai pra IA',
          body: 'O texto que você contar, suas práticas e o contexto do dia vão pro Claude. O Perceva não guarda esse texto, só o que você registrar.',
          ai: 'A IA é o Claude, da Anthropic, nos EUA. Vão o texto, as minhas práticas ativas com o que foi feito ou pulado e o humor, as tags e a nota do dia que eu contar. Do "Sobre você" vão só o jeito da IA, os assuntos que eu não quero, o meu ritmo e o foco dos 90 dias; "A vida que eu quero" vai se o módulo estiver ligado. O Perceva guarda os números de cada pedido, quantas linhas do rascunho eu mudei, o registro do aceite e o que eu registrar. A Anthropic apaga o texto em até 30 dias (pode ficar mais em caso de abuso ou exigência da lei) e não usa o texto pra treinar a IA. Desligo em Ajustes › Sua IA; aí a IA para até eu aceitar de novo.',
        },
        limit: {
          title: 'Créditos',
          body: 'Cada envio gasta 1 crédito. O Premium tem 40 por mês, até 30 envios por dia. Se a IA falhar ou não entender, o crédito volta.',
          ai: 'O saldo fica embaixo da caixa de texto e em Ajustes › Sua IA. Os créditos renovam no dia 1º e não acumulam.',
        },
      },
    },
    consent: {
      title: 'Antes de a IA ler o seu dia',
      lead: 'Sono, humor e hábitos são dados de saúde. Por isso a IA só funciona com o seu ok.',
      sendsTitle: 'O que vai para o Claude',
      sendsSub: 'A IA da Anthropic, nos EUA, só pra montar o rascunho do dia e as observações da semana.',
      dayGroup: 'No Conte seu dia',
      dayText: 'O texto do que você falar ou escrever',
      dayPractices: 'Suas práticas ativas, com o que foi feito ou pulado no dia',
      dayMood: 'O humor, as tags e a nota desse dia',
      weekGroup: 'No Resumo da semana (Premium)',
      weekNumbers: 'Os números da semana, comparados com as 4 anteriores',
      weekPractices: 'Os nomes das práticas feitas, puladas e não feitas',
      weekMood: 'O humor, as tags e as anotações da semana',
      weekRewards: 'As recompensas resgatadas e os dias sem resgatar',
      bothGroup: 'Nos dois, se você preencheu',
      bothAbout: 'Do "Sobre você": o jeito da IA, os assuntos que você não quer, seu ritmo e seu foco dos 90 dias',
      bothLife: '"A vida que eu quero", com o módulo ligado',
      voiceTitle: 'Sua voz',
      voiceBody: 'O áudio não vem pro Perceva. Quem transforma a fala em texto é o serviço de voz do celular (como o do Google ou o da Apple), que pode enviar o áudio aos próprios servidores. Se preferir, escreva.',
      keepsTitle: 'O que fica guardado',
      keepsNumbers: 'No Perceva: os números de cada pedido (data, tamanho, tempo e custo), quantas linhas do rascunho você mudou e o registro deste aceite. O texto enviado, não.',
      keepsRegistered: 'O que você confirmar em Registrar, como qualquer registro do app',
      keepsWeek: 'As observações e a sugestão da semana, até você apagar',
      keepsAnthropic: 'Na Anthropic: o texto é apagado em até 30 dias. Pode ficar mais tempo em caso de abuso ou exigência da lei. Ela não usa o texto pra treinar a IA.',
      offTitle: 'Você decide',
      offBody: 'Dá pra desligar quando quiser em Ajustes › Sua IA. As observações já escritas ficam até você apagar no Resumo da semana.',
      accept: 'Aceitar e continuar',
      decline: 'Agora não',
      failTitle: 'Não deu pra salvar o aceite',
      failBody: 'Confira a internet e tente de novo.',
      outdated: 'Atualize o app pra ver o texto novo e continuar.',
    },
  },

  // Prática automática + aviso na tela — Perceva Dev only (lib/autofill,
  // lib/notifications/aviso). Not in the store app yet.
  autofill: {
    metric: {
      sleep: 'Sono',
      steps: 'Passos',
      exercise: 'Exercício',
      screen: 'Tempo de tela',
    },
    unit: {
      sleep: 'horas de sono',
      steps: 'passos',
      exercise: 'min de exercício',
      screen: 'min nos apps',
    },
    direction: {
      atLeast: 'Pelo menos',
      atMost: 'No máximo',
    },
    card: {
      waiting: 'Esperando {{source}}',
      noData: {
        sleep: 'Nenhuma noite registrada',
        steps: 'Sem passos registrados',
        exercise: 'Nenhum exercício registrado',
        screen: 'Sem tempo de tela guardado',
      },
      sleep: '{{value}} de sono · meta {{target}}',
      steps: '{{value}} de {{target}} passos',
      exercise: '{{value}} de exercício · meta {{target}}',
      screen: '{{value}} nos apps · limite {{target}}',
      screenToday: '{{value}} até agora · limite {{target}} (marca amanhã)',
    },
    banner: {
      title: 'Marcado sozinho',
      close: 'Fechar',
      today: 'hoje',
      yesterday: 'ontem',
      more: '+{{count}} práticas',
      calendar: 'Ver no calendário',
      undoHint: 'Desfaz como qualquer registro',
    },
    form: {
      typeAuto: 'Automática',
      info: 'Automática: a prática se marca sozinha com um dado da Conectividades (sono, passos, exercício ou tempo de tela). Ao abrir o app, o Perceva confere hoje e os 6 dias antes e marca os dias em que a meta foi batida. Nunca apaga nem muda o que você marcou, e um dia que você desfez não volta.',
      source: 'Fonte',
      sourceOff: 'Essa fonte não está conectada neste celular. A prática salva, mas só marca quando você conectar.',
      goal: 'Meta do dia',
      goalRange: 'Entre {{min}} e {{max}}.',
      how: {
        sleep: 'Conta a noite que termina no dia. Marca de manhã, quando a noite fecha.',
        steps: 'Marca assim que os passos do dia passam da meta.',
        exercise: 'Soma os exercícios do dia. Marca assim que passa da meta.',
        screen: 'É um limite: o dia só é julgado quando acaba. Ficou abaixo, a prática aparece marcada no dia seguinte.',
      },
      apps: 'Quais apps contam',
      appsNone: 'Você ainda não escolheu apps em Conectividades. Sem escolha, conta o celular inteiro.',
      appsAll: 'Nenhum marcado: conta o tempo de tela do celular inteiro.',
      appsHint: 'Soma só os apps marcados.',
      needsDays: 'Escolha os dias da semana (ou o dia do mês) pra prática poder se marcar sozinha.',
      privacyNote: 'Os números ficam neste celular. Pro servidor vai só a prática feita, como quando você toca nela.',
      connectFirst: 'Conecte uma fonte em Conectividades',
      consentTitle: 'Marcar práticas com seus dados',
      consentBody: 'Com o tipo Automática, o Perceva usa o que a Conectividades lê neste celular pra marcar a prática quando a meta do dia é batida, incluindo dias anteriores sem registro.',
      consentPrivacy: 'Os números de sono, passos, exercício e tempo de tela continuam no celular. Pro servidor vai só a prática feita, igual a quando você marca.',
      consentAccept: 'Entendi, usar',
      invalidTitle: 'Meta inválida',
      invalidBody: 'Confira a meta do dia da prática automática.',
    },
  },

  aviso: {
    settings: {
      toggle: 'Aviso na tela',
      toggleDescription: 'Se você ainda não marcou nada no dia, um aviso aparece por cima do app que estiver aberto.',
      timeHelp: 'Hora do aviso. Se você já marcou alguma coisa no dia, ele não aparece.',
      test: 'Testar o aviso (10 s)',
      testSentTitle: 'Aviso a caminho',
      testSentBody: 'Saia do Perceva e abra outro app: em 10 segundos o aviso aparece por cima.',
      testDeniedTitle: 'Notificações desligadas',
      testDeniedBody: 'Libere as notificações do Perceva nas configurações do celular pra ver o aviso.',
      note: 'Só no Perceva Dev, em teste.',
    },
    screenUse: {
      title: '{{value}} de celular hoje',
      above: '{{value}} acima da sua média dos últimos 7 dias.',
      noAverage: 'Bem mais do que o comum num dia.',
      open: 'Ver em Conectividades',
      close: 'Fechar',
    },
  },

  format: {
    listSeparator: ', ',
    rangeSeparator: ' – ',
  },
};

export default pt;
