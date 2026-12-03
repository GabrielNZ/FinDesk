# F11a — Estrutura de Assinaturas

## Revisão solicitada em 03/12/2026 — D205/D206 confirmadas

**Seleção múltipla solicitada em 03/12/2026:** clique em outro card acrescenta a assinatura à lista superior na ordem da seleção, com ícone e título. Os indicadores somam somente os selecionados. Novo clique no card ou no item superior retira apenas aquele serviço; sem selecionados, volta ao conjunto no filtro. A lista quebra em linhas quando faltar largura, sem rolagem interna. Filtros retiram da seleção apenas os serviços que ocultarem. Restaurar filtros fica ao lado dos filtros e repõe Ativas / Todas as periodicidades / Todas as formas de pagamento, limpa toda a seleção e retorna ao resumo geral. Conta/moeda e organização dos cards são preservadas. Esta regra substitui a seleção única descrita no levantamento inicial; nenhuma mudança no cálculo ou persistência.

**Refinamento visual solicitado em 03/12/2026:** cada indicador superior tem fundo, borda e espaçamento próprios. O contexto selecionado mostra miniatura à esquerda e título maior. Cards de serviço usam padrão mais compacto, com área esquerda de 40% e logo quadrada recuada das bordas, como ícone de aplicativo. O padrão passa a três colunas lógicas e 3,75 linhas (284 px antes do crescimento pelo conteúdo). O antigo padrão exato de quatro colunas/quatro linhas é ajustado em memória; dimensões personalizadas são preservadas. Arraste, resize, foco e seleção mantêm as regras anteriores; sem alteração de fatos ou novas gravações na consulta.

Gabriel confirmou que quer manter os cards e pediu imagem em cerca de 40% da esquerda, com nome como título e informações empilhadas à direita. Selecionar um card deve substituir o resumo superior pelos dados daquele serviço; desselecionar devolve os totais do conjunto. Também pediu total histórico de todas as assinaturas e considerou resumo fixo, outro card ou gráfico. Serviço mensal/anual foram reconhecidos como exemplos fictícios, sem pedido para renomeá-los.

**Respostas confirmadas antes do código dependente:** resumo numérico no lugar atual tanto para o conjunto quanto para o serviço selecionado, sem gráfico; todas as cobranças identificadas como assinaturas no histórico disponível; logo/identidade na faixa esquerda. Clique no corpo ou no título seleciona/desseleciona; Todas as assinaturas retorna ao conjunto no filtro. Arraste, resize e Expandir mantêm funções próprias. Seleção é temporária e não grava fatos/layout. Resumo mostra equivalente mensal e Total em cobranças, com cobertura e quantidade de registros.

**Pesquisa local:** os vínculos existentes somam R$ 279,80 em despesas na conta e R$ 89,80 em compras no cartão, total R$ 369,60; Netflix sozinha soma R$ 89,80. Esse total inclui compra em fatura ainda não paga, portanto não equivale a desembolso. A base não comprova gasto completo desde o início de cada assinatura. Não inferir pagamentos ou meses ausentes, nem somar novamente a fatura. Seleção deve ser temporária, separada de foco/arraste/resize e sem gravar fatos ou layout.

**Imagem e origem:** a base inicial não tinha logo local de Netflix. Foram pesquisados os assets oficiais e as condições do Brand Site, sem aderir ao pacote sujeito a autorização prévia. O wordmark adotado é o SVG sem alterações publicado no [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Netflix_2015_logo.svg) como PD-textlogo, com marca registrada identificada separadamente. Origem e condições registradas em `public/services/README.md`; sem alegação de parceria/aprovação da Netflix. Arquivo local inspecionado, sem scripts, links ou recursos externos. Serviços fictícios usam ícones locais na identidade de demonstração. Nenhuma busca recebeu valores financeiros e nenhuma mensagem foi enviada ao fornecedor.

## Confirmado em 03/12/2026 — D203/D204

Gabriel aprovou os cards independentes e o recorte das três assinaturas existentes antes da implementação. F10h/F10i foram aprovadas, commitadas e enviadas em `7d4611c`; encerramento documental em `8b5f39a`, remoto conferido e árvore limpa antes deste trabalho.

- Resumo superior: custo mensal equivalente, quantidade de ativas e próxima renovação. Cards por serviço com arraste, resize, teclado e foco temporário. Três colunas na janela ampla, empilhamento estreito e rolagem na página.
- Serviço mensal de R$ 39,90, anual de R$ 239,90 e Netflix de R$ 49,90. Identificação/estado ativo/forma de pagamento fictícios explícitos. Não acrescentar cobranças ou pagamentos; não associar pelo nome.
- Detalhe no próprio card expandido: periodicidade, conta/cartão e cobranças já vinculadas. Netflix: duas compras de R$ 39,90 e R$ 49,90. Despesas da conta continuam despesas; pagamento da fatura não vira nova cobrança da assinatura.
- Mensal equivalente R$ 109,79; anual/12 é somente comparação. Próxima renovação anual continua R$ 239,90 integral em 20/10/2027. Renovação do serviço não é vencimento da fatura.
- Conta/moeda compartilhadas, referência fictícia 29/10/2026, catálogo independente do mês. Filtros de situação/periodicidade/forma de pagamento não apagam posições ou dimensões de serviços ocultos.
- Sem cadastro/gestão, gráfico de preço, detecção, geração de previsões ou inativação automática nesta fatia. Não mostrar botões de ações ainda indisponíveis.

## Pesquisa e implementação

`SubscriptionFact` atual só contém ID, periodicidade, valor e próxima data. As despesas/compras possuem vínculos explícitos de assinatura; o catálogo de nomes de estabelecimentos existe. A pesquisa inicial previa ícone de fallback; a revisão D205/D206 acrescentou o wordmark local de Netflix com origem documentada acima, sem telemetria ou nova dependência.

Metadados de acompanhamento ficam separados do agregado financeiro, em catálogo versionado no SQLite demo; migração inicial usa somente os três IDs fictícios conhecidos. Preservar agregado/seed/fatos e layouts anteriores. Consulta e renderização não gravam. Restauração explícita repõe o catálogo fictício e preserva preferências/layout. Ponte só de leitura do catálogo e leitura/salvamento do layout da área, com validação no renderer e nas fronteiras privilegiadas.

Cards usam IDs estáveis derivados da assinatura e namespace próprio de preferências, reutilizando a mecânica de organização. Projeção de filtros e reconciliação preservam os serviços ocultos; nenhuma alteração de layout ao trocar conta, moeda ou período.

## Critérios de aceitação

- Totais por moeda, precisão em centavos, anual equivalente sem gerar doze despesas e erro/ausência explícitos. Não somar BRL e USD originais; conversão só para apresentação, pela cotação fictícia já existente.
- Fonte de preço/histórico identificada; nenhuma cobrança presumida por periodicidade ou coincidência de nome. Histórico mensal/anual existente preservado.
- Layout independente das outras áreas, salvo após gesto/teclado e preservado ao reabrir/restaurar demo. Filtros não descartam cards salvos nem seus tamanhos. Restaurar layout usa a confirmação já estabelecida.
- Foco/retorno/Escape e teclado preservados; dados cabem no card com crescimento natural, sem scroll interno. Ícones com nome, estados além da cor e movimento reduzido.
- Migração idempotente, reabertura/rollback/restauração e contratos inválidos verificados somente em perfis temporários. Interface ampla/estreita e gestos pertinentes conferidos no Electron.

## Resultado e limites

SQL demo 12 acrescenta somente `subscription_catalogue` (versão 1), com migração transacional e catálogo explícito de três serviços. Agregados 1–7, seed 1–6, fatos, recibos e preferências SQL 3 preservados. Restauração repõe esse catálogo dentro da mesma transação da demo; falhas não deixam metadados parciais. Versão futura/corrupção são identificadas sem sobrescrita.

O layout v3 de `finance-subscriptions` usa `subscription:<id>` e o namespace `layout.finance-subscriptions.v1`. Parser fechado limita IDs/dimensões/quantidade; o worker exige exatamente os IDs conhecidos no catálogo ao salvar. Reconciliação é em memória. Filtros projetam os cards visíveis e o gesto devolve apenas suas alterações, preservando os ocultos. Sem filtro, limites de linhas/resize existentes continuam íntegros; o DOM permanece na ordem salva durante a prévia de arraste. Apresentação estreita empilha abaixo de 900 px de área útil, sem salvar essa quebra; padrão compacto de 284 px com crescimento natural para acomodar informações e detalhes, sem rolagem interna.

Resumo acompanha os filtros de situação/periodicidade/pagamento além da conta/moeda. O equivalente trabalha com frações exatas de centavos originais: mensal em doze partes, anual em uma, conversão antes do arredondamento final. Isso vale tanto para cada serviço quanto para o total; moedas originais ficam separadas. Falta de câmbio/estouro não publica soma parcial. Próxima renovação vem da data cadastrada, sem avançá-la pela consulta ou inferir inatividade.

Detalhes mostram despesas vinculadas e compras vinculadas, por data efetiva de saída/compra. Pagamento de fatura e itens de parcela não são somados novamente. A compra de Netflix tem data própria e vencimento da fatura identificado separadamente. A revisão usa identidade à esquerda (40%) e informações empilhadas à direita, com total histórico no resumo por seleção. Logo local e imagens de demonstração conforme a origem acima, sem requisições externas durante o uso. Gráficos de preços, cadastro/gestão, geração de previsões e inativação automática permanecem fora desta fatia. Verificações efetivas e aprovação somente em PROJECT_STATUS.
