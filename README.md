# FinDesk

Projeto pessoal de finanças e investimentos para Windows, previsto em Angular, Electron e TypeScript.

O aplicativo tem tema escuro, logo original e barra nativa do Windows. Finanças oferece saldo fictício, seletores de conta/moeda, calendário e ciclos configuráveis por conta. O Geral apresenta cards de protótipo organizáveis; Movimentações alterna extrato de caixa em cards/lista e grade de agrupamentos com extrato próprio na expansão, com busca/filtros e seleção manual por arraste à direita para detalhes e totais. Categorias podem ser criadas/renomeadas com ícone/cor; despesas têm classificação individual salva, preservando os dados de origem. Há persistência local e restauração explícita da demonstração em Configurações, incluindo categorias/classificações/regras e mantendo preferências/layout. Reclassificação por estabelecimento oferece prévia na consulta atual e preserva manuais por padrão, com inclusão explícita. Regras para próximos lançamentos podem ser salvas e gerenciadas; cadastro manual de despesas já está disponível na demonstração, com referência fixa; importação mantém sua etapa própria. Cartão oferece carteira, consulta de faturas e tabela de compras com agenda de parcelas na expansão. Demais análises e conteúdos financeiros continuam nas etapas correspondentes. Nenhuma instituição está conectada.

Compromissos apresenta calendário e card de detalhes, com cadastro avulso pelo botão Adicionar compromisso. O lápis permite editar os avulsos cadastrados no FinDesk que ainda não têm pagamento, preservando saldo, identidade e moeda. Critérios e limites em [Edição de compromisso avulso](docs/financas/EDICAO_COMPROMISSO.md); estado de aprovação em [PROJECT_STATUS.md](PROJECT_STATUS.md).

Registrar pagamento, no detalhe de um avulso manual do FinDesk, permite vincular uma despesa do extrato ou registrar uma saída integral. Vincular mantém o saldo; a nova saída é contabilizada uma vez. O calendário mantém o vencimento e o detalhe mostra a data efetiva. O fluxo registra dados locais da demonstração. Limites em [Pagamento de compromisso](docs/financas/PAGAMENTO_COMPROMISSO.md).

Corrigir vínculo, no detalhe pago, troca a despesa associada ou remove a associação com confirmação, preservando saldo e gastos. A despesa permanece no extrato e pode ser excluída separadamente quando necessário. Ver [Correção do vínculo de pagamento](docs/financas/CORRECAO_PAGAMENTO_COMPROMISSO.md).

Adicionar compromisso também oferece Mensal e Anual com valor fixo, primeiro vencimento e término opcional. A agenda acompanha a regra no período consultado, preservando o dia original após meses curtos. Valores previstos não alteram o saldo nem contam como pagamentos. Registrar pagamento e Corrigir vínculo atuam somente no vencimento escolhido das novas séries manuais. Ver [Cadastro de compromisso recorrente](docs/financas/COMPROMISSO_RECORRENTE.md).

Recorrências, em Compromissos, reúne as séries manuais no painel direito, inclusive encerradas. Gerenciar recorrência no detalhe permite alterar nome, valor fixo, destino e categoria a partir de um vencimento escolhido, ou encerrar previsões com confirmação. Pagamentos e registros anteriores preservam suas regras/valores; remover vínculo mantém o compromisso registrado e a despesa. Ver [Gestão de recorrência](docs/financas/GESTAO_RECORRENCIA.md).

Pausar previsões e Retomar previsões, no painel de gestão, permitem escolher a data e confirmar o efeito. Os meses pausados não são acumulados; a agenda retorna ao dia e valor vigentes. Pendências e compromissos registrados ficam preservados. Ver [Pausa e retomada de recorrência](docs/financas/PAUSA_RECORRENCIA.md).

O detalhe de um compromisso com série identificada inclui histórico de pagamentos: Acumulado / Por pagamento, com dica por mouse/teclado e todo histórico conhecido. Lacunas continuam sinalizadas; previsões e pendências não entram na soma. Ver [Histórico visual do compromisso](docs/financas/HISTORICO_VISUAL_COMPROMISSO.md). Estado de revisão das entregas em [PROJECT_STATUS.md](PROJECT_STATUS.md).

Assinaturas apresenta serviços com custo mensal equivalente, próxima renovação e cards organizáveis. Filtros preservam posição/tamanho dos serviços ocultos; expandir mostra periodicidade, pagamento, gráfico individual e cobranças vinculadas. O gráfico separa valores registrados da próxima cobrança prevista, fora das somas. Renovação anual mantém valor integral e o pagamento da fatura não vira outra cobrança. Adicionar assinatura abre painel com prévia e imagem PNG/JPG local, sem gerar cobranças ou movimentar saldo. Ver [Estrutura de Assinaturas](docs/financas/ASSINATURAS.md), [Evolução do preço](docs/financas/EVOLUCAO_PRECO_ASSINATURAS.md) e [Cadastro manual](docs/financas/CADASTRO_ASSINATURAS.md); edição e vínculo de cobranças seguem nas próximas fatias.

## Instalar e executar

O código e as ferramentas da aplicação ficam em `FinDesk-Project/`. A documentação e o contexto permanecem fora dela:

```text
FinDesk/
├── FinDesk-Project/  # src, desktop, shared, public, scripts, tests e configurações
├── docs/
├── AGENTS.md
├── PROJECT_BRIEF.md
├── PROJECT_STATUS.md
├── FinDesk_Especificacao_Financas.md
└── README.md
```

Requisitos: Windows 10/11, Node.js 24.15 ou superior da linha 24 e npm 11. Ambiente verificado: Node 24.21.0. Não é necessário instalar Angular CLI globalmente.

```powershell
cd FinDesk-Project
npm ci
npm start
```

Execute os demais comandos npm abaixo dentro de `FinDesk-Project/`. Não há `package.json` na raiz nem um segundo repositório Git.

`npm start` compila e abre o aplicativo desktop. A primeira execução pode baixar o binário do Electron e precisa de internet para esse download; o build desta casca não usa APIs externas em execução. Não há instalador nesta entrega.

Para desenvolver com recarga da interface:

```powershell
npm run dev
```

O script inicia o Angular em `127.0.0.1:4200` e abre o Electron. Fechar a janela encerra o servidor iniciado pelo script; Ctrl+C encerra a sessão. Mudanças no processo principal ou preload exigem reiniciar o comando. `npm run dev:web` oferece somente uma prévia no navegador, sem ponte desktop.

## Conferir a entrega

- **Revisão F09b — Cards organizáveis em Cartão:** arraste o corpo da carteira/fatura/evolução/compras para trocar ou inserir posições. O canto grosso inferior direito redimensiona continuamente; ao crescer em altura, o gráfico aproveita o espaço. Fatura/evolução começam com a mesma altura, sem os rótulos e a explicação repetida. Setas movem, Shift + setas redimensionam, Alt + setas laterais ajusta o espaço livre e Enter/duplo clique alterna foco temporário; Escape cancela/retorna. Botões e seleção dos cartões continuam funcionando. Layout salva ao concluir, reabre separado do Geral/Movimentações e se adapta na janela estreita. Restaurar layout exige dois cliques e repõe só esta área; restauração demo preserva seus ajustes.

  Padrão D166: fatura mais estreita e evolução mais larga, nas proporções ajustadas por Gabriel, com alturas iguais. Vencimento fica na ponta direita da linha de datas. Layouts já salvos permanecem personalizados; Restaurar layout aplica esse novo padrão.

- **F09b — Evolução mensal das faturas:** em Finanças → Cartão, amplie a janela para ver carteira, fatura e evolução lado a lado. Ao diminuir, o gráfico passa para baixo; em largura estreita, os blocos empilham. Hover/foco em uma coluna mostra mês, vencimento, valor, base e situação. Clique ou Enter/espaço atualiza fatura/compras mantendo a rolagem; setas/Home/End navegam e Escape fecha a dica. Outubro do cartão 0000 tem R$ 260,00 confirmados; novembro tem R$ 283,24 conhecidos e dezembro R$ 233,33 conhecidos. Confirmado é sólido, conhecido hachurado; dezembro do 1111 sem itens permanece indisponível, sem virar zero.

- **F02c — Deslizamento entre submenus de Finanças:** troque Geral → Movimentações → Cartão → Compromissos → Assinaturas. O conteúdo sai para a esquerda e o próximo entra pela direita; voltar inverte o sentido, inclusive pelo histórico. Saldo/filtros/abas ficam parados e as abas seguem acessíveis durante a passagem. A preferência de movimento reduzido do sistema desativa a animação.

- **F09a — Compras e parcelas da fatura:** em Finanças → Cartão, role até a tabela abaixo da carteira/fatura. Novembro do cartão 0000 tem três itens conhecidos, R$ 283,24. Clique no estabelecimento para expandir uma compra por vez. Loja de 20/10 mostra R$ 1.200,00 contratados, R$ 200,00 nesta fatura e cinco parcelas/R$ 1.000,00 após ela, com agenda até abril/2027. A outra compra Loja mantém R$ 33,34 / R$ 33,33 / R$ 33,33. Enter/espaço expande, Escape recolhe e retorna ao botão. Mudar a moeda mantém a compra aberta e identifica os originais; mudar conta/cartão/fatura recolhe. Na janela estreita, a categoria passa para baixo do estabelecimento. Uma fatura futura sem itens mostra ausência de compras conhecidas, sem inventar zero. Consulta não altera fatos ou gera parcelas.

- **F08a — Estrutura do cartão e navegação por faturas:** em Finanças → Cartão, selecione um dos cartões Nubank fictícios à esquerda por clique/arrasto ou teclado. À direita, navegue pelos meses salvos com as setas; a faixa repetida foi retirada e o valor ganhou destaque. Entre o valor/datas e os limites, a barra de categorias mostra somente os itens conhecidos da fatura, em ordem decrescente. Hover/foco destaca o trecho em altura e revela nome/ícone/valor/participação; setas/Home/End e Escape também consultam/ocultam a dica. O cartão 0000 inicia em novembro, com R$ 283,24 como Valor conhecido e Em formação; outubro tem R$ 260,00 confirmados e está pago. O cartão 1111 tem R$ 89,90 conhecidos em novembro e uma fatura futura sem itens, identificada como indisponível. Limites vêm da fonte manual fictícia, sem derivá-los da fatura. A atualização é automática ao reabrir o Electron e preserva dados/layouts; não restaure a demo para recebê-la. A seleção permanece durante a execução ao trocar submenus, sem alterar o período global ou cartão de referência. Com mais de um cartão e nenhuma referência definida, o ciclo global Entre fechamentos continua exigindo escolha explícita em Configurações → Finanças → Ciclos por conta, conforme D46. Compras detalhadas e expansão de parcelas estão na F09a abaixo.

- **F07a — Comparação de gastos entre períodos:** em Finanças → Movimentações, confira os quatro cards compactos de Despesas da conta. Os gráficos acumulados têm escala numérica de valores/dias, segmentos diagonais e duas linhas com seta na mesma escala: atual em verde e anterior em vermelho. Setembro/2026 fictício foi acrescentado para comparar com outubro, mantendo os saldos atuais e seus cadastros/classificações. A atualização é automática e única ao reabrir; não restaure a demo para recebê-la. Navegue para setembro no período para conferir os novos lançamentos. Habitual ainda exige três períodos anteriores e mostra Histórico insuficiente. Ver extrato abre uma janela flutuante da categoria/moeda/intervalo; Fechar/Escape preservam consulta, Seleção e rolagem do fundo. Cards respeitam filtros e mantêm organização própria: arraste, canto para tamanho e duplo clique para foco temporário. Altura padrão de 284 px, gráfico com marcas de valores mais próximas verticalmente e espaços proporcionais à altura do card ao redimensionar; títulos menores, categoria maior com ícone no canto direito e variação ao lado do total. Antigos padrões ajustados em memória, preservando ordem/largura/alinhamento e outras alturas personalizadas. Referência fixa: 29/10/2026.

- **F06c — Exclusão de despesas manuais com confirmação:** use a lixeira no cabeçalho de uma despesa cadastrada no FinDesk. Confira os dados salvos e o efeito no saldo à direita; só Confirmar exclusão retira o registro do extrato/totais/Seleção. Cancelar/Escape não grava. O botão Excluídas abre a lista recuperável, inclusive após reabrir. Recuperar mantém ID/origem/classificação, sem aplicar regra atual; filtros permanecem e Ver lançamento ajusta a consulta por ação explícita. Restauração demo esvazia Excluídas, com aviso; preferências/layout permanecem.
- **F06b — Edição local de despesas manuais:** use o lápis no cabeçalho da despesa cadastrada no FinDesk. Campos vêm preenchidos; Salvar alterações preserva o lançamento e sua origem. Conta só pode mudar para outra da mesma moeda. Categoria atual é mantida até uma escolha explícita; trocar estabelecimento não reaplica regras futuras. Falha mantém campos; se o registro mudou, Recarregar lançamento busca os dados atuais por ação explícita. Cancelar/Escape não grava. Disponível em Cards/Lista/Agrupamento/Seleção; datas seguem a referência fixa da demonstração.
- **F06a — Cadastro local de despesas:** em Movimentações, clique em Nova despesa no Extrato ou Agrupamento. Informe valor/data/conta/descrição; estabelecimento e categoria são opcionais. Você pode escolher um existente ou preparar um novo nome com Criar estabelecimento, confirmado junto da despesa. A categoria usa a regra do estabelecimento, salvo escolha individual explícita. Salvar mantém os filtros; Ver lançamento ajusta a consulta. A demonstração inicia em 29/10/2026 e aceita datas após a abertura da conta e até essa referência. Cancelar/Escape não grava. Restauração demo repõe também despesas manuais e novos nomes; preferências/layout permanecem.
- **F05b.3 — Regras para futuros lançamentos:** no ícone de etiquetas da despesa, escolha Próximos lançamentos, categoria e Salvar regra. A regra vale para todas as contas; registros já existentes permanecem como estão. Em Agrupamento → Categorias → Regras, use Editar/Pausar/Ativar. Alterações afetam somente registros que entrarem depois. O cadastro manual da F06a já alimenta as regras; importação mantém sua etapa própria. Reinicie o Electron para carregar as novas operações da ponte.

- **F05b.2 — Reclassificação por estabelecimento com prévia:** em Movimentações, clique no ícone de etiquetas entre a seta de expansão e o + da despesa (Reclassificar estabelecimento). Escolha a categoria à direita e confira os itens da consulta atual. Classificações manuais ficam preservadas, salvo ao marcar Incluir classificações manuais. Apenas Aplicar grava o lote; Cancelar/Escape preservam as categorias. Sem regra automática para lançamentos futuros. Reinicie o Electron após atualizar para carregar a nova operação da ponte.
- Restaurar layout fica junto dos submenus no Geral. Ao redimensionar a altura perto da altura do vizinho, uma guia discreta ajuda a alinhar; continue arrastando para sair do encaixe. A navbar reconhece a borda pretendida mais cedo, sem exigir chegar tão perto.
- Na própria linha, arraste o card para o espaço livre à esquerda, ao centro ou à direita; a posição é salva. Alt + setas laterais também ajusta. Trazer outro card de baixo mantém a reorganização e o empurrão existentes.
- Sobrepor um card a outro propõe troca de lugar entre os dois. Continue além da borda do destino para inserir e empurrar os demais; voltar para cima dele retorna à troca. Borda contínua indica troca; tracejada, inserção.
- Durante o arraste, navbar e destino válido ficam com borda verde. Cards podem passar por toda a janela; ao mover para antes/depois de um vizinho, ele abre espaço antes de você soltar. Soltar fora da área válida ou Escape restaura a disposição anterior sem salvar.
- Arraste o fundo da navbar para outra borda; links, Configurações e recolher mantêm suas ações. Sem três pontos. Clique direito no fundo ou Enter/espaço com foco no painel abre posições. Cards/navbar mostram a mão de arraste somente enquanto estão sendo movidos.
- Em Finanças, alterne contas/moedas e meses. O saldo mantém a referência fictícia de 29/10/2026; a cotação de conversão é fictícia e identificada. Todas as contas + Original mostra moedas separadas.
- Conta/moeda são os círculos com marca/bandeira ao lado de importar. Clique para abrir as opções; hover/foco alonga a opção e revela seu nome. Setas/Home/End navegam, Enter seleciona e Escape fecha. O saldo aparece no card à esquerda.
- Ao lado do saldo, os três botões em coluna alternam calendário, salário e cartão. Nos três modos, a pequena seta acompanha a expansão e fica separada do seletor aberto, sem linha de datas; recolher preserva a seleção. Salário/cartão usam datas salvas da conta selecionada, sem geração. Todas as contas ou falta de datas deixam esses modos indisponíveis; trocar para uma conta sem o ciclo ativo volta ao calendário sem aviso.
- Configurações → Finanças → Período padrão: Calendário, Salário ou Cartão, com salvamento automático. Aplica na próxima abertura, sem alterar a consulta atual. Se a conta não oferece o ciclo, abre no calendário e conserva o padrão salvo.
- Configurações → Finanças → Ciclos por conta: abra uma conta para escolher dia salarial na grade 1–31 e cartão de referência. Salva e aplica imediatamente; mês curto usa o último dia e datas confirmadas prevalecem. Geração cobre o ciclo atual e futuros, sem criar receitas. Somente datas confirmadas retira a regra mensal. Cartão continua dependendo dos fechamentos salvos.
- **F03a — Geral:** cards Categorias, Evolução e Próximos compromissos em protótipo. Pressione e arraste pelo corpo do card; controles internos preservam seu uso. O canto grosso inferior direito ajusta o tamanho continuamente, comprimindo o vizinho antes de mudar de linha. Duplo clique amplia/retorna; Escape também retorna. Pelo teclado: setas movem, Shift + setas redimensionam e Enter/espaço amplia/retorna. Layout salva ao terminar cada ajuste. Restaurar layout muda para “Restaurar layout?”; clique novamente para confirmar, ou Escape/clique fora para cancelar. Dados/filtros são preservados. Alturas padrão de Categorias/Evolução: 344 px, sem sobrescrever ajustes salvos. Gráficos e listas desses cards ainda não estão implementados.
- Troque entre Geral, Movimentações, Cartão, Compromissos e Assinaturas: contexto preservado, conteúdo ainda pendente. Ao reabrir, conta/moeda são lembradas e o período atual segue o padrão salvo, sem recuperar consultas históricas. Importação e configuração de recorrências continuam pendentes. O saldo mantém fundo uniforme e a largura anterior; só a altura foi aumentada discretamente.
- Investimentos permanece em preparação. Reabra o aplicativo após esta atualização para carregar a ponte de layout; a recarga da interface em desenvolvimento não reinicia o worker. Preferências financeiras continuam v3; layout tem contrato próprio.
- Abra a engrenagem para ver Configurações → Integrações.
- Em Configurações, use **Ver logo** para consultar as versões branca e preta originais.
- O botão de informação abre **Sobre esta versão**, com ambiente e versão real via ponte Electron.

## Build e qualidade

```powershell
npm run build
npm run check
npm run test:desktop
```

O build da interface fica em `FinDesk-Project/dist/renderer/browser/`; o desktop compilado, em `FinDesk-Project/out/desktop/`. `check` reúne tipos, lint, formatação e testes Node de segurança/domínio/persistência. `test:desktop` compila e testa o Electron real; os testes de navegação mostram a janela para conferir gestos/transições no Windows. Capturas/traces ficam em `FinDesk-Project/test-results/`, fora do Git. Ainda não há instalador validado.

Formatação da aplicação: `npm run format` e `npm run format:check`. Esses comandos ficam limitados a `FinDesk-Project/`; a documentação externa e os originais recebidos permanecem fora da formatação automática.

`npm run test:domain` compila domínio/fixtures/aplicação e executa os testes do domínio financeiro sem abrir a interface. `npm test` inclui também segurança, aplicação e persistência; `npm run check` verifica tipos, lint, formatação e esses testes. O conteúdo funcional dos submenus financeiros ainda está pendente.

Na execução normal, o armazenamento usa `%LOCALAPPDATA%\FinDesk\data\demo.sqlite` e `preferences.sqlite`. O seed só inicializa base nova; reabrir preserva alterações. Em Configurações → Dados de demonstração, Restaurar dados pede confirmação na própria seção e repõe fatos e personalizações fictícias de categorias/regras, preservando preferências/layout. Não há banco pessoal criado nem backup independente implementado.

`npm run test:persistence` verifica o backend em diretórios temporários. `npm test` inclui esses testes; Playwright acrescenta testes da ponte/reabertura no Electron real. Os testes usam perfis exclusivos e não gravam nos bancos normais de LocalAppData. Não executar manualmente bancos reais para testar recuperação.

`npm run probe:sqlite` avalia a API SQLite incluída no Electron usando um worker e bancos temporários fictícios. É uma ferramenta isolada, não parte da inicialização normal nem um teste de persistência já integrada. [Decisões e plano da F01c](docs/financas/PERSISTENCIA.md).

As verificações são agrupadas conforme o risco da mudança; não é necessário repetir todos esses comandos para ajustes simples. A frequência está definida em [docs/TESTING.md](docs/TESTING.md).

## Documentação

Leia nesta ordem:

1. [Visão consolidada e limites](PROJECT_BRIEF.md).
2. [Estado real e continuidade](PROJECT_STATUS.md).
3. [Instruções operacionais](AGENTS.md).
4. [Revisão, precedência e fontes originais](docs/REVIEW.md).

- [Decisões e versões](docs/DECISIONS.md) e [arquitetura](docs/ARCHITECTURE.md).
- [Escopo desta entrega](docs/PRODUCT.md) e [roadmap](docs/ROADMAP.md).
- [Especificação integral de Finanças](docs/FINANCAS_SPEC.md) e [diagnóstico local F00 / próxima entrega proposta](docs/FINANCAS_F00.md).
- [Requisitos de Finanças por ID](docs/financas/REQUISITOS.md) e [catálogo fictício da F01a](docs/financas/CENARIOS.md).
- [Persistência local: decisões, avaliação e próximas fatias](docs/financas/PERSISTENCIA.md).
- [Regras financeiras](docs/DOMAIN_RULES.md) e [modelo de dados](docs/DATA_MODEL.md).
- [Sistema visual e propostas](docs/DESIGN_SYSTEM.md), [integrações](docs/INTEGRATIONS.md) e [testes](docs/TESTING.md).
- [ADR da base desktop](docs/adr/0001-base-desktop.md) e [decisão SQLite / comparação com MySQL](docs/adr/0002-sqlite-local-proposto.md).

Os originais estão preservados em `docs/references/`. Propostas, pesquisas pendentes e decisões confirmadas são identificadas separadamente. Código novo só será commitado e enviado após a aprovação da entrega, conforme a política registrada em `AGENTS.md`.
