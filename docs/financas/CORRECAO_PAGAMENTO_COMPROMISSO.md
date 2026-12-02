# F10e — Correção do vínculo de pagamento

Aprovada por Gabriel em 02/12/2026 com “Aprovado, vai para o proximo”. Commit e push autorizados pela política vigente; resultados abaixo registram a entrega apresentada em 01/12. Estado atual em PROJECT_STATUS.

## Levantamento em 01/12/2026

Gabriel autorizou a próxima entrega após a aprovação e envio da F10d (`c559126`). Respondeu às caixinhas antes da implementação: “Preservar a despesa” e “Troca direta e remoção no painel”. Decisões D191–D192.

## Decisões confirmadas — D191–D192

1. Preservar sempre a despesa ao trocar/remover vínculo, mantendo saldo e gastos. Troca aponta para outra saída compatível; remoção faz o compromisso voltar a A vencer/Vencido sem apagar o débito. Mesmo quando a saída foi criada pela F10d, exclusão posterior permanece separada em Movimentações.
2. Corrigir vínculo no detalhe pago abre o painel direito com a despesa atual (descrição, data, categoria e valor) e outras compatíveis. Troca direta em uma gravação preserva Pago; remoção tem explicação e confirmação no mesmo painel. Cancelar/Escape retorna ao detalhe. Preservar calendário, filtros, layout e rolagem na página.

Manter o alcance já confirmado em D190: avulsos manuais do FinDesk, valor integral e mesma conta/moeda, sem faturas/séries/arquivo nem pagamentos divergentes.

## Pesquisa técnica local

- A associação está em `CommitmentOccurrence.paymentMovementId`. Trocar/remover esse campo pode preservar integralmente os movimentos e categorias; status/data/contagem são derivados e os filtros precisam continuar coerentes.
- A tabela `commitment_payments` atual reserva compromisso e movimento com unicidade histórica. Depois de remover vínculo, é necessário permitir novo pagamento e reutilizar uma despesa que ficou livre, sem apagar os recibos anteriores.
- A repetição de um pedido F10d antigo hoje exige que seu movimento ainda esteja associado. Após correção/remoção, o retorno precisa representar o estado atual e não reaplicar o passado nem apontar corrupção em uma mudança legítima.
- Tokens precisam detectar inclusive ciclos pagar→remover e trocar A→B→A. Formulários antigos de despesas também não devem voltar a ser aceitos quando a associação retorna ao estado inicial. Preservar recibos/versionamento em migração transacional.
- Troca direta exige revalidar a nova despesa (conta/moeda/valor/data e ausência de outro vínculo) na gravação. Remoção e eventual exclusão conjunta dependem da resposta sobre metodologia; não implementar essas alternativas antes dela.
- Reutilizar painel direito, altura natural, rolagem na página e consulta temporária já existentes. Não alterar preferência de layout ao abrir o formulário.

## Critérios

- Troca ou remoção preserva integralmente movimentos, saldo, categorias, origem/ID, valor e vencimento do compromisso. Revalidar origem manual, ausência de série, valor positivo e vínculo atual no processo privilegiado.
- Troca somente para outra despesa integral da mesma conta/moeda, com data disponível e sem associação a outro compromisso. Manter Pago e derivar data/categoria da saída escolhida. Remoção restaura A vencer/Vencido e pendência anterior conforme o vencimento.
- Preservar filtros e oferecer Ver compromisso / Voltar ao período quando a mudança retirar o item da consulta. Cancelar/Escape não escreve e retorna foco/seleção. Remover vínculo exige confirmação explícita no painel, sem exclusão de despesa.
- Escrita atômica, recibos idempotentes e versões que detectem pagar→remover e trocar A→B→A. Pedidos antigos de pagamento/correção/edição retornam estado atual sem reaplicar valores/vínculos anteriores, inclusive após exclusão separada de despesa já liberada.
- Migração mantém recibos antigos; novo pagamento após remoção e reaproveitamento explícito de despesa liberada são possíveis. Formulários antigos de despesa tornam-se obsoletos mesmo após remover o vínculo.
- Persistência, rollback, concorrência, repetições, filtros/teclado, proteção/liberação no extrato e reabertura/restauração verificados em perfis temporários. Sem gravação de teste nos bancos normais.

## Resultado para revisão

Corrigir vínculo abre painel com despesa atual e outras compatíveis; a troca mantém Pago. Remover vínculo apresenta confirmação dentro do painel, com foco adequado e Escape/Cancelar retornando ao detalhe. Despesa e caixa permanecem intactos, inclusive para saídas criadas pela F10d. Filtros e consulta temporária são preservados; a despesa liberada volta a permitir edição/exclusão próprias no extrato.

Migração demo 9 preserva/valida recibos F10d e guarda correções sem reservar historicamente um vínculo que já foi removido. Eventos compõem versões para compromisso e despesas, detectando ABA. Pedidos repetidos retornam o estado atual, inclusive ausência de associação e despesa antiga excluída separadamente; não reaplicam o passado. Preferências 3 e agregado 4/seed 6 preservados. Nenhuma dependência nova.

`npm run check` passou com **266 testes Node**, incluindo nove novos. Build web passou; os **10 fluxos Electron** de Compromissos/armazenamento passaram nas rodadas pertinentes. A primeira rodada identificou foco perdido ao abrir confirmação; após a correção de foco, lint/build e ambos os fluxos F10e passaram novamente. Capturas ampla/estreita e confirmação inspecionadas. Testes/falhas somente em perfis temporários. Reinício do PC durante implementação: arquivos/decisões salvos foram conferidos e o trabalho retomado. Entrega aguarda revisão; sem commit/push da F10e.
