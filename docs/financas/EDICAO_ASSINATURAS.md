# F11d — Edição de assinatura manual

## Escopo do levantamento em 19/12/2026

Editar um serviço cadastrado manualmente no FinDesk, preservando sua identidade e o histórico. A [especificação de Finanças](../FINANCAS_SPEC.md) prevê edição pelo item ou detalhe em painel direito. O [cadastro da F11c](CADASTRO_ASSINATURAS.md) já define os campos, a prévia, o tratamento de imagens locais e a volta à consulta. Pausa, encerramento, vínculo de cobranças e inativação automática continuam em entregas próprias.

## Decisões confirmadas por Gabriel em 19/12/2026 — D211 e D212

1. Oferecer um lápis ao lado do nome no card compacto e no expandido. O painel abre preenchido sem alterar a seleção e permite conferir a prévia antes de salvar.
2. Permitir trocar conta e cartão dentro da moeda original, além de nome, valor, periodicidade e próxima data.
3. Manter a imagem atual por padrão e permitir trocar ou remover a cópia local ao salvar. Mostrar iniciais ao remover, preservar o original e observar os limites da D210.

## Critérios de aceitação

- Os três serviços iniciais têm origem de arquivo. Apenas os registros manuais criados pelo FinDesk têm origem manual com fonte `findesk-manual-subscription`. Conferir essa condição também na gravação. Manter ID, origem, estado, posição e tamanho do card.
- O valor original está em `SubscriptionFact.billingAmount`. Preencher com ele mesmo quando a consulta exibe conversão. Usar centavos positivos e data civil a partir da referência da demo. Alterar de R$ 29,90 mensais para R$ 240,00 anuais deve mostrar R$ 20,00 de equivalente mensal e R$ 240,00 na renovação. Não criar movimento, compra, compromisso, fatura nem ponto de histórico.
- Preservar filtros e seleção dos serviços ainda visíveis conforme D205. Se a mudança ocultar o serviço, oferecer **Ver assinatura** e **Voltar à consulta anterior**, com conta, moeda, mês e modo do período. Cancelar ou pressionar Escape descarta o rascunho.
- O banco demo 13 guarda um recibo de criação por serviço em `subscription_requests`. Preservar esse recibo e controlar as revisões de edição à parte, como na [F10c](EDICAO_COMPROMISSO.md). Uma repetição não deve desfazer edições posteriores. Recusar formulário desatualizado, inclusive após uma mudança seguida de reversão.
- O carregamento de imagem atual guarda o resultado por ID. Para permitir substituição ou remoção, atualizar card e seleção juntos e impedir que uma leitura atrasada restaure a imagem antiga. Falha de leitura não deve equivaler a pedido de remoção.
- Verificar atomicidade, reabertura, restauração, teclado, janelas ampla e estreita e preservação dos demais fatos e preferências em perfis temporários.

## Implementação

O painel reutiliza o formulário da F11c. O lápis abre a edição sem selecionar ou expandir o serviço. O card expandido continua aberto durante a edição. O nome recebe o foco inicial. Cancelar preserva os dados e devolve o foco ao lápis quando visível. Uma edição concorrente mantém o rascunho e pede que você cancele e reabra o painel para conferir os dados atuais.

A [migração demo 14](../DATA_MODEL.md) acrescenta recibos de edição. O canal específico de edição segue a [validação de remetente do Electron](https://www.electronjs.org/docs/latest/tutorial/security#17-validate-the-sender-of-all-ipc-messages) e mantém a verificação de imagens da F11c. Só uma substituição envia o novo PNG. A remoção exige pedido explícito. O card e o resumo compartilham a leitura de imagem por ID e revisão. Nenhuma dependência nova.

As verificações de persistência ficam em `tests/persistence/subscriptions.test.mjs` e as de interface em `tests/desktop/subscriptions.spec.ts`, dentro de `FinDesk-Project/`. Resultados e situação de aprovação em [PROJECT_STATUS](../../PROJECT_STATUS.md).
