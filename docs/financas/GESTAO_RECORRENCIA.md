# F10g — Gestão de recorrência

**Aprovada em 02/12/2026**, incluindo os refinamentos de alinhamento dos cards apresentados. Gabriel respondeu “aprovado”, autorizando commit/push pela política vigente. Relato abaixo preserva a validação; estado atual em PROJECT_STATUS.

## Contexto em 02/12/2026

Gabriel aprovou F10f e refinamentos F10a/D195 e autorizou a próxima entrega. Código aprovado enviado em `84f96e9`, SHA remoto conferido, árvore limpa antes do levantamento. Escolhas F10g respondidas em D196–D198 antes das partes dependentes; entrega e alinhamentos posteriormente aprovados na mesma data.

## Pesquisa técnica local

- FIN-034 e seção 10 da especificação exigem que encerrar interrompa previsões futuras sem apagar passado ou pendências. Seção 14 pede definir ocorrência versus série antes de construir a edição.
- A agenda F10f deriva da regra `schedule`; apenas pagamento confirma uma ocorrência persistida. Consultas e cancelamento de formulário não gravam previsões.
- A identidade série/data é estável. O domínio atual exige que cada ocorrência materializada corresponda à regra única: valor, nome, destino, categoria e vencimento. Alterar essa regra diretamente depois de pagamentos pode invalidar fatos preservados. Alterações futuras exigem regras com vigência ou outro histórico explícito, além de validação/migração compatíveis.
- Encerramento não pode simplesmente excluir previsões já pagas nem fazer um recibo antigo recriar a regra anterior. Tokens e recibos devem detectar concorrência e retornar o estado atual em repetição.
- A consulta histórica precisa continuar mostrando valor/regra vigentes no vencimento. Previsões não se tornam cobranças reais pelo ato de editar/encerrar.
- Botão no detalhe mantém contexto; acesso independente é necessário para alcançar séries sem ocorrência no período, encerradas ou com término antes do primeiro vencimento. Painel direito pode apresentar cards compactos de séries sem substituir calendário por tabela.

## Critérios técnicos

- Conservar identidade série/data e evidência da regra que originou um pagamento; uma alteração futura não pode mudar silenciosamente o valor ou a classificação daquele registro.
- Manter despesas/vínculos já registrados quando um término retirar novos vencimentos da previsão, sem transformar um crédito/saída no extrato em exclusão implícita.
- Reavaliar elegibilidade de pagamento/correção, comparação histórica e rascunhos abertos quando houver nova regra. Duas janelas não podem sobrescrever a alteração uma da outra; repetir um pedido antigo não restaura configuração anterior.
- Prever regras anuais/mensais e fim de mês já confirmados, ausência de histórico, moedas separadas e restauração demo preservando preferências/layout. Consultar catálogo e abrir/cancelar formulário continuam sem gravar fatos.
- Registro materializado sem pagamento após remover vínculo conserva regra/valor originais e permanece na agenda, inclusive após término (D198). O extrato fica intacto.
- A escolha de apresentação deve preservar o mesmo painel, foco/retorno, expansão temporária e altura natural; não reintroduzir os modos visuais retirados em D195 nem etiqueta de dia removida.

## Alcance confirmado — D196

Editar nome, valor fixo, destino e categoria das novas séries manuais a partir de um vencimento escolhido, na referência ou futuro, preservando regras anteriores, pendências e pagamentos. Conta/moeda, frequência e dia original ficam preservados nesta entrega. Encerramento informa último dia inclusivo de previsão e mantém fatos já pagos, inclusive adiantados para vencimento posterior ao término. Nenhuma ação cancela o compromisso no fornecedor nem exclui despesa. Pausa/reabertura e valor variável ficam em entregas próprias.

Gabriel escolheu “Edição futura e encerramento (recomendado)”. A alternativa de começar só pelo encerramento não foi escolhida.

## Apresentação confirmada — D197

Gerenciar recorrência no detalhe de uma nova série manual abre formulário no painel direito. Recorrências, junto de Adicionar compromisso, oferece acesso às séries por cards compactos no mesmo painel, inclusive encerradas; escolher uma mostra informações grandes e ações. Calendário permanece à esquerda; confirmação do encerramento no próprio painel, sem janela flutuante. Cancelar/Escape retorna ao contexto; arraste/resize/foco e rolagem na página preservados.

Gabriel escolheu “Reutilizar painel direito (recomendado)”. Não criar novo card organizável de recorrências nesta entrega.

## Remoção posterior de vínculo — D198

As três escolhas foram respondidas antes do efeito dependente. D198: remover vínculo após alteração/encerramento preserva compromisso registrado com regra/valor originais e mantém despesa no extrato. O registro continua na agenda sem pagamento identificado, inclusive fora do término das previsões; não volta silenciosamente à regra atual. Nenhuma pergunta pendente. Não conectar dados reais, executar transferências ou cancelar serviços.

## Critérios já confirmados para implementação

- Edição por vigência em vencimento válido >= referência, valor positivo na mesma moeda, nome/destino/categoria validados; regras anteriores preservadas. Conta, frequência e âncora original não mudam.
- Término inclusivo na referência ou futuro, sem alongar um término original menor; registros já materializados/pagos e despesas preservados. Abrir/cancelar e consultar não gravam fatos.
- Pagamentos retêm evidência da regra usada. Formulário obsoleto deve detectar nova regra/pagamento; gravação atômica/idempotente com recibo, sem reaplicar comando antigo.
- Contrato versionado estrito com leitura de legados, migração sem reescrever fatos ao abrir e restauração demo preservando preferências/layout.
- Painel direito com cards de séries, detalhe grande, edição e confirmação no próprio painel. Estado de formulário/retorno/foco e rolagem na página preservados. Apenas séries manuais com agenda explícita; Energia histórica não muda.

## Resultado para revisão em 02/12/2026

Refinamento solicitado na revisão: título de Recorrências e controles voltar/fechar/expandir na mesma faixa do topo, sem linha separada criando espaço vazio. Detalhe do compromisso também alinha nome e selo/expansão, com valor logo abaixo; referências de valores alinhadas pela base do texto. Build web, lint pertinente e quatro fluxos Electron de composição/foco/gestão passaram; capturas ampla/estreita inspecionadas.

- Painel direito com catálogo de cards, detalhe de valor grande, edição por vigência e confirmação de encerramento. Cancelar/Escape/foco, altura natural e organização mantidos, sem novo card ou rolagem interna.
- `management.revisions` preserva regras e recebe nome/valor/destino/categoria com vencimento inicial; a última alteração registrada prevalece para as previsões a partir de sua vigência, sem apagar as revisões anteriores. Conta, moeda, frequência e âncora original permanecem iguais. `endedOn` limita somente novas previsões e pode anteceder o primeiro vencimento futuro.
- Ocorrências pagas guardam a revisão usada; ausência de referência representa regra original. Edição/encerramento não alteram registros materializados. Correção/remoção e novo pagamento continuam possíveis por seu valor original. Registro sem pagamento após gestão é identificado como valor registrado para aquele vencimento, separado da previsão atual.
- Contratos de leitura/alteração validados no main/worker/store; token inclui regra, eventos de gestão, categorias e ciclo de vínculos/pagamentos. Snapshot/recibo transacionais; repetição retorna estado atual. Schema demo 11 com `commitment_series_changes`; agregado 6/seed 6 só ao gerir série. Leitura dos formatos 1–5 e preferências/layout preservados, sem converter formato 5 ao abrir. Criar outra série após gestão mantém formato 6.
- `npm run check` passou com 286 Node, nove novos; depois da guarda final/caso adicional, os dez novos passaram novamente. Build desktop/web e lint pertinentes passaram. Quatorze fluxos Electron passaram; dois F10g repetidos após refinamento de texto também passaram. Capturas ampla/estreita e confirmação inspecionadas. Testes/falhas exclusivamente em perfis temporários.

## Limites e próxima proposta

Apenas novas séries manuais com regra explícita, valor fixo positivo, mensal/anual. Sem editar conta/moeda/frequência/dia original nem vencimentos anteriores à referência. Encerramento não estende término original, não reabre uma série e não cancela serviço no fornecedor. Energia histórica, faturas e importados preservados. Próxima proposta: **F10h — Pausa e retomada de recorrência**, ainda sem metodologia/interface confirmadas ou implementação iniciada. F10g aprovada; fluxo de commit/push em PROJECT_STATUS.
