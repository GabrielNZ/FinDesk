# F10d — Marcar compromisso como pago

Aprovada por Gabriel em 01/12/2026 com “Aprovado”. Commit e push autorizados pela política vigente. Verificações e estado atual em PROJECT_STATUS; F10e permanece proposta.

## Levantamento em 01/12/2026

F10c aprovada e enviada ao remoto no commit `5ee013a`. Gabriel respondeu às duas caixinhas antes da implementação: “Vincular ou registrar saída (recomendado)” e “Avulsos manuais primeiro (recomendado)”. D189–D190 registram as escolhas.

## Decisões confirmadas — D189–D190

1. Botão Registrar pagamento no detalhe; formulário temporário no painel direito. Escolha explícita de despesa existente com mesma conta, moeda e valor, sem vínculo anterior. Registrar saída cria uma única despesa e a vincula atomicamente, após conferir data/valor/categoria. Vínculo existente não altera caixa; novo registro altera uma vez. Nenhuma associação automática pelo nome; não executar transferência bancária.
2. Começar pelos avulsos manuais cadastrados no FinDesk, positivos e integrais. Faturas, séries, itens de arquivo, valores divergentes e pagamentos parciais fora. Data real do movimento dentro do histórico de caixa até a referência fictícia 29/10/2026, independente do vencimento. Calendário conserva vencimento, detalhe mostra data efetiva. Pendência anterior desaparece quando paga; filtros mantidos, com Ver compromisso / Voltar ao período quando necessário.

## Pesquisa técnica local

- `CommitmentOccurrence.paymentMovementId` já representa associação explícita a despesa. O domínio exige mesma conta, moeda e valor integral, e não permite reutilizar um movimento em duas ocorrências.
- O registro de despesa atual aceita datas estritamente posteriores à abertura da conta e até `snapshot.asOf`. Essa restrição precisa valer também na seleção de uma despesa para pagamento. Obrigações podem anteceder a abertura; isso não autoriza criar um débito fora do histórico de caixa.
- Reutilizar o planejamento de despesa e seus recibos/categorias/regras, sem chamar outra transação dentro da transação de pagamento. Associar e eventualmente criar débito precisam confirmar ou reverter juntos.
- A exclusão de uma despesa vinculada já viola a integridade do domínio. O fluxo precisa orientar o usuário e proteger conta/valor/vínculo contra edição/exclusão concorrente. Corrigir/desfazer associação exige escopo próprio; não presumir esse comportamento agora.
- Repetições de edição/cadastro F10c conservam identidade e recibos. Registrar pagamento não deve quebrar a repetição legítima de pedidos anteriores nem permitir reabrir ou sobrescrever um item já pago.
- A UI de Compromissos já tem seleção, retorno temporário de período e formulário com altura natural. Preservar layout, foco/teclado, consulta e rolagem na página.

## Critérios

- Nome/valor/conta/moeda e origem do compromisso preservados. Seleção de pagamento existente explícita; somente despesas compatíveis disponíveis, em todo o histórico válido, sem presumir vínculo por descrição.
- Débito novo na moeda/conta do compromisso, magnitude integral, data posterior à abertura e até a referência fixa da demo; categoria conferida no formulário. Novos gastos aparecem uma vez no extrato/análises; vínculo com despesa existente não cria consumo nem saída novamente.
- Validação de contrato e elegibilidade também no main/worker/store. Pagamento e débito confirmam ou revertem juntos. Pedidos repetidos não duplicam gasto nem reabrem compromisso; versões desatualizadas e despesa já utilizada são recusadas.
- Editar conta/valor ou excluir despesa vinculada não pode quebrar o vínculo. Identificação na interface orienta essa restrição. Corrigir/desfazer associação continua fora deste alcance.
- Cancelar/Escape não escreve e devolve foco/seleção; erros preservam campos. Formulário cresce naturalmente sem rolagem interna. Após gravar, estado Pago, data real e contagem conhecida atualizados, mantendo vencimento e consulta; Ver compromisso quando filtros o ocultarem.
- Reabertura/restauração e migração preservam dados legados/preferências/layout. Testes de caixa, totais, datas/moedas, concorrência, idempotência e rollback, além do fluxo Electron, somente em perfis temporários.

## Resultado para revisão

Botão e formulário implementados no painel direito, com resumo na moeda original, escolha explícita e busca entre despesas compatíveis, sem seleção presumida. Registrar saída confirma data/categoria; quando já houver candidatos, o formulário informa a existência deles antes de criar outro débito. Listas crescem na página com Mostrar mais; não há rolagem interna. Cancelar/Escape retorna foco/seleção; erros conservam os campos. Estado Pago, data efetiva e contagem conhecida atualizam, mantendo vencimento e filtros. Itens ocultos ou retirados de Pendências anteriores podem ser consultados por Ver compromisso / Voltar ao período.

Schema demo 8 acrescenta `commitment_payments`, mantendo preferências 3 e agregado formato 4/seed 6. Débito, categoria/regras, recibos e vínculo são atômicos. Recibos de cadastro e edição antigos continuam retornando o estado atual após pagamento. Conta/valor e exclusão da despesa vinculada ficam protegidos também no processo privilegiado; a interface explica a restrição. Sem nova dependência ou execução de transferência bancária.

`npm run check` passou com **257 testes Node**, incluindo oito novos de pagamento, além de tipos/templates, lint e formatação. Build web e **14 fluxos Electron** de Compromissos, despesas e armazenamento passaram. Capturas de vínculo, saída ampla/estreita e detalhe pago inspecionadas. Todos os testes/falhas usaram perfis temporários. Entrega aprovada em 01/12/2026; evidências anteriores válidas reutilizadas para o commit, sem nova mudança de código.
