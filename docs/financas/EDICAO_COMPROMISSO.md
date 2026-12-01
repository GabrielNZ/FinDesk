# F10c — Edição de compromisso avulso

Aprovada por Gabriel em 01/12/2026 com “vamos paar a proxima”. Commit e push autorizados pela política vigente; o resultado abaixo registra a validação apresentada em 30/11. Estado atual em PROJECT_STATUS.

## Decisão confirmada em 30/11/2026 — D188

Gabriel escolheu “Editar avulsos primeiro”. Lápis no card de detalhes dos compromissos cadastrados manualmente no FinDesk, sem pagamento identificado e sem série. Formulário preenchido no painel direito: nome, valor positivo, vencimento, destino, categoria opcional e conta da mesma moeda. Salvar preserva identidade e origem, atualiza calendário/totais e não movimenta o saldo. Cancelar ou Escape retorna ao detalhe anterior. Alteração que retira o item da consulta mantém filtros e oferece Ver compromisso / Voltar ao período temporários, conforme D187. Faturas, itens importados, séries e marcar pago ficam fora desta entrega.

## Critérios de aceitação

- Elegibilidade e validação no processo privilegiado, além da interface. Recusar IDs inexistentes, itens pagos, séries e origens alheias ao cadastro manual do FinDesk.
- Preservar ID, origem e todos os demais fatos; moeda original permanece igual, inclusive na troca de conta. Valores positivos em centavos inteiros e datas civis válidas, sem limitar à abertura da conta.
- Detectar formulário desatualizado antes de escrever. Repetir a mesma solicitação retorna o resultado atual sem reaplicar uma versão antiga; reutilizar o identificador com conteúdo diferente é recusado.
- Repetir um cadastro original depois da edição não recria nem desfaz o compromisso. Migração e recibos locais transacionais preservam dados existentes; restauração explícita limpa os recibos da demo, mantendo preferências/layout.
- Formulário conserva campos em erro; cancelamento não grava. Foco inicial no nome e retorno ao lápis/detalhe ao cancelar, sem saltar a página. Campos e ações permanecem dentro do card, com expansão natural e rolagem na página.
- Verificar atualização dentro e fora da consulta, retorno à seleção anterior, reabertura, concorrência, tentativas repetidas e rollback. Todos os testes de persistência e Electron usam perfis temporários.

## Pesquisa técnica local

O cadastro F10b encontra repetições pelo identificador externo e compara os campos atuais. A edição exige guardar o pedido original separadamente para que uma repetição posterior não reverta correções. O fluxo de despesas já usa recibos de edição e token com revisão; reutilizar esse padrão, com contratos próprios de compromisso. Não há dependências novas nem necessidade de alterar fatos financeiros existentes para disponibilizar a edição.

## Resultado para revisão

Formulário reutilizado com preenchimento inicial, contas da mesma moeda, lápis elegível e retorno de foco/seleção. Consultas fora do período usam o retorno temporário existente. Migração demo 7 cria `commitment_requests` e `commitment_edits`; cadastros legados recebem recibo original antes da primeira edição, na mesma transação. Preferências 3 e agregado formato 4/seed 6 permanecem iguais. Token inclui ocorrência e revisão, detectando inclusive A→B→A; conflito pede cancelar e reabrir para revisar os dados atuais. Nenhum movimento de caixa é criado.

Cinco novos testes de persistência/worker cobrem invariância dos demais fatos, origem/ID, trocas válidas/inválidas de moeda, elegibilidade, contratos fechados, reabertura, restauração, migração legada, rollback e repetição de criação/edição sem reverter versões posteriores. `npm test` passou com 249 testes Node. Tipos/templates, lint, formatação e build web passaram. Seis fluxos Electron de Compromissos/armazenamento passaram; o fluxo F10c também passou após acrescentar concorrência e capturas ampla/estreita, inspecionadas. Todos os testes usam perfis temporários. Entrega aguarda aprovação; sem commit/push da F10c.
