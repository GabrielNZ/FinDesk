# Decisões do FinDesk

Estado em 29/10/2026. Fontes originais e precedência: [REVIEW.md](REVIEW.md). Estado da execução: [PROJECT_STATUS.md](../PROJECT_STATUS.md).

## Decisões confirmadas pelo proprietário

| ID  | Decisão                                                                    | Origem e consequência                                                                                                                     |
| --- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| D01 | Windows, Angular, Electron e TypeScript                                    | Mestre; domínio separado e sem servidor HTTP de aplicação obrigatório                                                                     |
| D02 | FinDesk, português brasileiro e tema escuro primeiro                       | Mestre e complemento de identidade; logo original como referência; F provisório                                                           |
| D03 | Visão geral, Finanças e Investimentos; simulador em Investimentos          | Mestre; Configurações é acesso secundário por engrenagem                                                                                  |
| D04 | Configurações contém Integrações                                           | Complemento de levantamento; fluxos reais ainda abertos                                                                                   |
| D05 | Dados fictícios antes de dados reais; desenvolvimento em pequenas entregas | Complementos; esta entrega contém a casca, sem dados financeiros                                                                          |
| D06 | Push após cada entrega aprovada para `GabrielNZ/FinDesk`                   | Resposta explícita em 28/10/2026; não reenviar trabalho ainda não aprovado                                                                |
| D07 | Angular 21 + PrimeNG 21 Community MIT                                      | Resposta explícita nesta entrega; manter versões exatas e avaliar atualização antes do fim do LTS do Angular 21, previsto para junho/2027 |
| D08 | Barra nativa do Windows inicialmente                                       | Resposta explícita nesta entrega; sem barra personalizada e sem IPC de controles de janela                                                |

**D09 — registro anterior, substituído por D10:** Gabriel escolheu B entre os estudos apresentados e o Codex o aplicou ao menu e aos ícones. A correção posterior esclareceu que isso não substitui a logo original já fornecida.

**D10 — logo original, aplicada:** a imagem reenviada por Gabriel contém moedas e seta ascendente nas versões branca e preta. O PNG foi recuperado do anexo desta conversa, preservado sem alteração em `FinDesk-Project/public/brand/logo-original.png` e aplicado no lugar do F. Os SVGs enquadram as versões originais; não são redesenho ou vetorização. Não propor outra marca por dificuldade de visualizar um anexo.

**D11 — participação e objetividade:** discutir decisões de design e desenvolvimento antes da implementação dependente. Perguntas sobre bibliotecas não bastam para definir uma tela. Sem slogans ou texto promocional; títulos, ações e estados devem ser objetivos.

**D12 — ajuste da casca:** Gabriel escolheu manter menu, cores e espaçamento da base atual e enxugar o conteúdo, incluindo remover a abertura promocional. Não adensar nem redesenhar a interface nesta correção.

**D13 — frequência dos testes:** agrupar verificações de pequenas mudanças, conforme risco, sem rodar a suíte a cada ajuste trivial. Cálculos, mecânicas relevantes, persistência e segurança continuam exigindo testes pertinentes. Ver [TESTING.md](TESTING.md).

**D14 — remover identificadores redundantes:** Gabriel solicitou retirar o bloco lateral “Meu espaço / Pessoal” e o texto “Meu espaço / FinDesk” do cabeçalho. Eram elementos decorativos, sem seletor de espaços, navegação ou funcionalidade futura acordada. O cabeçalho mantém somente o estado da versão e o botão Sobre.

**D15 — tipografia A, confirmada:** Gabriel escolheu Bahnschrift nos títulos e Segoe UI Variable Text no corpo após comparação A/B/C. Aplicar por tokens, preservando tamanhos, espaçamentos e ícones; usar fontes já instaladas, sem download ou redistribuição. Fallback para as fontes Segoe UI disponíveis no sistema.

**D16 — cabeçalho sem divisão:** remover a borda horizontal inferior e o rótulo “Versão de apresentação”, preservando o botão de informação e sua ação. Substitui a indicação de versão visível registrada em D14.

**D17 — lateral recolhível:** Gabriel solicitou botão abaixo de Configurações que desliza a lateral entre expandida e apenas ícones, ampliando o espaço principal. Implementação usa estado de apresentação, transição de 200 ms, largura recolhida de 72 px, nomes acessíveis e botão de retorno no mesmo local. O estado acompanha a navegação nesta execução; não há persistência de preferência nesta entrega. Em prévias inicialmente estreitas, inicia recolhida e o botão continua disponível.

**D18 — redimensionamento e encaixe nas quatro bordas:** Gabriel confirmou separar os gestos: borda interna redimensiona; alça próxima da logo move a navegação. O encaixe mostra prévia e só muda a posição ao soltar junto à esquerda, direita, topo ou base da janela. Em cima/embaixo, a disposição fica horizontal. Soltar no centro ou cancelar com Escape mantém a posição anterior. A alça também abre um menu de posições, como alternativa ao arraste.

**D19 — recolhimento automático e restauração:** Gabriel confirmou passar automaticamente para ícones ao estreitar. O botão restaura o tamanho expandido anterior ao gesto que recolheu, com largura e altura guardadas separadamente durante a execução. A orientação da seta acompanha a borda atual. Não foi solicitada persistência entre execuções.

**D20 — simplificação confirmada em 29/10/2026, substitui partes de D18/D19:** remover o redimensionamento manual pela borda e o texto “Soltar: posição”. Manter apenas a mudança entre as quatro bordas pela alça, a prévia visual sem legenda e o botão de recolher/expandir. Foram removidos também o separador ajustável, seus gestos/atalhos e o recolhimento por arraste. O menu de posições continua como alternativa ao mouse.

Implementação após D67: captura de ponteiro mantém o arraste pelo fundo, substituindo a alça; a barra ocupa a borda e o conteúdo rola na área restante, sem sobreposição. Tamanhos são definidos pelo layout, orientação e estado do botão, sem ajuste manual.

**D21 — especificação incremental de Finanças, recebida em 29/10/2026:** [FINANCAS_SPEC.md](FINANCAS_SPEC.md) passa a reger os requisitos dessa área e prevalece sobre sugestões antigas conflitantes. Gabriel autorizou iniciar somente F00 nesta rodada: diagnóstico e próxima proposta, preservando o código correto. O escopo local inclui os cinco submenus, cards dinâmicos, compromissos, assinaturas mensais/anuais, previsões, detecção, disponível, orçamentos e alertas; não equivale à autorização de implementar tudo. Banco continua pendente, com comparação SQLite/MySQL antes da escolha; nenhuma migração necessária no estado atual. D20 permanece aplicável à navbar. Parâmetros ressalvados na especificação continuam propostas.

**D22 — organização do repositório, solicitada em 29/10/2026:** agrupar todo o código da aplicação e suas ferramentas em `FinDesk-Project/`; manter documentos, anotações e contexto fora dela, na raiz e em `docs/`. Git continua na raiz, sem repositório aninhado ou pacote npm de redirecionamento. Código, assets, testes e configurações mantêm suas relações internas. Comandos npm passam a ser executados dentro da aplicação. Reorganização anterior à F01a, sem autorização de avanço funcional.

**D23 — SQLite local confirmado na F01a, 29/10/2026:** após comparação pesquisada SQLite/MySQL, Gabriel escolheu “SQLite local (recomendado)”. Confirma o motor para o uso local; driver, local dos arquivos, separação/restauração, backup e credenciais não foram decididos nessa pergunta. Comparação e sondagem do runtime no [ADR 0002](adr/0002-sqlite-local-proposto.md). Nenhum banco foi criado ou biblioteca instalada.

**D24 — método padrão dos gastos confirmado na F01a, 29/10/2026:** Gabriel escolheu “Parcelas por fatura (recomendado)” para resumo e relatórios. Compra de 1.200 em 6x aparece como 200 em cada fatura; total contratado de 1.200 na data da compra permanece como outra visão. Pagamento da fatura não vira outro gasto. Não define sozinho alocação em ciclos salariais, estornos por período ou fluxo de caixa; detalhar nas entregas dependentes.

**D25 — acesso ao SQLite e worker, confirmado na F01c em 29/10/2026:** após prova no Electron real e explicação de que a API é release candidate, Gabriel escolheu “API incluída + worker dedicado (recomendado)”. Usar node:sqlite no lado privilegiado, fora da thread principal. Não habilitar Node/Web Workers privilegiados no renderer. Prova e limites no ADR 0002; revalidar em atualizações do runtime, sem driver externo instalado.

**D26 — diretório de dados, confirmado na F01c:** Gabriel escolheu “LocalAppData\\FinDesk\\data (recomendado)”, isto é, `%LOCALAPPDATA%\FinDesk\data`, fora do repositório. Não usar a pasta Roaming padrão do Electron para esses bancos por decisão unilateral. Esta avaliação criou apenas bancos temporários; o caminho escolhido ainda não foi utilizado pela aplicação.

**D27 — restauração, confirmado na F01c:** Gabriel escolheu “Restaurar dados e manter preferências/layout (recomendado)”. Demonstração separada dos dados pessoais futuros; restaurar repõe somente os fatos fictícios. Preferências/layout permanecem; restaurar layout é ação distinta. A composição da seção em Configurações foi posteriormente confirmada em D28/D29.

**D28 — seção de dados, confirmada na F01c.3:** Gabriel escolheu “Entre Integrações e Identidade (recomendado)”. Configurações recebe a seção compacta Dados de demonstração, com disponibilidade do armazenamento e ação Restaurar dados. Falha é apresentada e a restauração fica indisponível.

**D29 — confirmação inline, confirmada na F01c.3:** Gabriel escolheu “Confirmação na própria seção (recomendado)”. Texto proposto aceito: “Repor os dados fictícios? Preferências e layout serão mantidos.” Ações Cancelar e Restaurar, sem modal adicional. D27 continua definindo o alcance da operação; não há nova escolha de exclusão de dados pessoais.

**D30 — composição da F02a, confirmada:** Gabriel escolheu composição compacta: saldo à esquerda, importação/conta/moeda à direita, submenus e período abaixo; reorganizar controles em janela estreita.

**D31 — conta inicial, confirmada:** Gabriel escolheu lembrar a última conta, com Nubank de demonstração na primeira abertura. Preservar a seleção entre submenus e nas próximas aberturas; não salvar o mês histórico como preferência.

**D32 — entrega incremental da F02, confirmada:** começar pelo calendário e contexto compartilhado; ciclos de salário/cartão ficam indisponíveis com indicação breve nessa primeira fatia. D37/D38 posteriormente autorizam a primeira implementação com datas salvas e definem seu comportamento, sem encerrar configuração/recorrências.

**D33 — câmbio da demonstração, confirmado:** usar a cotação fictícia do cenário v1, 1 USD = 5 BRL em 29/10/2026, claramente identificada. Oferecer Original/BRL/USD e Todas as contas, com total convertido somente em moeda comum. Não há provedor real escolhido. Critérios em [financas/ESTRUTURA.md](financas/ESTRUTURA.md).

**D34 — revisão do saldo e seletores, solicitada por Gabriel:** retirar os textos visíveis “Saldo em conta · …” e “Saldo na referência fictícia de …”; apresentar o saldo em card, com ícone de carteira no canto. Banco/conta e moeda passam a botões circulares com marca/bandeira. Demonstração permanece identificada no título e a cotação fictícia continua explícita quando há conversão; contexto/data podem permanecer nos nomes acessíveis, sem repetir parágrafos.

**D35 — opções soltas com expansão, confirmada por Gabriel:** ao abrir, círculos descem deslizando, sem caixa/fundo do seletor. Não é roda/carrossel e a “rolagem” descreve o movimento de expansão. Ao passar o mouse, cada círculo se alonga lateralmente e revela o nome dentro do próprio botão de pontas bem arredondadas; o foco por teclado oferece o mesmo acesso. Sem tooltip separado para substituir essa interação. Preservar seleção/persistência e os estados já aprovados. Novos controles financeiros devem partir dessa direção, sem adiar a interação própria para o fim do protótipo.

**D36 — revisão seguinte do cabeçalho, solicitada por Gabriel:** saldo com fundo uniforme, sem degradê, e altura um pouco maior. Conta/moeda não repetem a opção selecionada na lista; gatilho fechado mantém somente hover, opções abertas continuam expandindo lateralmente. Período passa a três botões quadrados com cantos arredondados, calendário/cofre com moeda/cartão, mutuamente exclusivos e calendário inicial. A disposição foi esclarecida e substituída por D39; colocar ações no título e intervalo abaixo dos botões foi interpretação rejeitada do Codex, não decisão de Gabriel.

**D37 — primeira ligação dos ciclos, confirmada por Gabriel:** usar somente datas fictícias já salvas, sem gerar ausentes. Salário segue a data prevista até a véspera da próxima (regra já confirmada). Cartão vai do dia seguinte ao fechamento anterior até o próximo fechamento, incluindo este dia; vínculos observados de compras/faturas preservados. Modos dependem da conta selecionada; Todas as contas ou falta de datas necessárias tornam o modo indisponível, com motivo no hover/foco. Configuração de recorrência, dias úteis e meses curtos gerados permanece para etapa própria.

**D38 — troca de conta sem ciclo, confirmada por Gabriel:** “Troca para o calendário sem avisar, pois se não está disponível não tem o que fazer”. Se a nova conta não suporta o modo salário/cartão ativo, voltar automaticamente ao calendário, sem aviso. Isso substitui a recomendação do Codex de manter o modo indisponível e não deve ser novamente tratado como pergunta em aberto.

**D39 — posição dos grupos, esclarecida por Gabriel:** somente calendário/salário/cartão ficam em coluna ao lado do card de saldo; a expansão do intervalo fica à direita do botão ativo. Ações de importar/banco/moeda permanecem juntas, lado a lado, no canto anterior; não vão para a linha do título. Preservar posição e largura do saldo, com o aumento discreto de altura e fundo uniforme pedidos em D36. A referência a duas colunas foi esclarecida, não aprovada. Em janela estreita, reacomodar o período sem esmagar saldo/intervalo ou mover as ações para o título.

**D40 — calendário recolhível, solicitado por Gabriel:** retirar a linha de datas do calendário, deixando mês/ano e navegação alinhados à altura do botão (44 px). Selecionar Calendário não abre imediatamente o seletor: aparece um pequeno retângulo com seta à direita, que expande/recolhe a seleção do mês. Recolher preserva o mês/contexto, sem alterar fatos ou preferências. Outros modos mantêm os intervalos salvos já acordados; não ampliar essa alteração sem solicitação. As datas do calendário continuam disponíveis na descrição acessível, sem linha visível.

**D41 — expansão dos três períodos, revisão solicitada por Gabriel:** aba menor somente na largura (20 px), mantendo 44 px de altura tanto fechada quanto aberta. A seta acompanha a extremidade direita durante a expansão/retração e, aberta, fica em botão separado do seletor por 8 px. Calendário, salário e cartão iniciam recolhidos e compartilham o comportamento; nenhum mostra a linha de datas. Intervalos completos permanecem no contexto e na descrição acessível. Escape recolhe com retorno de foco, sem alterar o período. Ícone salarial passa a cofrinho recebendo moeda. Remover a linha divisória entre submenus e conteúdo, preservando a indicação do submenu ativo. Sem alteração financeira ou dos demais grupos do cabeçalho.

**D42 — preferência de período, confirmada por Gabriel:** Configurações → Finanças → Período padrão oferece três botões com ícone e nome (Calendário, Salário e Cartão), salvando ao selecionar. Sem botão Salvar.

**D43 — aplicação da preferência, confirmada por Gabriel:** aplicar somente na próxima abertura do FinDesk, preservando modo/intervalo da consulta atual. Conta incompatível abre no calendário sem aviso e conserva a preferência salva. Trocas temporárias em Finanças não alteram o padrão. A escolha não gera datas nem configura fontes/recorrências.

**D44 — local dos ajustes de ciclos, confirmado por Gabriel:** ampliar Configurações → Finanças com uma área por conta, que abre os ajustes de salário e cartão ao clicar. Preservar o cabeçalho financeiro enxuto.

**D45 — referência salarial mensal, confirmada por Gabriel:** configurar conta de recebimento e dia fixo mensal, mantendo separado o recebimento efetivo. Meses curtos e dias úteis ainda dependem de respostas antes de gerar datas.

**D46 — cartão de referência, confirmado por Gabriel:** escolher um cartão de referência por conta para o período global. Consultar outro cartão no submenu não muda essa referência nem o período global. Nenhum cartão adicional pode ser escolhido arbitrariamente.

**D47 — mês curto na regra salarial, confirmado por Gabriel:** usar o último dia disponível quando o dia-base 29–31 não existir; manter o dia-base nos meses seguintes.

**D48 — dias não úteis, confirmado por Gabriel:** manter o dia civil configurado sem ajuste automático de sábados, domingos ou feriados nesta fatia. Não introduzir serviço de feriados.

**D49 — prioridade das datas salariais, confirmada por Gabriel:** uma data prevista explicitamente confirmada prevalece no mês correspondente; gerar pela regra mensal apenas onde faltar data, sem apagar ou substituir datas existentes. Recebimento efetivo continua independente.

**D50 — controles e gravação dos ciclos, confirmados por Gabriel:** grade de dias 1–31 para salário e botões com finais dos cartões, dentro da área por conta. Salvamento automático ao selecionar; não adicionar Salvar ajustes.

**D51 — aplicação dos ajustes de ciclo, confirmada por Gabriel:** dia salarial e cartão de referência passam a valer imediatamente após salvar com sucesso. Isso não altera D43: a preferência de modo padrão continua sendo aplicada na próxima abertura.

**D52 — alcance da geração salarial, confirmado por Gabriel:** gerar a partir do ciclo que contém a referência atual e para os futuros; anteriores somente onde existirem datas confirmadas. Não preencher histórico ausente nem criar receitas/valores. Datas confirmadas continuam prioritárias conforme D49.

**D53 — ajuste dos botões de período, solicitado por Gabriel:** retirar a dica visual que apenas mostra o nome do modo. Clicar no botão já selecionado alterna abrir/recolher o seletor; a setinha continua oferecendo a mesma ação. Escolher outro modo mantém a seleção exclusiva e o início recolhido. Nomes acessíveis permanecem; explicações de indisponibilidade continuam conforme D37. Sem alteração de dimensões, regra financeira ou preferência persistida.

**D54 — alteração visual rejeitada e revertida por Gabriel:** a tentativa de aumentar os ícones e suavizar a moldura não foi aprovada. Restaurados tamanho, bordas e fundo anteriores. Interações D53 permanecem; não tratar a proposta visual rejeitada como direção aprovada.

**D55 — primeira experiência de cards, confirmada por Gabriel:** F03a usa o Geral com Categorias, Evolução e Próximos compromissos em estado de protótipo, sem cálculos/gráficos funcionais. Não criar prévia separada nem antecipar metodologias das etapas seguintes.

**D56 — posicionamento dos cards, confirmado por Gabriel:** encaixe em grade para posição e dimensões, sem sobreposição. Não adotar posicionamento livre.

**D57 — controles dos cards, confirmado por Gabriel:** alças e controles sempre disponíveis. Gabriel escolheu essa opção em lugar do modo Organizar recomendado; não exigir ativar esse modo para mover/redimensionar.

**D58 — redimensionamento dos cards, confirmado por Gabriel:** alça sempre visível no canto inferior direito para largura/altura, com encaixe na grade, acompanhada de opções de tamanho acessíveis por clique/teclado. Não limitar a experiência somente a tamanhos predefinidos.

**D59 — salvamento/restauração do layout, confirmado por Gabriel:** salvar automaticamente ao terminar arraste ou ajuste de tamanho; Restaurar layout com confirmação na própria página. Sem botão Salvar layout obrigatório.

**D60 — foco temporário do card, confirmado por Gabriel após esclarecimento:** o card ocupa a área de conteúdo do Geral, com os demais temporariamente ocultos e cabeçalho/filtros/submenus utilizáveis. Voltar ou Escape restaura posições/tamanhos e foco anteriores. Não abrir modal nem salvar esse foco como dimensão de layout.

**D61 — limpeza do cabeçalho dos cards, solicitada por Gabriel:** remover o título Geral e o selo Protótipo acima dos cards. Preservar a região acessível Cards do Geral e a ação Restaurar layout. Os estados dos conteúdos ainda não implementados continuam explícitos dentro dos cards.

**D62 — arraste pelo corpo do card, confirmado por Gabriel:** pressionar e mover alguns pixels inicia o arraste, sem espera de um segundo. Fundo, título e conteúdo comum permitem mover; botões, links, campos, seletores, sliders e regiões explicitamente interativas preservam seus gestos. Remover a alça de três pontos e o menu de opções de tamanho. Substitui essas partes de D57/D58; controles continuam disponíveis sem modo Organizar.

**D63 — canto e foco dos cards, solicitado por Gabriel:** redimensionar pelo canto inferior direito com traço grosso acompanhando a borda, sem ícone de seta. Duplo clique no corpo comum do card entra/sai do foco temporário de D60; Escape também retorna. Remover botão de expansão e opções de tamanho por menu. Teclado preservado: setas movem; Shift + setas ajustam tamanho; Enter/espaço entra/sai do foco; setas na alça ajustam tamanho.

**D64 — redimensionamento fluido e adaptação do vizinho, solicitado por Gabriel:** acompanhar o mouse continuamente, sem saltos inteiros de coluna/altura. O card vizinho cede largura até o mínimo de conteúdo antes de mudar de linha. Ao mudar de linha, recupera a largura preferida anterior à compressão; a adaptação temporária não sobrescreve sua preferência. Mantém organização alinhada, sem sobreposição, e salvamento ao terminar o gesto. Substitui o ajuste rígido de dimensões de D56/D58.

**D65 — confirmação de layout no próprio botão, solicitada por Gabriel:** primeiro clique em Restaurar layout muda o mesmo botão para “Restaurar layout?”; segundo clique confirma. Retirar a seção separada de confirmação. Escape, perda de foco ou clique fora cancelam sem restaurar. Mantém restauração restrita ao layout.

**D66 — altura inicial dos cards, solicitada por Gabriel:** Categorias e Evolução começam um pouco mais altos. Ajuste local: de 304 para 344 px (+40 px); Próximos compromissos permanece em 304 px. O novo padrão vale para ausência de layout salvo e restauração explícita, preservando tamanhos já escolhidos.

**D67 — arraste da navbar pelo fundo, solicitado por Gabriel:** retirar os três pontos e iniciar o encaixe ao pressionar e mover no fundo da navbar, preservando links/botões e a prévia nas quatro bordas. Sem redimensionar a navbar. Manter a alternativa de posições por teclado/menu contextual no próprio painel, sem novo botão visível.

**D68 — cursor de movimento, solicitado por Gabriel:** cards e navbar usam cursor comum ao passar o mouse ou pressionar sem mover. Mostrar a mão de arraste somente depois de iniciado o movimento e restaurar ao terminar/cancelar. Controles internos e canto de redimensionamento preservam seus cursores próprios.

**D69 — resposta visual da navbar durante o arraste, solicitada por Gabriel:** destacar em verde a borda da navbar enquanto estiver em movimento e a área de destino quando houver uma borda válida sob o ponteiro. Retirar os destaques ao soltar/cancelar; manter a prévia sem texto e confirmação somente ao soltar.

**D70 — arraste livre visual e inserção de cards, solicitado por Gabriel:** durante o gesto, o card acompanha o mouse por toda a janela, inclusive fora da área de conteúdo. Encaixe continua restrito à organização válida dos cards. Oferecer inserção antes/depois do vizinho e nas extremidades das linhas, com espaço de destino e deslocamento dos demais durante o gesto, como reorganização de aplicativos no celular. Soltar fora da área válida ou cancelar restaura o layout anterior. Preservar redimensionamento adaptativo, foco por duplo clique, teclado e salvamento somente ao terminar.

**D71 — troca e inserção coexistem, esclarecido por Gabriel:** sobrepor o ponteiro a outro card propõe troca direta entre os dois, preservando a ordem dos demais. Continuar até ultrapassar a borda do destino passa a inserção, empurrando os intermediários. As duas ações devem ter prévia e coexistir com o arraste livre visual de D70; não substituir troca por inserção. Usar a geometria inicial para manter destinos estáveis durante o deslocamento visual.

**D72 — posicionamento nos espaços livres da linha, solicitado por Gabriel:** permitir deslocamento horizontal contínuo de um card no espaço vazio da própria linha, incluindo esquerda, centro e direita, sem sobreposição. Preservar os outros cards e a organização vertical; arrastar de outra linha continua acionando troca/inserção/empurrão existentes. Preferência horizontal é salva e se adapta à largura disponível, sem substituir o fluxo atual.

**D73 — adaptação somente ao crescer, esclarecido por Gabriel:** diminuir largura/altura de um card não deve comprimir os demais nem puxar cards de outra linha para cima. Somente crescimento horizontal que invade a linha existente pode fazer os vizinhos cederem largura; novas linhas continuam protegidas. Preservar os gestos de organização, posicionamento livre da linha e restauração de largura preferida quando um vizinho precisa descer.

**D74 — alinhamento e espaçamento da interface, solicitado por Gabriel:** centralizar a coluna de períodos na altura do saldo; aproximar o conteúdo geral do topo preservando o acesso Sobre no mesmo lugar; Restaurar layout na linha dos submenus de Finanças, reduzindo o espaço até os cards. Manter confirmação no próprio botão e comportamento nas janelas estreitas.

**D75 — assistência leve de altura, solicitada por Gabriel:** ao redimensionar a altura perto da altura de um card vizinho da mesma linha, oferecer encaixe suave com guia discreta. Continuar o arraste deve liberar o encaixe; sem alterar a altura dos vizinhos ou as regras D73. Ajuste local inicial: captar a até 8 px e liberar ao afastar mais de 12 px.

**D76 — área de encaixe da navbar ampliada, solicitada por Gabriel:** reconhecer a borda pretendida com o ponteiro mais afastado, mantendo prévia verde, decisão ao soltar e cancelamento. Ajuste local: ampliar a faixa de 64 para 128 px, escolhendo a borda mais próxima.

## Escolhas de implementação dentro da arquitetura estabelecida

Não são novas decisões de produto nem uma troca de stack. Detalhes em [ARCHITECTURE.md](ARCHITECTURE.md) e [ADR 0001](adr/0001-base-desktop.md).

- Um repositório e um pacote npm privado, sem monorepo de pacotes ou backend HTTP local de aplicação.
- Componentes Angular standalone, detecção OnPush e signals para o pequeno estado de apresentação; sem biblioteca adicional de estado global.
- Rotas carregadas sob demanda e localização por hash para recarregar páginas do build local.
- Contratos `shared/desktop-api.ts` e `shared/storage-api.ts`: versão e operações específicas de armazenamento, sem IPC/SQL/caminhos genéricos. Revalidação no principal e worker; dados demo/preferências em arquivos separados.
- Electron isolado e com sandbox; conteúdo de produção por protocolo local restrito, sem `file://` como origem da interface.
- Tokens semânticos e preset da versão MIT de PrimeUIX para PrimeNG pontual. Fontes do sistema, sem downloads de fontes, analytics ou telemetria do app.
- npm e lockfile; TypeScript estrito, ESLint, Prettier, testes de segurança e teste de navegação no Electron.
- F01b concretiza a representação apresentada na F01a em `FinDesk-Project/domain/`, sem frameworks/I/O: centavos seguros e razões BigInt para apresentação, datas civis e fatos/vínculos observados. Fixtures de demonstração ficam em `fixtures/financas/`, fora de banco e interface. Contratos de compra/parcela/previsão são distintos de movimento de caixa. Não é implementação de relatório ou ciclo bancário.

## Propostas do Codex

- SQLite/API/worker e diretório confirmados em D23/D25/D26. F01c.2 implementa o armazenamento mínimo. Escolha técnica: agregado financeiro v1 em JSON canônico validado dentro de SQLite, separado das preferências; evita antecipar tabelas por entidade e mantém a transação dos vínculos. Normalização futura exige migração versionada. Detalhes em DATA_MODEL e ADR 0002.
- A base visual será mantida com conteúdo enxuto, conforme D12. Os estudos A/B são históricos; a logo original agora está aplicada conforme D10. Ver [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).
- F02a concretiza contexto/cabeçalho; D34–D39 revisam a interação e autorizam a primeira fatia de ciclos sobre datas salvas. Próxima proposta: configuração de fontes/recorrências e preferência de período, discutindo as pendências restantes em PERIODOS. As regras já respondidas não voltam ao estado de pergunta em aberto.

## Pesquisas realizadas e manutenção

As versões estão fixadas em [package.json](../FinDesk-Project/package.json) e [package-lock.json](../FinDesk-Project/package-lock.json). Compatibilidade foi conferida na documentação oficial e nos `peerDependencies` publicados, seguida de instalação e build locais. Node.js instalado: 24.21.0; TypeScript: 5.9.3; Angular: 21.2.25; CLI/build: 21.2.29; PrimeNG: 21.1.10; PrimeUIX Themes: 2.0.3; Electron: 45.1.0.

Na pesquisa, PrimeNG 22.1.4 trouxe licença PrimeUI com chave e renovação anual da modalidade gratuita. A versão 21.1.10 Community preserva MIT, e foi a opção escolhida por Gabriel após apresentação das alternativas. Não há assinatura ou chave de licença criada pelo projeto. Atualizar o major de PrimeNG exige nova análise de licença e compatibilidade.

Fontes consultadas em 28/10/2026:

- [Compatibilidade Angular/Node/TypeScript](https://angular.dev/reference/versions).
- [Suporte e LTS do Angular](https://angular.dev/reference/releases).
- [Licença oficial PrimeNG 21.1.10](https://raw.githubusercontent.com/primefaces/primeng/21.1.10/LICENSE.md).
- [Pacote publicado PrimeNG 22.1.4, cujo LICENSE.md foi inspecionado](https://registry.npmjs.org/primeng/-/primeng-22.1.4.tgz).
- [Segurança do Electron](https://www.electronjs.org/docs/latest/tutorial/security) e [política de suporte](https://www.electronjs.org/docs/latest/tutorial/electron-timelines).
- [IPC e preload](https://www.electronjs.org/docs/latest/tutorial/ipc).
- [Barras de janela](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar).

**D77 — registros da F04a, confirmado por Gabriel em 31/10/2026:** movimentos efetivos da conta primeiro, incluindo recebimentos, despesas, transferências próprias, pagamentos de fatura e aportes, identificados por tipo. Compras/parcelas do cartão ficam separadas nesta entrega. Não altera D24 nem transforma liquidações/transferências/aportes em consumo.

**D78 — composição da F04a, confirmado por Gabriel em 31/10/2026:** lista por dia em card de largura disponível, com busca/filtros compactos por tipo/categoria e filtros removíveis; conta/moeda/período no cabeçalho existente. Agrupamento e análises permanecem F05/F07.

**D79 — detalhes da F04a, confirmado por Gabriel em 31/10/2026:** abrir/recolher a própria linha, mantendo contexto; consulta apenas. Cadastro/edição permanecem F06. Critérios em [EXTRATO.md](financas/EXTRATO.md).

**D80 — apresentação revisada de Movimentações, confirmado por Gabriel:** substituir a moldura única por movimentos individuais em coluna no modo Cards e linhas compactas no modo Lista, alternados por dois botões quadrados junto de Extrato. Ícones em quadrados arredondados. Substitui a parte visual correspondente de D78; conta/moeda/período e filtros continuam.

**D81 — seleção por arraste, confirmado por Gabriel:** arrastar para a direita mantém o original no extrato com marca de selecionado e exibe sua versão expandida na análise. Um ID não é contado duas vezes; itens distintos parecidos continuam distintos. Remover da seleção não altera fatos. Alternativa por clique/teclado acompanha o gesto.

**D82 — seleção vinculada à consulta, confirmado por Gabriel:** ao trocar conta/período/busca/filtros, retirar da seleção os itens que deixaram de pertencer à consulta e recalcular. Não manter itens fixados entre contextos. Troca Cards/Lista não perde seleção/filtros; subtotais respeitam tipo e moeda.

**D83 — composição completa reforçada por Gabriel:** análises de maior gasto/aumento/redução/desvio no topo, extrato e agrupamento no centro, gráficos comparativos por categoria/evolução abaixo, organização dinâmica salva. Clique na análise filtra as visualizações com indicação removível. A seleção à direita acrescenta uma interação e não elimina agrupamento/gráficos do plano. Valores ilustrativos não são resultados confirmados dos dados existentes nem aprovação de metodologia comparativa. Critérios em [EXTRATO.md](financas/EXTRATO.md).

**D86 — revisão de cores e rolagem, solicitado por Gabriel:** ícones neutros, valores com cores de fluxo. Barra da Lista somente onde o conteúdo exceder o espaço; adaptar colunas à largura real em vez de impor largura mínima desnecessária.

**D87 — redimensionamento da Lista, solicitado por Gabriel:** mesmo canto grosso do Geral para aumentar/diminuir o bloco. Implementação segue o padrão já confirmado de organização salva D83: largura/altura ajustáveis, seleção preservada, análise com mínimo lateral, tamanho próprio separado do layout do Geral. Critérios e limites em [EXTRATO.md](financas/EXTRATO.md).

**D84 — cores do fluxo no extrato, solicitado por Gabriel:** saídas em vermelho e entradas em verde, mantendo sinais/valores e distinção entre consumo, transferência, fatura e aporte. Zero permanece neutro.

**D85 — modo Lista em tabela, solicitado por Gabriel:** seguir a referência enviada com cabeçalho de colunas, registros compactos separados por linhas, data por item, descrição expansível, categoria em etiqueta e valor à direita. Preservar seleção/arraste e o modo Cards. Limitação verificada no código: os fatos não informam meio específico; nesta implementação mostramos a conta conhecida, sem inventar Débito/Crédito/Pix ou acrescentar compras do cartão.

**D88 — total da seleção, solicitado por Gabriel:** mostrar um total além dos subtotais de tipo. Implementação soma os movimentos selecionados com os sinais, preservando moedas e IDs; no exemplo enviado, −R$ 619,90, dos quais R$ 159,90 são despesas, R$ 260 fatura e R$ 200 aporte. Total da seleção representa o fluxo desses registros; não altera as exclusões dos indicadores de consumo.

**D89 — composição da F05a, confirmado por Gabriel:** 70% à esquerda para consulta e 30% à direita para a seleção por arraste. Substitui a proposta do Codex de três áreas. A referência inicial a extrato/soma na seleção foi esclarecida em D92/D93: Extrato completo permanece distinto da seleção manual.

**D90 — alcance do agrupamento, confirmado por Gabriel:** todos os movimentos da consulta, com hierarquia de categoria/estabelecimento nas despesas e grupos próprios para os demais tipos, preservando classificação financeira.

**D91 — abrir e filtrar, confirmado por Gabriel:** setinha abre/recolhe; nome/total aplica filtro. D92/D93 confirmam que o filtro atua na consulta à esquerda, sem preencher a seleção manual da direita.

**D92 — seleção da F05a continua manual, confirmado por Gabriel:** nome/total do grupo filtra a consulta à esquerda; direita mantém apenas os itens arrastados/selecionados. Aplicar D82 aos itens fora do filtro, sem preenchimento automático com o grupo inteiro.

**D93 — Extrato e Agrupamento distintos, confirmado por Gabriel:** alternar essas duas visualizações nos 70% à esquerda, com Cards/Lista no Extrato. Nome do grupo abre o Extrato filtrado nessa área. Direita (30%) continua Seleção para análise e soma. Corrige a interpretação anterior que chamava a seleção de extrato completo. Critérios em [AGRUPAMENTO.md](financas/AGRUPAMENTO.md).

**D94 — revisão do agrupamento em cards, solicitada por Gabriel:** substituir a árvore/pastas por grade com ícone, nome e total. Clique expande os lançamentos do agrupamento na mesma página; retirar filtro compartilhado/troca para Extrato ao clicar no grupo. Abrir um card não restringe a consulta nem remove itens da Seleção. Substitui essa parte de D91–D93.

**D95 — expansão na grade, confirmada por Gabriel:** um card aberto por vez, ocupando a largura da grade nos 70% à esquerda. Outros cards permanecem visíveis e se acomodam; abrir outro recolhe o anterior. Ao recolher, volta ao tamanho compacto. Expansão temporária, preservando Seleção e layout salvo.

**D96 — extrato direto no card, confirmado por Gabriel:** categoria expandida mostra lançamentos separados por pequenos títulos de estabelecimento e subtotais, sem segunda etapa para abrir o estabelecimento. Exemplo Transporte → Uber, R$ 60 → duas corridas. Critérios em [AGRUPAMENTO.md](financas/AGRUPAMENTO.md).

**D97 — expansão de toda a área esquerda, solicitada por Gabriel:** card aberto ocupa a largura e altura disponíveis dos 70%, ocultando temporariamente os outros. Poucos registros deixam espaço vazio; excesso usa rolagem interna. Recolher restaura a grade sem salvar dimensões da expansão. Substitui a parte de D95 que mantinha outros cards visíveis na expansão.

**D98 — agrupamento arrastável à Seleção, confirmado por Gabriel:** arrastar o card cria um bloco do agrupamento à direita, com seus lançamentos dentro e controles de recolher/remover o bloco inteiro. Total continua por IDs únicos, incluindo os já selecionados individualmente. Critérios de contexto, remoção e alternativa por teclado em [AGRUPAMENTO.md](financas/AGRUPAMENTO.md).

**D99 — limpar Seleção sem deslocar a página, solicitado por Gabriel:** preservar a posição da consulta ao limpar itens/blocos; o foco de retorno não pode rolar o conteúdo para baixo. Continuar removendo apenas a seleção da execução.

**D100 — switch Extrato/Agrupamento, solicitado por Gabriel:** manter tamanho/tipografia atuais, substituindo a apresentação de abas sublinhadas por um controle com indicador deslizante. Alternar por clique, arraste e teclado; manter contexto/seleção, retorno/cancelamento do arraste e alternativa com movimento reduzido. No acabamento posterior solicitado, centralizar os rótulos e ampliar apenas o espaço horizontal, mantendo altura/fonte; foco interno sem invadir a opção vizinha. Sem nova preferência ou dependência.

**D101 — primeira fatia de categorias, confirmada por Gabriel em 05/11/2026:** F05b.1 implementa catálogo com criação/renomeação, ícone/cor e classificação individual de despesas. Reclassificação por estabelecimento com prévia e regras futuras ficam para entregas posteriores, sem aplicação em massa nesta fatia.

**D102 — acesso contextual a categorias, confirmado por Gabriel em 05/11/2026:** botão Categorias no Agrupamento abre painel à direita; detalhes da despesa permitem escolher/criar categoria. Painel ocupa temporariamente a Seleção, mantém os itens e os devolve ao fechar. Critérios em [CATEGORIAS.md](financas/CATEGORIAS.md).

**D103 — restauração das personalizações fictícias, confirmada por Gabriel em 05/11/2026:** Restaurar dados de demonstração repõe também catálogo e classificações manuais da demo, mantendo preferências/layout. Confirmação identifica esse alcance; restauração atômica, sem afetar os arquivos pessoais futuros.

**D104 — tamanho dos textos do switch, solicitado por Gabriel em 06/11/2026:** Extrato/Agrupamento usa fonte de 13 px, igual ao tamanho dos submenus de Finanças. Altura, espaçamento interno e comportamento do switch preservados. Acabamento aprovado junto da F05b.1 antes de commit/push.

**D105 — alcance da F05b.2, confirmado por Gabriel em 07/11/2026:** reclassificação por estabelecimento somente na consulta atual, respeitando todos os filtros de conta/período/busca/tipo/categoria. Lançamentos fora dela não são incluídos. Prévia antes de aplicar; regras futuras continuam separadas.

**D106 — preservação na F05b.2, confirmada por Gabriel em 07/11/2026:** preservar classificações manuais por padrão, com opção explícita de incluí-las na prévia, inclusive a escolha manual Sem categoria. Critérios em [CATEGORIAS.md](financas/CATEGORIAS.md).

**D107 — acesso da reclassificação, solicitado por Gabriel em 07/11/2026:** substituir o texto clicável nos detalhes por ícone entre a seta de expansão e o + da despesa, mantendo toda a lógica e o painel existentes. Aplicar em Cards/Agrupamento e disponibilizar na área de ações da Lista; na Seleção, junto da remoção. Nome acessível e tooltip Reclassificar estabelecimento; não exigir expansão prévia.

**D108 — alcance das regras futuras, confirmado por Gabriel em 07/11/2026:** a regra por identidade de estabelecimento vale para todas as contas. Substitui a recomendação inicial do Codex de limitar à conta da despesa. Não modifica D105, que continua limitando a reclassificação dos registros existentes à consulta atual.

**D109 — categoria da fonte e regra do usuário, esclarecido por Gabriel em 07/11/2026:** usar a regra do estabelecimento quando já estiver estabelecida; sem essa regra ou classificação no sistema, aproveitar a categoria informada pela fonte. Aplicação: classificação individual explícita → atribuição da regra → categoria da fonte → Sem categoria. Ausência de categoria não equivale à escolha individual explícita Sem categoria, cuja prioridade manual continua preservada. Origem e categoria original não são sobrescritas.

**D110 — significado de futuro, confirmado por Gabriel em 07/11/2026:** registros recebidos/cadastrados após salvar a regra são elegíveis, incluindo movimentos de data antiga que entrarem depois. Salvar uma regra não reclassifica os registros já conhecidos. Data civil da despesa não substitui a ordem de entrada no aplicativo.

**D111 — organização da F05b.3, confirmada por Gabriel em 07/11/2026:** manter o ícone de etiquetas com Lançamentos atuais / Próximos lançamentos no painel. A primeira opção preserva o lote F05b.2; a segunda permite salvar regra. Categorias no Agrupamento recebe área Regras com estabelecimento → categoria, Editar e Pausar/Ativar.

**D112 — edição e ativação de regras, confirmada por Gabriel em 07/11/2026:** editar, pausar ou reativar afeta somente os próximos registros recebidos, preservando categorias já aplicadas. Pausar deixa os novos registros usarem a categoria da fonte. Alterar registros anteriores continua exigindo aplicação em lote com prévia.

**D113 — composição da F06a, confirmada por Gabriel em 07/11/2026:** botão “+ Nova despesa” nos controles de Movimentações, disponível em Extrato e Agrupamento. Painel à direita ocupa temporariamente a Seleção, com seus itens preservados ao fechar. Todos os campos no mesmo painel: valor/data destacados, conta/descrição/estabelecimento/categoria abaixo e Salvar/Cancelar ao final; sem divisão em duas etapas.

**D114 — estabelecimentos no cadastro, confirmado por Gabriel em 07/11/2026:** escolher os existentes e cadastrar novos por ação explícita “Criar estabelecimento”. Campo opcional; selecionar Uber reutiliza sua identidade/regra, e escrever Uber apenas na descrição não associa automaticamente. Novos estabelecimentos precisam de identidade e nome persistidos; não inferir fusão por descrições parecidas.

**D115 — cadastro fora dos filtros, confirmado por Gabriel em 07/11/2026:** salvar mantém a consulta atual. Quando o novo registro ficar fora dela, informar “Despesa salva fora dos filtros atuais” e oferecer Ver lançamento. Só essa ação ajusta a consulta para exibi-lo, com a possível poda de Seleção conforme D82, apresentada na pergunta. Não mudar filtros automaticamente a cada cadastro.

**D116 — datas da F06a, confirmadas por Gabriel em 07/11/2026:** manter a referência fixa da demonstração. Data inicial do cadastro e limite superior seguem snapshot.asOf (29/10/2026 na fixture atual); aceitar somente datas posteriores à abertura da conta (01/10–29/10 nas contas atuais). Informar a referência no formulário. Não avançar relógio, cobertura, ciclos ou mês inicial com a data real.

**D117 — acesso à F06b, confirmado por Gabriel em 07/11/2026:** lápis no cabeçalho das despesas cadastradas manualmente no FinDesk, depois de etiquetas e antes do + de seleção. Abre painel direito “Editar despesa” com campos preenchidos, Salvar alterações/Cancelar e Seleção preservada ao fechar. Não oferecer edição de fatos de arquivo/integração nesta fatia.

**D118 — troca de conta na F06b, confirmada por Gabriel em 07/11/2026:** permitir entre contas da mesma moeda, retirando o débito da origem e aplicando no destino numa única alteração do mesmo lançamento. Não reinterpretar BRL como USD nem introduzir conversão. Validar data também contra abertura da conta de destino e referência fixa D116.

**D119 — categoria na edição, confirmada por Gabriel em 07/11/2026:** iniciar em Manter categoria atual, com escolha manual explícita de outra categoria ou Sem categoria. Trocar estabelecimento ou editar valor/data não reaplica regras futuras. Não acrescentar Usar regra atual nesta fatia; atribuições já aplicadas e regras dos próximos registros continuam preservadas.

**D120 — acesso à F06c, confirmado por Gabriel em 07/11/2026:** lixeira no cabeçalho das despesas manuais do FinDesk, junto do lápis e antes do + de seleção. Não oferecer exclusão de fatos de arquivo/integração ou outros tipos nesta fatia.

**D121 — confirmação da exclusão, confirmada por Gabriel em 07/11/2026:** prévia no painel direito com descrição/data/conta/valor/categoria salvos e efeito no saldo; somente Confirmar exclusão executa. Cancelar/Escape mantém o registro. Não excluir por segundo clique sem prévia.

**D122 — recuperação persistente, confirmada por Gabriel em 07/11/2026:** área Excluídas acessível por botão em Movimentações, com lista no painel direito e Recuperar inclusive após reabrir. Dados guardados localmente ficam fora de saldo/totais enquanto excluídos. Recuperação devolve mesmo lançamento/classificação, sem reaplicar regra nova. Não remover definitivamente nesta fatia.

**D123 — ações compactas de despesas, confirmado por Gabriel em 07/11/2026:** Nova despesa e Excluídas aparecem apenas como + e lixeira, lado a lado em Movimentações (Extrato e Agrupamento). Nomes no hover e no foco por teclado, com rótulos acessíveis. Comportamento preservado.

**D124 — alcance da F07a, confirmado por Gabriel em 07/11/2026:** primeira entrega analisa somente despesas da conta, já conferíveis no Extrato/Agrupamento. Salários, transferências próprias, aportes e pagamentos de fatura ficam fora. Compras/parcelas do cartão permanecem na etapa própria com D24, sem somar liquidação novamente.

**D125 — composição inicial da F07a, confirmada por Gabriel em 07/11/2026:** quatro cards à vista acima de Extrato/Agrupamento e Seleção: Maior gasto, Maior aumento, Maior redução e Desvio do habitual. Reorganizar em linhas na janela estreita; clique investiga lançamentos com filtro visível/removível. Disponíveis nas duas visualizações. Gráficos inferiores seguem na próxima fatia; organização dinâmica e tamanho salvo continuam requisitos, sem faixa recolhível nesta escolha.

**D126 — referências da F07a, confirmadas por Gabriel em 07/11/2026:** período anterior para aumento/redução e média dos três anteriores para Desvio do habitual. Períodos em andamento usam dias equivalentes; regras de durações diferentes e histórico insuficiente ainda dependem de respostas. Não transformar referência ausente em zero.

**D127 — equivalência temporal da F07a, confirmada por Gabriel em 07/11/2026:** períodos encerrados comparam totais completos, exibindo datas/durações. Período em andamento compara a mesma quantidade de dias desde o início, limitada pelo menor intervalo envolvido; na média, aplicar o mesmo recorte aos três anteriores. Maior gasto usa todo o intervalo atual observado até a referência. Ciclos usam somente intervalos disponíveis, sem gerar histórico.

**D128 — histórico do habitual na F07a, confirmado por Gabriel em 07/11/2026:** exigir os três períodos anteriores com cobertura suficiente; não formar habitual com um ou dois. Aumento/redução podem funcionar com apenas o anterior completo. Histórico ausente ou incompleto não equivale a zero.

**D129 — base da demonstração na F07a, confirmada por Gabriel em 07/11/2026:** manter fatos/abertura/cobertura atuais. Em outubro, Maior gasto tem resultado e comparativos sem referência informam indisponibilidade. Cenários temporários validam resultados numéricos de aumento/redução/média. Não ampliar três meses fictícios nem migrar/restaurar a base para essa finalidade; referência fixa D116 mantida.

**D130 — ordenação da F07a, confirmada por Gabriel em 07/11/2026:** priorizar impacto monetário: maior aumento/queda em dinheiro; habitual destaca maior distância monetária da média, acima ou abaixo, identificando direção. Percentuais complementares quando a referência não é zero. Empates identificados, com desempate estável por nome da categoria.

**D131 — consulta e investigação na F07a, confirmadas por Gabriel em 07/11/2026:** cards respeitam conta/período/busca/tipo/categoria, aplicados igualmente aos períodos comparados. Clique acrescenta investigação removível aos lançamentos sem recalcular os cards pelo próprio clique. Alteração manual da consulta encerra investigação e recalcula; Seleção continua seguindo D82. Não ignorar filtros nos cards.

**D132 — revisão da F07a, solicitada por Gabriel em 07/11/2026:** substituir Ver cálculo por Ver extrato, abrindo o Extrato da categoria destacada, e aproveitar o espaço dos cards para gráfico comparando anterior e atual. Manter regras D127–D131, moedas/filtros e base demo D129; ausência de histórico não vira barra de valor zero. O gráfico compara anterior × atual também no habitual, cujo indicador continua identificado pela média de três. Datas/método permanecem acessíveis nos rótulos/descrição da comparação.

**D133 — extrato flutuante da F07a, solicitado por Gabriel em 07/11/2026:** Ver extrato abre uma janela sobre o aplicativo com os lançamentos da categoria, podendo ser fechada. Não aplicar filtro nem trocar a visualização por trás; preservar consulta, Seleção, foco/layout e rolagem ao fechar. Substitui a navegação/filtro por clique de D131/D132. Leitura reutiliza categoria/moeda/intervalo e consulta que formaram o resultado; fechamento por botão/Escape e retorno ao acionador.

**D135 — revisão visual da F07a, solicitada por Gabriel em 07/11/2026:** reduzir espaço/altura desnecessários dos cards; incluir escala numérica para orientação, substituir subidas a 90° por segmentos diagonais e sobrepor as duas séries no mesmo gráfico. Anterior em vermelho com seta própria; atual mantém sua cor. Cruzamentos refletem os dados, sem forçar a geometria. Altura padrão anterior das análises pode ser compactada, preservando ordem/largura/alinhamento e os demais layouts.

**D136 — histórico fictício adicional autorizado por Gabriel em 07/11/2026:** acrescentar setembro/2026 à demonstração para conferir a comparação no aplicativo. Substitui a restrição de D129 para esse mês. Recorrer a atualização versionada da seed, idempotente e atômica; recuar a referência de abertura das contas fictícias para 31/08 e ajustar o saldo inicial pelos débitos acrescentados, preservando saldos desde 30/09, cadastros, classificações, regras, recibos, excluídas e preferências/layout. Novos IDs seguem as regras de chegada D110; registros anteriores permanecem intactos. Sem dados reais, restauração ou ampliação para três meses. Habitual ainda exige três referências.

**D137 — hierarquia dos cards da F07a, solicitada por Gabriel em 07/11/2026:** variação monetária/percentual ao lado do valor total; altura padrão um pouco maior (3 unidades, aproximadamente 224 px, em lugar de 204 px); títulos Maior/Desvio menores e nome da categoria maior. Ícone/cor do catálogo da categoria no canto superior direito; Sem categoria usa etiqueta e indisponibilidade não inventa categoria. Em múltiplas moedas, cada categoria mantém seu ícone junto à sua linha para evitar sobreposição. Antigas alturas padrão 2,75/3,25 passam a 3 na apresentação; preservar ordem/largura/alinhamento e outras alturas personalizadas. Sem alteração de cálculo ou dados financeiros.

**D138 — espaço vertical e redimensionamento da F07a, solicitado por Gabriel em 07/11/2026:** aumentar a altura do card e do gráfico, separar o gráfico das demais informações e fazer o redimensionamento vertical também distribuir mais espaço. Padrão 4 unidades (~304 px), gráfico com pelo menos 96 px e espaços antes/depois proporcionais à altura interna, com limites para leitura. Total/variação lado a lado, categoria/ícone e títulos de D137 mantidos. Antigos padrões 2,75/3/3,25 apresentados em 4, sem alterar larguras/ordem/alinhamento ou outras alturas. Card baixo escolhido manualmente conserva rolagem para não esconder informações. Nenhuma mudança financeira.

**D139 — redução moderada da F07a, solicitada por Gabriel em 08/11/2026:** diminuir um pouco a altura dos cards compensando na distância vertical entre os valores do gráfico. Padrão passa de 304 para 284 px (3,75 unidades), com gráfico mínimo de 76 px; as mesmas marcas monetárias ficam mais próximas pela redução da área de plotagem, sem alterar valores/escala financeira. Manter espaços externos ao gráfico e crescimento de gráfico/espaçamentos pelo redimensionador. Antigos padrões 2,75/3/3,25/4 apresentados em 3,75; outras dimensões preservadas, sem gravar ao ler.

**D140 — alternância do painel Categorias, solicitada por Gabriel em 06/11/2026:** botão marcado enquanto o painel da direita estiver aberto; clicar novamente fecha e devolve a Seleção. Voltar para Extrato fecha o painel e restaura a Seleção automaticamente, sem mudar seus itens nem o total. Retornar ao Agrupamento não reabre o painel sozinho. Detalhes de despesas continuam permitindo a classificação contextual.

**D141 — leitura interativa do gráfico da F07a, solicitada por Gabriel em 10/11/2026:** retirar a faixa fixa de datas/valores sob o gráfico. Ao passar o ponteiro pelo traçado, mostrar guia e valores acumulados das linhas para o dia apontado, com a data civil correspondente de cada período; a seta final deve informar a data exata de seu ponto. Disponibilizar a mesma consulta por teclado, sem alterar os cálculos, os filtros ou o layout salvo.

**D142 — data separada dos rótulos do gráfico, solicitada por Gabriel em 10/11/2026:** as linhas da dica mostram apenas Atual/Anterior e seus valores. A data exata fica no cabeçalho da dica e corresponde à linha mais próxima do ponteiro; nas setas finais, verde identifica a data atual e vermelha a anterior. O teclado permite alternar a linha da data sem alterar os acumulados.

**D143 — dia no topo da dica, solicitado por Gabriel em 10/11/2026:** substituir a data completa do cabeçalho por “Dia N”, como na primeira versão da dica. Atual/Anterior continuam sem datas ao lado; a posição horizontal indica o dia equivalente e os valores permanecem separados por período. Substitui a apresentação da data completa e a alternância de linha da D142.

## Decisões posteriores da área financeira

**D144 — composição da F07b, confirmada por Gabriel em 11/11/2026:** Categorias e Evolução abaixo da consulta/Seleção, lado a lado com mais largura para Evolução; em janela estreita, disposição vertical. Preservar arraste, redimensionamento, foco temporário e layout salvo próprio.

**D145 — leitura da Evolução na F07b, confirmada por Gabriel em 11/11/2026:** gasto por dia ao abrir, com alternância para acumulado e referência anterior respeitando dias equivalentes/cobertura da F07a. A troca de leitura não altera os fatos nem os filtros. Modo inicia em diário a cada abertura; tamanho/ordem dos cards continuam persistidos.

**D146 — investigação da F07b, confirmada por Gabriel em 11/11/2026:** clicar na categoria ou data abre extrato flutuante dos respectivos lançamentos; fechar preserva consulta, Seleção, layout e rolagem do fundo. Para datas comparadas, usar a data civil da série atual/anterior acionada, não a data equivalente do outro período.

**D147 — eixo e datas da Evolução, solicitado por Gabriel em 22/11/2026:** a escala horizontal marca todos os dias com despesas na série atual ou anterior, além das referências de início/meio/fim. Os intervalos das duas séries aparecem uma única vez, abaixo do seletor Por dia/Acumulado; as ações Atual/Anterior do dia consultado mostram valores sem repetir datas visíveis. A data civil exata permanece no extrato aberto e no nome acessível da ação.

**D148 — apresentação enxuta da Evolução, solicitada por Gabriel em 22/11/2026:** remover também a linha de intervalos Atual/Anterior abaixo do seletor. Todos os números dos dias no eixo horizontal usam o mesmo cinza, inclusive os dias com despesas. A data exata continua disponível no extrato do dia e nos nomes acessíveis das ações. Substitui apenas a apresentação de datas de D147; a marcação de dias com despesas permanece.

**D149 — navegação das faturas na F08a, confirmada por Gabriel em 23/11/2026:** carteira à esquerda e fatura à direita, com mês/setas e faixa dos meses próximos. Consultar outra fatura/cartão preserva contexto global e referência de Configurações. Critérios em CARTAO.md.

**D150 — segundo cartão da demonstração na F08a, confirmado por Gabriel em 23/11/2026:** acrescentar segundo cartão inteiramente fictício à mesma conta Nubank, com identificação/faturas próprias, por atualização versionada que preserve os dados atuais. Sem movimentar dinheiro ou conectar instituição.

**D151 — valor conhecido na F08a, confirmado por Gabriel em 23/11/2026:** destacar o subtotal de R$ 283,24 da fatura de novembro com Valor conhecido e Em formação; não tratar como cobrança final. Fechamento/vencimento e limites de fonte própria permanecem identificados.

**D152 — leitura dos limites na F08a, solicitada por Gabriel em 23/11/2026:** total na ponta direita da barra. Utilizado aparece ao passar o ponteiro na parte preenchida; disponível, na parte restante. Retirar a grade fixa com os três valores. Mesma consulta por foco/teclado, Escape para ocultar a dica e valores/fontes/conversão preservados.

**D153 — cartão não selecionado na F08a, solicitado por Gabriel em 23/11/2026:** deixar o cartão de trás um pouco mais escondido e fazê-lo subir ao passar o mouse. Foco de teclado oferece o mesmo destaque temporário, sem selecionar por hover; preservar clique/arrasto/teclado e movimento reduzido.

**D154 — consulta contínua da barra de limite, solicitada por Gabriel em 23/11/2026:** a dica acompanha horizontalmente o ponteiro pela barra, trocando entre Utilizado e Disponível ao cruzar a divisão nos dois sentidos. Manter um único mostrador, sem salto entre âncoras fixas de cada trecho; conter a dica nas bordas. Teclado, Escape, valores e conversão preservados.

**D155 — marcador circular da barra de limite, solicitado por Gabriel em 23/11/2026:** substituir a pequena linha por uma bolinha que acompanha o ponto consultado. Usar a mesma cor do trecho: verde no preenchido e escura no restante. Preservar a consulta contínua, dica e teclado da D154.

**D156 — hierarquia da fatura, solicitada por Gabriel em 23/11/2026:** retirar a faixa de meses próximos abaixo do mês com setas, pois repete a navegação. Manter o mês/setas da fatura; subir e ampliar seu valor. Inserir composição por categoria entre o valor e os limites; detalhes da expansão discutidos em rodada própria antes da parte dependente. Não vincular a navegação da fatura ao período global.

**D157 — composição por categoria da fatura, confirmada por Gabriel em 23/11/2026:** barra única, do maior gasto para o menor, com cores do catálogo. Cada segmento mantém a largura proporcional e cresce apenas em altura no hover/foco, com dica acompanhando o mouse e mostrando ícone/nome/valor/participação. Expansão temporária, sem salvar tamanho ou alterar a fatura. Somente itens conhecidos da fatura selecionada, seguindo D24; não somar compras contratadas/pagamentos como novos gastos. Antecipação limitada desta análise, sem autorizar o restante da F09.

**D158 — apresentação da F09a, confirmada por Gabriel em 24/11/2026:** tabela compacta abaixo da carteira e fatura, com data da compra, estabelecimento, categoria, parcela e valor nesta fatura. Acompanha cartão/fatura consultados e preserva o contexto global; adapta colunas à largura disponível.

**D159 — detalhes da compra na F09a, confirmados por Gabriel em 24/11/2026:** expansão na própria lista, uma compra por vez, com total contratado, origem e agenda salva de parcelas por fatura. “Após esta fatura” identifica o recorte posterior, sem confundi-lo com dívida total. Expansão temporária; fechamento/Escape preservam a consulta. Agenda incompleta mantém identificação e valores conhecidos, sem gerar parcelas.

**D160 — altura do painel da fatura, solicitada por Gabriel em 24/11/2026:** compactar verticalmente o painel, considerado alto demais na revisão da F09a. Reduzir espaços e padding entre navegação, valor, datas, categorias e limites; preservar valor em destaque, informações, controles e interações das barras. Altura natural conforme conteúdo, sem esticar o painel para acompanhar a carteira e sem corte na janela estreita.

**D161 — deslizamento dos submenus de Finanças, solicitado por Gabriel em 24/11/2026:** animar horizontalmente a troca de conteúdo conforme a ordem das abas. Avançar desloca para a esquerda e voltar para a direita. Preservar cabeçalho/contexto e movimento reduzido. Critérios em TRANSICOES_SUBMENUS.md; não confirmar por consequência as escolhas pendentes da F09b.

**D162 — composição responsiva da F09b, confirmada por Gabriel em 24/11/2026:** aproveitar o espaço à direita da fatura na janela ampla para o gráfico compacto de evolução. Quando não houver largura suficiente, o gráfico passa automaticamente para baixo. Usar a largura disponível em vez de manter a limitação anterior da grade. Preservar o painel da fatura compacto e a carteira à esquerda.

**D163 — seleção do mês no gráfico da F09b, confirmada por Gabriel em 24/11/2026:** atualizar fatura/compras sem rolar a página automaticamente. Manter o gráfico no lugar da consulta, com mês selecionado explícito e contexto global preservado. Não abrir janela flutuante ou levar a tela até a tabela.

**D164 — cards organizáveis em Cartão, solicitado por Gabriel em 24/11/2026:** Fatura, Evolução das faturas e Compras desta fatura devem permitir arraste, troca de posição e resize pelo canto, como Geral/Movimentações. Reutilizar o mecanismo existente e layout próprio salvo; carteira participa do conjunto para permitir reorganização na área disponível, preservando seus controles internos. Fatura/evolução começam com a mesma altura; preferências do Geral/Movimentações e fatos financeiros permanecem separados.

**D165 — conteúdo compacto da fatura, solicitado por Gabriel em 24/11/2026:** retirar “Itens já conhecidos. O valor final ainda não foi confirmado.” e “Valor confirmado”. Retirar também o rótulo equivalente “Valor conhecido” do painel para manter uma composição consistente, com o estado ao lado do valor. Situação Em formação/Paga/Fechada/Futura e base na evolução continuam identificando o significado dos valores. Erros/ausência e conversão preservados.

**D166 — proporções padrão e alinhamento do vencimento, solicitado por Gabriel em 24/11/2026:** usar o tamanho mostrado no ajuste de tela como padrão de Cartão: carteira 3,2 colunas, fatura 3,676 e evolução 5,146, com fatura/evolução de 400 px. Evolução prioritária e alinhada à direita, compras na linha seguinte. Medidas conferidas por leitura somente do layout salvo; preservar personalizações existentes. Vencimento fica na extremidade direita da mesma linha de datas, junto à borda interna da fatura.

**D167 — metodologia da F09c, confirmada por Gabriel em 24/11/2026:** comparar a fatura selecionada com a imediatamente anterior do mesmo cartão por vencimento, usando total confirmado quando disponível e subtotal conhecido nos demais casos. Se qualquer lado ainda não for confirmado, identificar a variação como Parcial, em cor neutra e com referência explícita. Diferença e percentual nominais, sem projetar o valor final; ausência não equivale a zero. Critérios técnicos em VARIACAO_FATURAS.md registrados antes do código.

**D168 — posição da F09c, confirmada por Gabriel em 24/11/2026:** escolhida a Imagem 1 entre as duas prévias exibidas: indicador monetário/percentual no card Evolução das faturas, abaixo do resumo e antes da legenda, com referência e Parcial quando aplicável. Preservar altura, organização, seleção compartilhada e ausência de rolagem automática. Não inserir o indicador no painel Fatura. Nas próximas rodadas, usar caixinhas de pergunta assíncronas conforme preferência expressa.

**D169 — dica ancorada na evolução das faturas, solicitada por Gabriel em 24/11/2026:** a janela de detalhes deve acompanhar a coluna consultada e ficar acima do topo da sua barra, em vez de permanecer fixa à esquerda do gráfico. Mesma âncora por hover/foco e teclado; conter a janela nas bordas do card, recalcular após resize/rolagem interna e preservar Escape, valores e seleção sem rolagem. Correção incorporada à revisão da F09c; não representa aprovação da entrega ou início da F09d.

**D170 — composição da F09d, confirmada por Gabriel em 27/11/2026:** alternância compacta Categorias/Estabelecimentos na barra atual da Fatura, preservando tamanho do painel, com expansão temporária somente em altura e dica por mouse/foco. Não criar outro card. Detalhes rotineiros da implementação dentro dessa direção: Categorias ao abrir, escolha temporária sem gravar layout/preferência e paleta discreta estável por ID do estabelecimento, sem inferir categoria única quando houver várias.

**D171 — consulta de compras da F09d, confirmada por Gabriel em 27/11/2026:** clicar no estabelecimento filtra Compras desta fatura sem rolar a página; filtro removível com nome e subtotal filtrado explícito. Exemplo Loja: duas compras/R$ 233,34; Fatura permanece R$ 283,24. Remover volta às três compras; conta/cartão/fatura limpa o recorte, moeda preserva. Expansão da compra continua na lista, recolhida ao mudar o recorte. Escape fecha primeiro a compra expandida; sem expansão, remove o filtro com retorno de foco ao título da lista. Seleção temporária, sem persistência ou mutação financeira.

**D172 — expansão de Compras desta fatura, solicitada por Gabriel em 27/11/2026:** remover a rolagem vertical interna desse card e deixá-lo crescer com a tabela/agenda; rolagem excedente fica na página principal. Substitui a regra de rolagem interna de D164 para Compras. Altura salva continua como mínimo escolhido; crescimento pelo conteúdo é temporário, sem salvar outro tamanho. Recolher volta à altura necessária, respeitando o mínimo; outros cards são deslocados abaixo sem sobreposição. Preservar arraste, resize, foco e valores. Card pode crescer além do limite de resize manual para exibir os dados; foco temporário também deve mostrar o conteúdo pela rolagem da página.

**D173 — abertura/fechamento suave das compras, solicitado por Gabriel em 27/11/2026:** detalhes de Compras desta fatura devem descer ao abrir e subir ao fechar, com o card acompanhando a altura e rolagem na página (D172). Interpolação da altura natural, aproximadamente 320 ms, sem altura máxima artificial ou preferência salva. Preservar uma compra selecionada, teclado/Escape, foco e movimento reduzido. Implementação usa recursos existentes de Angular/CSS, sem dependência nova; verificar também troca rápida de compras e final do fechamento.

**D174 — escopo da F09e, confirmado por Gabriel em 28/11/2026:** começar pelos itens já registrados nas faturas posteriores à selecionada. Separar parcelamentos, recorrências já registradas e outros itens; recorrências sem agenda mostram Ainda não projetadas e não entram na soma. Exemplo após novembro: R$ 1.066,66 conhecidos de dezembro a abril. É recorte da consulta, não dívida total ou previsão de cobrança final. Não projetar assinaturas nesta entrega.

**D175 — composição da F09e, confirmada por Gabriel em 28/11/2026:** novo card Futuro do cartão abaixo de Compras por padrão, com total conhecido e barras por fatura; consultar um mês revela seus itens. Card organiza/redimensiona como os demais, preservando ajustes atuais. Detalhes aumentam a altura com rolagem na página. Critérios operacionais dentro dessa direção: todos os vínculos posteriores disponíveis, sem gerar meses; detalhe local por vez, sem trocar a fatura principal ou rolar a página; estado de cada fatura visível e subtotal identificado como itens registrados, inclusive em consulta histórica, sem chamar valores de saldo a pagar. Layout de Cartão evolui para v4 com cinco cards, lendo v3 sem regravar; inclusão do novo card somente na apresentação até um ajuste explícito ou restauração de layout.

**D176 — metodologia da F09f, confirmada por Gabriel em 28/11/2026:** estorno observado ligado à compra original entra como crédito na fatura de destino, preservando data e origem. Compra, faturas anteriores e parcelas futuras permanecem intactas; cancelamento de parcelas exige tratamento próprio informado pela fonte. Crédito na fatura não aumenta caixa; limites seguem sua fonte. Apresentação de bruto/créditos/líquido e gráficos será discutida antes da interface dependente.

**D177 — exemplo da F09f, confirmado por Gabriel em 28/11/2026:** acrescentar um único crédito fictício de R$ 50 em novembro, observado em 28/10/2026 e ligado à compra Loja de R$ 1.200 em seis parcelas. Preservar compras/agenda existentes: R$ 283,24 brutos, R$ 50 em estornos e R$ 233,24 líquidos conhecidos; posteriores a novembro continuam R$ 1.066,66. Atualização versionada/idempotente, preservando preferências e layouts. Sem reset automático ou teste de falhas no perfil normal.

**D178 — composição da F09f, confirmada por Gabriel em 28/11/2026:** líquido conhecido como valor grande da Fatura; quando houver estorno, linha compacta Compras brutas/Estornos. Estorno como linha negativa identificada em Compras desta fatura, com expansão mostrando data/origem/vínculo à compra original. Filtro por estabelecimento inclui seus créditos da fatura e subtotal líquido. Categorias/Estabelecimentos continuam distribuindo compras brutas, com base explícita; créditos ficam separados no resumo. Preservar painel compacto, animação suave, organização e rolagem na página.

**D179 — indicadores líquidos da F09f, confirmados por Gabriel em 28/11/2026:** evolução, variação e futuro usam líquido dos itens registrados, preservando prioridade do total confirmado onde já existente. Novembro passa a R$ 233,24 e varia −R$ 26,76/−10,3% contra outubro confirmado em R$ 260, parcialmente conhecido. Créditos excedentes da fatura aparecem negativos, com barras abaixo de zero; sem zerar ou transportar crédito automaticamente. Percentual da variação apenas com base anterior positiva; diferença monetária disponível também contra zero/crédito.

**D180 — composição da F10a, confirmada por Gabriel em 28/11/2026:** abrir Compromissos lado a lado: Agenda mais larga à esquerda e Calendário à direita, ambos organizáveis/redimensionáveis/com foco. Agenda compacta com detalhes que descem e Pendências anteriores em grupo separado com quantidade/total próprios. Seleção de dia recorta itens do intervalo, com Todos os dias; modos Lista/Calendário/Lado a lado em controle discreto, com calendário abaixo na janela estreita. Detalhes crescem com rolagem na página. Preservar contexto global e ajustes das demais áreas.

**D181 — escopo/dados da F10a, confirmado por Gabriel em 28/11/2026:** contas fictícias finitas e faturas registradas, uma obrigação por fatura, sem repetir parcelas/Netflix. Acrescentar na conta Nubank: avulsa R$ 75 em 28/09 sem pagamento identificado; energia R$ 120 em 15/10 vinculada a mov-energia existente; aluguel R$ 900 em 05/11; avulsa R$ 150 em 08/11. Sem novos débitos/geração de recorrências. Fatura sem total confirmado usa líquido conhecido com indicação parcial; crédito negativo identificado, fora de contas a pagar e sem transporte automático. Período padrão Seguir Finanças e alternativa local Próximos 30 dias (29/10–27/11 na demo) já confirmados; pendências anteriores separadas. Cadastro, marcar pago, geração de assinaturas e consolidação do Geral ficam para próximas entregas.

**D182 — revisão visual da F10a, solicitada por Gabriel em 28/11/2026:** calendário por padrão à esquerda e ocupando a maior parte da tela; selecionar um dia apresenta à direita um card de informações do compromisso, semelhante à hierarquia da Fatura: valor grande e dados do item, sem tabela/lista substituindo o painel. Pendências anteriores também devem usar cards. Preservar organização/resize/foco, adaptação estreita e rolagem na página. Substitui a disposição Agenda maior à esquerda de D180. Navegação para múltiplos compromissos no dia e fonte/metodologia dos novos detalhes estão em caixinhas, ainda sem confirmação nesta etapa.

**D183 — seleção de compromissos da revisão F10a, confirmada por Gabriel em 28/11/2026:** um card grande à direita; vários compromissos no dia usam setas e posição “1 de 3”, cada item ocupando o painel inteiro. Sem seleção, pedir um dia. Pendências anteriores como pequenos cards abaixo do calendário; clicar abre os detalhes no mesmo painel sem alterar período. Preservar calendário à esquerda, contexto, teclado e organização. Substitui a lista/expansão da Agenda de D180.

**D184 — dados e histórico da revisão F10a, confirmados por Gabriel em 28/11/2026:** enriquecer o exemplo fictício Energia com destinatário “Energia — demonstração”, Casa, frequência mensal explícita e nove pagamentos históricos anteriores à abertura do histórico de caixa, além do pagamento de outubro existente. Mostrar dez pagamentos registrados, sem chamar de parcela. Último registro anterior: julho/R$ 110; outubro/R$ 120: +R$ 10/+9,1%, com datas visíveis. Comparar somente a mesma série explicitamente vinculada/moeda; sem referência, informar falta de histórico; percentual apenas contra base positiva. Lacunas continuam ausentes, sem gerar cobranças ou novos débitos no saldo. Campos sem origem comprovada nos demais itens permanecem não informados. Histórico de faturas conserva os critérios D179.

**D188 — F10c, confirmada por Gabriel em 30/11/2026:** editar primeiro compromissos avulsos cadastrados manualmente no FinDesk, sem pagamento e sem série. Lápis no detalhe abre formulário preenchido à direita; nome, valor positivo, vencimento, destino, categoria opcional e conta da mesma moeda. Preservar ID/origem, atualizar calendário/totais sem alterar caixa. Cancelar/Escape retorna ao detalhe; alterações fora da consulta usam Ver compromisso / Voltar ao período sem trocar filtros. Faturas, itens importados, séries e marcar pago ficam para tratamento próprio. Critérios em [EDICAO_COMPROMISSO.md](financas/EDICAO_COMPROMISSO.md).

**D189 — pagamento F10d, confirmado por Gabriel em 01/12/2026:** botão Registrar pagamento no detalhe abre formulário no painel direito. Escolher despesa existente compatível (mesma conta/moeda/valor, sem outro vínculo) não altera saldo. Alternativa Registrar saída cria uma única despesa e vincula atomicamente, com data/valor/categoria conferidos; saldo reduz uma vez. Não associar automaticamente pelo nome nem executar transferência bancária.

**D190 — alcance F10d, confirmado por Gabriel em 01/12/2026:** somente avulsos manuais cadastrados no FinDesk, positivos e integrais. Faturas, séries, arquivo e pagamentos divergentes/parciais fora. Data real no histórico disponível até 29/10/2026 na demo, independente do vencimento. Calendário mantém vencimento; detalhe mostra Pago em. Pagamento remove pendência anterior e atualiza filtros sem trocar consulta; oferecer Ver compromisso / Voltar ao período quando oculto. Critérios em [PAGAMENTO_COMPROMISSO.md](financas/PAGAMENTO_COMPROMISSO.md).

**D191 — efeito da correção F10e, confirmado por Gabriel em 01/12/2026:** preservar despesa ao trocar/remover associação, sem alterar saldo/gastos. Remoção devolve compromisso a A vencer/Vencido; saída criada pela F10d também permanece no extrato. Se foi cadastrada por engano, exclusão é uma ação posterior separada em Movimentações. Manter alcance manual/integral/mesma conta/moeda de D190.

**D192 — composição F10e, confirmada por Gabriel em 01/12/2026:** Corrigir vínculo no detalhe pago abre painel direito com saída atual e outras compatíveis. Troca direta em uma gravação mantém Pago e atualiza data/categoria; remoção no mesmo painel explica efeito e exige confirmação. Cancelar/Escape retorna ao detalhe; filtros/calendário/layout e rolagem na página preservados. Critérios em [CORRECAO_PAGAMENTO_COMPROMISSO.md](financas/CORRECAO_PAGAMENTO_COMPROMISSO.md).

**D193 — cadastro recorrente F10f, confirmado por Gabriel em 02/12/2026:** painel direito com Avulso/Mensal/Anual, valor fixo positivo, conta, nome, destino/categoria, primeiro vencimento e término opcional. Início na referência da demo 29/10/2026 ou depois; sem gerar histórico anterior. Manter dia original, limitar somente no mês curto (31→28→31); anual 29/02 usa 28/02 nos anos comuns e volta no bissexto. Sem ajuste de dias úteis. Previsto não é pagamento nem histórico real; variável fora deste alcance.

**D194 — agenda recorrente F10f, confirmada por Gabriel em 02/12/2026:** agenda por regra vigente em cada período consultado, sem limite artificial de 12 meses, respeitando início/término. Consultar não cria caixa. Novas séries manuais permitem pagamento/correção por ocorrência, sem alterar os outros meses nem associar automaticamente. Energia histórica preservada; expande D190 somente para as novas séries manuais com regra. Critérios em [COMPROMISSO_RECORRENTE.md](financas/COMPROMISSO_RECORRENTE.md).

**D195 — controles de Compromissos, revisão F10a solicitada por Gabriel em 02/12/2026:** Restaurar layout na ponta direita da linha de opções. Filtros Todos/A vencer/Vencidos/Pagos junto ao título Calendário. Retirar opções Detalhes/Calendário/Lado a lado e oferecer botão de expandir em cada card, como em Movimentações; expansão temporária reutiliza foco, sem salvar posição/tamanho. Dois cards na abertura, calendário maior à esquerda (padrão 8/4 colunas), respeitando organização salva e empilhamento estreito. Preferências antigas de apresentação continuam legíveis, mas não ocultam cards na abertura; período salvo preservado. Selecionar dia/pendência durante expansão do calendário retorna aos dois cards para mostrar o detalhe. Escopo é revisão visual/interativa; sem mudar fatos financeiros. Remoto consultado e conferido igual a HEAD `5fffbae` antes da revisão.

**D196 — alcance F10g, confirmado por Gabriel em 02/12/2026:** edição futura e encerramento das novas séries manuais. Editar nome, valor fixo, destino e categoria a partir de vencimento escolhido na referência ou futuro. Preservar regras/pendências anteriores e pagamentos registrados, inclusive adiantados para vencimento posterior ao término. Conta/moeda, frequência e dia original preservados nesta entrega. Encerrar com último dia inclusivo retira somente previsões posteriores; não apaga despesa nem cancela compromisso no fornecedor. Pausa/reabertura e valor variável fora. Remoção posterior de vínculo após alteração/encerramento foi definida em D198 antes do efeito dependente.

**D197 — apresentação F10g, confirmada por Gabriel em 02/12/2026:** reutilizar painel direito. Gerenciar recorrência no detalhe da nova série abre formulário; Recorrências junto de Adicionar compromisso abre cards compactos das séries, inclusive encerradas/sem vencimento no mês. Selecionar uma mostra informações grandes e ações. Calendário à esquerda; confirmação de encerramento no painel, sem janela flutuante. Preservar contexto/layout, altura natural, foco e expansão temporária. Critérios em [GESTAO_RECORRENCIA.md](financas/GESTAO_RECORRENCIA.md).

**D198 — remoção de vínculo após gestão da série, confirmada por Gabriel em 02/12/2026:** preservar o compromisso registrado. Se dezembro foi pago adiantado por R$ 900 e depois a regra passou a R$ 950 ou terminou em novembro, remover vínculo mantém dezembro por R$ 900 sem pagamento identificado e preserva a despesa no extrato. Não reaplicar previsão atual nem retirar esse registro da agenda. Critério registrado antes de implementar o efeito dependente.

**D199 — efeito da pausa/retomada F10h, confirmado por Gabriel em 02/12/2026:** interromper só novas previsões, sem acumular ou adiar meses. Pausar a partir de 01/11 e retomar a partir de 01/02 deixa novembro/janeiro sem novas previsões e retoma o vencimento original (ex.: 05/02), pelo valor vigente. Preservar dia original, vigências, pendências anteriores, registros e pagamentos adiantados; remoção de vínculo segue D198. Não repor meses pausados, estender término ou reabrir série encerrada; apenas acompanhamento no FinDesk.

**D200 — composição/data F10h, confirmada por Gabriel em 02/12/2026:** Pausar previsões / Retomar previsões no painel de gestão atual. Formulário compacto com data na referência da demo (29/10/2026) ou futuro e confirmação do efeito. Pausa sem retorno automático até registrar retomada; tela/cards identificam pausa/datas. Permitir agendamento futuro; retomar na data inicial desfaz a pausa sem alterar passado. Série pausada continua acessível e pode ser encerrada; não oferecer reabertura de encerrada. Critérios em [PAUSA_RECORRENCIA.md](financas/PAUSA_RECORRENCIA.md).

**D201 — gráfico do compromisso F10i, confirmado por Gabriel em 02/12/2026:** Acumulado / Por pagamento no espaço do card atual, iniciando em Acumulado. Linha verde em degraus/área discreta, ponto e dica acompanhando posição do mouse com data, pagamento e acumulado. Somente pagamentos identificados da mesma série/moeda; não somar previsões ou pendências. Adaptar ao resize e manter poucos dados sem curva inventada. Energia tem dez pagamentos conhecidos, R$ 1.030,00.

**D202 — intervalo F10i, confirmado por Gabriel em 02/12/2026:** todo histórico conhecido até a referência disponível, com período/cobertura identificados. Soma registrada não significa custo completo se houver lacunas; agosto/setembro de Energia continuam sem registro, sem zeros inventados. Trocar compromisso atualiza gráfico sem alterar fatos/calendário. Critérios em [HISTORICO_VISUAL_COMPROMISSO.md](financas/HISTORICO_VISUAL_COMPROMISSO.md).

**Revisão visual D201, solicitada por Gabriel em 02/12/2026:** a dica do histórico deve poder sair do contêiner e ficar acima do mouse, deixando o gráfico menos encoberto. Substitui a contenção inicial na superfície: usar camada flutuante e limitar somente às bordas da janela. Teclado mantém a dica acima do ponto consultado; sair, rolar ou redimensionar dispensa a dica. Nenhuma alteração financeira.

**Esclarecimento da revisão D201 em 02/12/2026:** Gabriel corrigiu “acima do mouse” para acima da referência destacada na linha do gráfico. A dica se ancora nas coordenadas do ponto, mantendo sua altura quando apenas a altura do mouse muda; acompanha mudanças da referência, com a mesma regra no teclado. Camada fora do contêiner e limite da janela preservados.

**Composição da dica D201, solicitada em 02/12/2026:** nos dois modos, mover o total acumulado para o topo direito da dica, ao lado da data/quantidade, e retirar o texto visível “Acumulado registrado” dessa dica. Valores e âncora acima do ponto preservados.

**Altura e lacunas D201–D202, solicitadas em 02/12/2026:** retirar o aviso “Há intervalos sem registros...” abaixo do gráfico, alinhando a altura padrão do detalhe com gráfico à do Calendário. Sem dados para gráfico, detalhe selecionado usa altura compacta próxima de 350 px, conforme a última imagem, crescendo se o conteúdo exigir. Trocar item não salva tamanho; alturas personalizadas por resize continuam respeitadas. A faixa cinza representa meses completos sem registros (Energia: agosto/setembro), com datas explícitas na dica para esclarecer os limites; não representa gasto zero.

## Perguntas aguardando resposta e pesquisas futuras

**Marcação de todos e padrão F11c, pedido de Gabriel em 04/12/2026:** grupos sem restrição devem exibir as duas opções marcadas. Padrão explícito: Ativas; Mensais e Anuais; Conta e Cartão. Remover a última marcação de um grupo retorna às duas opções, representando todos sem manter grupo vazio. Lista vertical com ✓ e sem opção Todas preservada; Restaurar filtros aplica esse padrão e limpa seleção dos serviços.

**Orientação final dos filtros F11c, esclarecida por Gabriel em 04/12/2026:** corrigiu horizontal para vertical: lista como select, opções uma abaixo da outra, separações entre grupos, somente ✓ nas selecionadas, sem quadrado de checkbox visível. Sem Todas; grupo sem marcação continua considerando todas. Manter semântica acessível/teclado, aplicação imediata, restauração e preservação de seleção/layout. Substitui a direção horizontal anterior; demais regras financeiras não mudam.

**Esclarecimento dos filtros F11c, confirmado por pedido direto em 04/12/2026:** Gabriel corrigiu a composição para uma faixa horizontal como select, com separadores entre os grupos, sem cabeçalho de painel nem opção Todas. Nenhuma opção marcada em um grupo significa todas; ambas marcadas também não restringem o grupo. Contador indica somente grupos com uma das duas opções marcada. Preservar aplicação imediata, padrão Ativas e demais grupos livres, restauração e seleção/layout. Substitui a regra anterior de grupo vazio sem resultados.

**Revisão de filtros F11c, solicitada em 04/12/2026:** Gabriel pediu substituir as três faixas por um botão com ícone de filtro, abrindo opções com marcações. Painel agrupado de Situação / Periodicidade / Pagamento, atualização imediata sem fechar ao marcar; união dentro de cada grupo e interseção entre grupos. Todas marca/desmarca o grupo; grupo vazio não encontra serviços. Padrão Ativas, todas as periodicidades e pagamentos. Restaurar filtros ao lado do botão mantém retorno ao padrão e limpa seleção múltipla. Clique fora/Escape fecham; teclado/foco, conta/moeda e layout preservados. Integra F11c ainda aguardando aprovação.

**D211 — Edição de assinatura manual (F11d), confirmada em 19/12/2026.** Lápis no card compacto e expandido dos serviços cadastrados manualmente no FinDesk. Abrir painel direito preenchido com prévia, mantendo a seleção. Permitir mudar nome, valor, periodicidade, próxima data, conta e forma de pagamento dentro da moeda original. Manter histórico e atualizar a previsão. Se o serviço sair da consulta, oferecer Ver assinatura e retorno.

**D212 — Imagem na edição (F11d), confirmada em 19/12/2026.** Preservar imagem por padrão. Trocar ou remover na prévia só altera a cópia local ao salvar. Remoção exibe iniciais. Cancelar ou Escape preserva o estado anterior e o arquivo original permanece intacto. Valem os limites da D210. [Critérios da F11d](financas/EDICAO_ASSINATURAS.md).

**D209 — cadastro F11c, confirmado em 04/12/2026:** painel direito com prévia, mantendo cards à esquerda; nome, Mensal/Anual, valor positivo, próxima data na referência demo ou depois, conta/cartão compatíveis e moeda identificada. Cancelar/Escape sem gravar. Salvar acrescenta card preservando organização, filtros e seleção; Ver assinatura quando oculta. Apenas acompanhamento ativo, sem vínculo de cobrança nesta entrega: equivalente/renovação atualizados, histórico vazio e previsto fora das somas; nenhum movimento, compra, fatura ou compromisso gerado.

**D210 — imagem F11c, confirmado em 04/12/2026:** escolher PNG/JPG local até 5 MB; imagem inteira encaixada, sem corte, em quadrado até 512×512 com transparência nas sobras. Trocar/remover antes de salvar; iniciais sem imagem. Cópia PNG local junto da demo somente ao salvar, original intacto, sem rede. Cancelar descarta; restauração demo remove cadastros/imagens manuais preservando preferências/layout. Edição de imagem já salva em entrega futura. Pesquisa oficial: [nativeImage](https://www.electronjs.org/docs/latest/api/native-image), [segurança IPC](https://www.electronjs.org/docs/latest/tutorial/security#17-validate-the-sender-of-all-ipc-messages). Critérios em [CADASTRO_ASSINATURAS.md](financas/CADASTRO_ASSINATURAS.md).

**D207 — gráfico individual F11b, confirmado em 04/12/2026:** linha com pontos no card expandido acima do histórico, preservando cards fechados e resumo numérico/seleção múltipla. Todo histórico identificado por compra/saída, sem duplicar fatura; pontos isolados e ausência diferente de zero. Netflix: R$ 39,90 → R$ 49,90, +R$ 10 (+25,1%) entre cobranças observadas, sem inferir causa. Dica acima do ponto, fora do recorte, mouse/teclado e resize. Critérios em [EVOLUCAO_PRECO_ASSINATURAS.md](financas/EVOLUCAO_PRECO_ASSINATURAS.md).

**D208 — previsão F11b, confirmado em 04/12/2026:** marcador vazado separado identificado Prevista usa somente próxima data/valor cadastrados; não entra no histórico/somas nem gera agenda, movimento ou fatura. Netflix R$ 49,90 em 21/11/2026; anual R$ 239,90 integral, equivalente mensal só no resumo. Sem extrapolar meses futuros, novas fontes ou alterações financeiras.

**Seleção múltipla D205, solicitada em 03/12/2026:** Gabriel pediu seleção cumulativa de assinaturas. Cada clique acrescenta o serviço à direita da lista superior com ícone e título; novo clique retira apenas aquele serviço. Os indicadores somam o conjunto selecionado; sem seleção mostram todos os serviços no filtro. Restaurar filtros, junto dos filtros locais, volta a Ativas / Todas as periodicidades / Todas as formas de pagamento e limpa a seleção, preservando conta/moeda e layout. Serviços ocultados por filtros saem da seleção, mantendo a regra anterior para itens visíveis. Seleção e restauração não gravam fatos nem layout; arraste, resize e expansão mantêm suas funções. Estes critérios substituem a seleção única anterior, sem nova metodologia financeira.

**Revisão de densidade D205, solicitada em 03/12/2026:** indicadores do resumo com fundos individuais de card, sem complexidade adicional. Cards de serviço menores e mais próximos de quadrados; identidade em bloco quadrado como ícone de aplicativo na faixa esquerda de 40%, com respiro das bordas, sem fundo esticado pela altura toda. Cabeçalho do resumo com título maior e miniatura do serviço selecionado à esquerda. Preservar seleção, fatos e redimensionamentos personalizados; mudar apenas o padrão e a apresentação.
**D205 — revisão visual e seleção F11a, confirmada em 03/12/2026:** imagem/identidade em cerca de 40% à esquerda e nome/informações empilhadas à direita. Logo/identidade escolhida, resumo superior numérico no lugar atual, inclusive ao selecionar. Clique destaca o serviço e troca os números; novo clique ou Todas as assinaturas retorna ao conjunto no filtro. Expandir, arrastar e resize separados. Sem gráfico nesta revisão.

**D206 — total histórico F11a, confirmado em 03/12/2026:** todas as cobranças explicitamente identificadas como assinaturas no histórico disponível: despesas na conta e compras no cartão, sem repetir pagamento de fatura/parcelas. Total em cobranças, com cobertura Todo histórico disponível; não afirmar desembolso nem histórico completo desde o início. Demo: R$ 369,60 no conjunto e R$ 89,80 para Netflix. Nada inferido nos períodos ausentes; moeda/precisão preservadas e seleção não grava fatos/layout.

**D203 — composição F11a, confirmada por Gabriel em 03/12/2026:** faixa superior com custo mensal equivalente, quantidade de ativas e próxima renovação; abaixo, cards independentes por serviço, três lado a lado na janela ampla e empilhados na estreita. Nome/ícone, valor em destaque, Mensal/Anual, próxima data e Conta/Cartão. Arraste/resize próprios, expansão temporária com periodicidade, forma de pagamento e cobranças explicitamente vinculadas; sem rolagem interna. Filtros junto do conteúdo e Restaurar layout no extremo direito. Gráfico de preços e cadastro/gestão ficam nas próximas fatias, sem ações falsas.

**D204 — recorte F11a, confirmado por Gabriel em 03/12/2026:** aproveitar as três assinaturas existentes, acrescentando identificação/conta/forma de pagamento e estado ativo fictício explícitos. Serviço mensal R$ 39,90, anual R$ 239,90 e Netflix R$ 49,90 no cartão; equivalente mensal R$ 109,79, renovação anual integral. Histórico só dos vínculos existentes; Netflix tem R$ 39,90 e R$ 49,90. Catálogo segue conta/moeda, independente do mês consultado; próximas datas usam a referência da demo. Renovação do serviço e vencimento da fatura separados. Sem geração de cobranças em Compromissos/faturas ou inativação automática nesta fatia; exemplos adicionais de inativas/manuais não foram escolhidos. Critérios em [ASSINATURAS.md](financas/ASSINATURAS.md).

**D185–D187 — F10b, confirmadas por Gabriel em 29/11/2026:** cadastro avulso pelo botão em Compromissos, formulário completo no painel direito e retorno do detalhe ao fechar. Nome, valor positivo, vencimento, conta, destino e categoria opcional; obrigação sem pagamento e sem efeito no saldo. Datas passadas/futuras sob a referência fixa de 29/10/2026. Ao salvar fora dos filtros, manter consulta e oferecer Ver compromisso temporário com Voltar ao período; dentro dos filtros, selecionar o dia. Critérios em [CADASTRO_COMPROMISSO.md](financas/CADASTRO_COMPROMISSO.md). Marcar pago e recorrências continuam pendentes.

**D134 — minigráfico acumulado da F07a, confirmado por Gabriel em 07/11/2026:** linha de gastos acumulados ao longo dos dias, atual e anterior quando houver cobertura, com seta na ponta da linha atual. Despesas somam no dia; sem nova despesa o acumulado permanece horizontal. Não preencher histórico ausente com zeros; manter intervalos equivalentes, moedas, filtros e base fictícia atuais. Substitui barras/colunas da revisão anterior.

Angular/PrimeNG e barra nativa continuam confirmados em D07/D08. A limpeza de conteúdo foi acordada em D12, e a logo original foi aplicada conforme D10. Em 29/10/2026, Gabriel aprovou explicitamente o conjunto atual (casca, ajustes, F00 e reorganização) e autorizou commit e push. F01a não foi iniciada por essa tarefa de registro Git.

**Tipografia respondida:** a opção A foi confirmada e aplicada conforme D15. A comparação A/B/C permanece apenas como artefato de avaliação fora do app, com valores fictícios identificados.

**Respondidas na F01a:** banco SQLite (D23) e método padrão dos gastos por fatura (D24). Não repetir essas perguntas sem novas evidências.

**Respondidas na F01c:** API incluída com worker (D25), diretório LocalAppData (D26) e restauração de dados demo preservando preferências/layout (D27). Não repetir essas escolhas sem novas evidências.

Continuam para as entregas correspondentes: formatos adicionais de dados/layout, regras de ciclos, parâmetros de detecção/variáveis/alertas, metodologias restantes de indicadores/simulador, arquivos de importação, cobertura/termos de integrações e empacotamento. Armazenamento mínimo, restauração e contexto calendário foram concretizados nas fatias F01c/F02a, com alcance delimitado. Não há aprovação implícita das escolhas futuras. Precisão/datas da F01b aprovadas ao autorizar a próxima entrega.
