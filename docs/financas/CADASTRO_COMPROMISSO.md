# F10b — Cadastro de compromisso avulso

Aprovada por Gabriel em 30/11/2026. Código no commit `c29e658`, aprovação registrada e enviada no `93b59c5`; os resultados abaixo descrevem a revisão anterior à aprovação. Continuidade de edição em [EDICAO_COMPROMISSO.md](EDICAO_COMPROMISSO.md). Estado vigente em PROJECT_STATUS.

## Decisões confirmadas em 29/11/2026

Gabriel escolheu o botão “+ Adicionar compromisso” na barra de Compromissos e formulário completo no painel direito, substituindo temporariamente o detalhe e devolvendo a seleção ao fechar. Campos: nome, valor positivo obrigatório, vencimento, conta, destino e categoria opcional. A moeda é a da conta. Aceitar datas passadas e futuras segundo a referência fictícia fixa de 29/10/2026. Criar obrigação sem pagamento identificado e sem movimento de caixa; saldo não muda. Recorrência, marcar pago e reconciliação ficam fora desta entrega.

Se o registro ficar fora dos filtros atuais, manter a consulta e oferecer “Ver compromisso”. A ação abre temporariamente o mês/dia do registro e “Voltar ao período” restaura a consulta e seleção anteriores. Dentro da consulta, selecionar o dia salvo automaticamente. Categoria/filtro/conta também podem excluir o registro; a indicação deve dizer “fora da consulta atual”, sem alterar filtros silenciosamente.

## Critérios de aceitação

Validação do pedido tanto na interface quanto no processo privilegiado; ID e origem manual explícitos; escrita atômica e idempotência por requestId. Conta/moeda e data civil válidas, inclusive antes da abertura da conta, pois a obrigação não altera o caixa; texto limitado, categoria existente quando escolhida. Reabertura preserva o registro; restauração explícita da demo repõe somente a demo, preservando preferências. Nenhum débito ou receita é criado. Datas fora do intervalo ficam visíveis somente pela visualização temporária solicitada, sem entrar nos totais da consulta. Testes usam perfis temporários.

## Resultado para revisão

Formulário no card direito, com foco inicial em Nome e retorno ao botão ao cancelar. Um pedido repetido com mesmo conteúdo retorna o mesmo ID; conteúdo diferente é recusado. Pedidos inválidos e falha de escrita preservam o snapshot anterior. Campos opcionais ficam ausentes/sem categoria, não geram classificação presumida. `demo.sqlite` mantém o esquema 6 e o agregado formato 4/seed 6; os novos campos são aceitos no registro manual sem regravar os antigos. Um cadastro passado anterior à abertura da conta também é aceito como obrigação histórica e não altera movimentos.

`npm run check` passou com 244 testes Node, incluindo dois novos de persistência. Após o refinamento de data/foco, build completo, teste de persistência pertinente e três fluxos Electron de Compromissos passaram. A troca de detalhe por formulário agora atualiza a altura natural do card: campos e ações ficam dentro da borda sem alterar a altura salva, inclusive após redimensionar largura/altura. Build, tipo dos testes, lint/formatação pertinentes e fluxo Electron F10b passaram depois da correção. Capturas do formulário compacto e estreito foram inspecionadas. Testes/falhas usaram somente perfis temporários. A entrega aguarda aprovação; sem commit/push.
