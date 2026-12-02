# F10f — Cadastro de compromisso recorrente

**Aprovada em 02/12/2026**, junto dos ajustes do calendário D195. Gabriel autorizou commit/push e levantamento da F10g ao responder “Aprovado! Vamos para o proximo”. Verificações efetivas e continuidade em PROJECT_STATUS.

## Levantamento em 02/12/2026

Gabriel aprovou a F10e e autorizou a próxima entrega. F10e commitada/enviada em `5fffbae`, SHA remoto conferido e árvore limpa antes deste levantamento. Respondeu antes do código: “Mensal/anual com valor fixo” e “Agenda pela regra vigente”. Decisões D193–D194.

## Decisões confirmadas — D193–D194

1. Reutilizar Adicionar compromisso e painel direito com Avulso / Mensal / Anual. Recorrente de valor fixo positivo, conta, nome, destino/categoria, primeiro vencimento e término opcional. Primeiro vencimento na referência da demo (29/10/2026) ou depois, sem gerar histórico anterior. Dia mensal original preservado com ajuste só no mês curto (31/01 → 28/02 → 31/03); anual 29/02 usa 28/02 nos anos comuns. Sem ajuste por dias úteis. Valor variável fica fora desta entrega.
2. Mostrar agenda por regra vigente no período consultado, sem parar após 12 meses, respeitando primeiro/término. Cada ocorrência das novas séries manuais pode usar pagamento/correção F10d/F10e, afetando somente aquela ocorrência e sem associação automática. Previsto não é pagamento, histórico observado ou saldo. Energia histórica preservada.

## Pesquisa técnica local

- A série atual só descreve frequência mensal/anual, destino, conta/categoria, origem e histórico observado; não possui regra de agenda. A Energia fictícia não pode passar a gerar previsões por ter frequência informada.
- O agregado atual (formato 4/seed 6) é estrito. Regras novas precisam de contrato versionado, com leitura dos legados e sem alterar os fatos históricos ao abrir. Previsões devem ser identificadas, não declaradas como despesas/pagamentos observados.
- Datas devem ser derivadas do dia original, evitando deriva 31→28→28. Ano/mês/dia civil e término inclusivo exigem validação, inclusive nos limites do calendário e bissextos.
- As ações atuais F10d/F10e restringem série. A expansão proposta é somente para as novas séries manuais com regra explícita; faturas, importados e Energia histórica permanecem fora. Edição de série e pausa/encerramento exigem entrega própria.
- Cancelar um formulário não deve criar débito nem registros órfãos. Ao confirmar pagamento de ocorrência prevista, é necessário preservar identidade por série/vencimento e confirmar ocorrência/vínculo/débito juntos, prevenindo duplicidade e conflito.
- Contagem de pagamentos e comparação histórica não podem incluir previsões como cobranças reais. Valores/moedas originais preservados; geração de agenda não altera caixa.

## Critérios

- Cadastro atômico/idempotente, campos validados no renderer e processo privilegiado, moeda da conta e origem manual explícita. Categoria opcional válida, início na referência ou futuro, término inclusivo não anterior ao início.
- Agenda derivada da regra por período, sem escrita ao navegar e sem limite artificial de 12 ocorrências. Datas ancoradas no primeiro dia original, inclusive bissextos/limites do calendário. Não gerar histórico de pagamento anterior.
- Ocorrências previstas identificadas na consulta/detalhe e no subtotal quando houver previsões. Não entram em caixa, contagem de pagamentos ou referências históricas reais. Mesmas regras de precisão/moedas e nenhuma soma BRL/USD direta.
- Identidade estável por série/vencimento; confirmar pagamento materializa somente essa ocorrência e confirma vínculo/débito juntos. Cancelar não grava ocorrência órfã. Duplicidade/conflito/repetição não pode gerar dois pagamentos nem alterar os outros meses.
- Pagamento/correção expandidos somente para novas séries manuais com regra explícita; Energia histórica, faturas e importados continuam fora. Remover vínculo preserva despesa e devolve ocorrência a prevista/pendente.
- Preservar avulso, layout/foco/altura natural, consulta temporária e preferências. Contrato versionado com leitura estrita dos legados e migração sem alterar fatos históricos. Testes pertinentes de datas, persistência, dinheiro, concorrência e Electron somente em perfis temporários.

## Resultado para revisão em 02/12/2026

- Cadastro no painel direito com escolhas de frequência, datas/previsão e término inclusivo. Agenda recalculada para o período consultado, sem gravar projeções ao navegar ou abrir/cancelar pagamento.
- Regra no agregado 5/seed 6, compatível com os formatos anteriores; schema demo 10 acrescenta recibo de criação de série. Preferências 3 e Energia histórica preservadas. Abertura normal não converte o agregado 4 para 5; a conversão ocorre no cadastro da primeira série manual.
- Identidade por série/vencimento; confirmar pagamento grava somente essa ocorrência com o vínculo e eventual débito. Remover vínculo mantém saída e devolve previsão. Contagem/comparação histórica não usa projeções como pagamentos ou cobranças observadas.
- 11 testes novos de persistência/domínio passaram. A rodada conjunta validou 276/277 Node; uma expectativa de versão em teste antigo foi corrigida e os 13 testes da suíte afetada passaram novamente. Tipos/templates, lint, formatação, build web e 12 fluxos Electron passaram. Capturas ampla/estreita e detalhe anual inspecionadas. Testes/falhas exclusivamente em perfis temporários; aplicação normal aberta para revisão. Estado detalhado em PROJECT_STATUS.

## Limites e próxima proposta

Valor fixo positivo, mensal/anual, sem ajuste de dias úteis; primeiro vencimento na referência da demo ou depois. Consulta admite intervalos de até 100 anos por vez como proteção de trabalho, sem limitar a duração da regra nem impedir consultar um mês posterior. Frequência histórica sozinha não gera agenda. Pagamento integral/mesma conta/moeda e seleção explícita continuam obrigatórios. A edição avulsa não altera séries; gestão de regra, pausa/encerramento e valores variáveis exigem entrega própria. Continuidade autorizada: levantamento da **F10g — Gestão de recorrência**, com escolhas ainda abertas e nenhuma implementação dependente iniciada.
