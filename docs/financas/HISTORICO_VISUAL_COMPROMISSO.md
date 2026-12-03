# F10i — Histórico visual do compromisso

## Pedido e pesquisa em 02/12/2026

Gabriel pediu uma sugestão para ocupar o espaço livre do card de detalhes e observou que valores fixos geram uma evolução quase plana. Forneceu o detalhe de Energia e o minigráfico de Movimentações como referência. As duas escolhas foram confirmadas nas caixinhas antes da implementação; F10h continua pronta para revisão, sem aprovação/commit/push.

- Energia possui nove recibos anteriores à abertura do caixa (novembro/2025 a julho/2026) e pagamento de outubro/2026 vinculado a mov-energia: oito de R$ 100, um de R$ 110 e um de R$ 120, somando R$ 1.030. Não há registros de agosto/setembro; frequência mensal não comprova pagamentos nesses meses.
- A série explícita e seus registros já existem; nenhuma fonte nova ou cobrança fictícia precisa ser criada. Histórico anterior tem quantia e data de pagamento nullable; ocorrência atual usa o vínculo com despesa. Remover vínculo retira evidência de pagamento, mas conserva obrigação/saída conforme D198.
- Minigráfico de Movimentações já usa SVG, área discreta, escalas e interação por mouse/teclado. É possível seguir sua linguagem visual sem nova dependência, preservando arraste, resize e foco do card.
- Acumulado informa a soma dos pagamentos registrados e continua subindo quando cada pagamento tem o mesmo valor. Não equivale a custo completo da relação nem ao saldo de caixa quando o histórico é incompleto. Por pagamento evidencia aumentos sem confundir valor individual com acumulado.
- Previsões, pendências sem pagamento e pausas não devem virar pagamentos/zeros no gráfico. Uma única série mantém moeda original; conversão de exibição deve seguir a regra já existente e preservar precisão, sem somar moedas diferentes.

## Decisões confirmadas — D201–D202

1. Acumulado / Por pagamento, começando pelo acumulado, em gráfico no card atual abaixo da variação. Linha verde, área discreta e dica acompanhando posição do mouse, com data, valor e acumulado. Alternativa: somente histórico do valor individual. Só pagamentos identificados até a referência disponível; poucos dados não produzem curva inventada.
2. Todo histórico conhecido da série com período/cobertura identificados; alternativa: últimos 12 meses até a referência, com acumulado limitado a essa janela. Trocar compromisso atualiza gráfico sem alterar calendário/fatos. Meses sem registro continuam identificados, sem afirmar gasto zero.

## Critérios da implementação confirmada

- Reunir recibos históricos e vínculos de pagamento sem duplicar IDs/fontes. Datas efetivas, pagamentos no mesmo dia e adiantados precisam continuar identificáveis na dica.
- Preservar ausente versus zero: valor desconhecido/erro de precisão não deve gerar total ou linha parcial enganosa.
- Diferenciar ausência de histórico vinculado, pagamento único, série com lacunas e cobertura disponível. Não inventar comparação anterior ou novas séries para avulsos/faturas.
- Interação mantém dados reais: dica pode acompanhar o mouse, mas não interpola uma cobrança inexistente entre dois registros. Acesso por teclado, movimento reduzido e seleção visual preservados.
- Gráfico adapta a largura do card; expansão temporária/resize salvo seguem D55–D76. Não gravar novo tamanho apenas por trocar visualização ou passar o mouse.

Gabriel confirmou “Acumulado + Por pagamento” e “Todo histórico conhecido” antes do código dependente. Datas efetivas de pagamento no eixo; vencimentos também identificados na dica, incluindo adiantados e pagamentos feitos no mesmo dia. O acumulado por data representa todos os pagamentos conhecidos até aquela data; não cria uma ordem intradiária fictícia.

## Critérios de aceitação

- Unir recibos históricos identificados e pagamentos vinculados à mesma série, até a referência. Não repetir movimento/registro, nem transformar pendência, previsão, pausa ou vínculo removido em pagamento. Dados financeiros persistidos intactos.
- Somar centavos originais com precisão; converter exibição pela regra existente, uma vez por quantia/acumulado. Ausência, incompatibilidade ou estouro deixam estado explícito, sem somar zero nem publicar total parcial enganoso.
- Acumulado em degraus por data efetiva; Por pagamento preserva valores individuais, inclusive quando coincidem no dia. Dica identifica o pagamento/vencimento e o acumulado da data; lacunas são intervalos sem registro, não prova de ausência de gasto.
- Apenas série explícita; não associar avulsos por nome nem duplicar evolução de faturas. Sem pagamentos: estado vazio; um pagamento: ponto conhecido, sem fabricar curva.
- Gráfico verde/área discreta no card, com largura/altura responsivas e escala/valores/datas legíveis. Mouse, teclado e movimento reduzido; gestos do gráfico não arrastam o card. Na revisão esclarecida por Gabriel em 02/12/2026, a dica fica acima da referência destacada na linha, mantendo a altura quando somente o mouse sobe/desce, e pode sair do contêiner, limitada apenas à janela. Mesma âncora pelo teclado. Sem novo scroll interno.
- Alternância/hover não salva tamanho nem muda período/fatos. Altura natural, expansão temporária e layouts salvos preservados. Testes pertinentes somente em perfis temporários.
- Revisão visual solicitada em 02/12/2026: nos dois modos, a dica mostra o total acumulado no topo direito, ao lado da data/quantidade, sem o texto visível “Acumulado registrado” nem a linha inferior que ele ocupava. Pagamentos e vencimentos ficam abaixo, com valores e âncora preservados.
- Revisão de altura em 02/12/2026: retirar o aviso abaixo do gráfico; a composição padrão com histórico fica alinhada ao calendário. Sem registros para gráfico, detalhe selecionado com altura padrão usa apresentação compacta de 350 px, crescendo conforme os dados/formulários exigirem. Altura personalizada diferente do padrão continua respeitada. Trocar item não grava preferências; resize começa pela altura compacta visível, com cancelamento e teclado preservados. A faixa cinza indica meses completos sem registros e a dica identifica seus limites exatos; não indica gasto zero.

## Resultado e limites

`application/commitment-history-chart.ts` reúne somente recibos históricos pagos e ocorrências com despesa vinculada, da série explícita e até a referência. Datas efetivas definem o eixo; vencimentos permanecem na dica, inclusive para adiantados. Pagamentos na mesma data preservam seus valores individuais; o acumulado é o total ao fim dessa data, sem ordem intradiária inventada. Soma em centavos originais, com conversão individual/do acumulado uma vez; desconhecido, estouro e câmbio indisponível têm estados próprios, sem total parcial enganoso.

O componente SVG no detalhe abre em Acumulado e alterna para Por pagamento. No acumulado, o ponto acompanha o trecho horizontal conhecido; no valor individual, seleciona um pagamento real. Após esclarecer D201, Gabriel definiu a dica acima da referência destacada na linha, usando as coordenadas do ponto tanto por mouse quanto por teclado. Mover o mouse só na vertical não desloca a dica se a referência permanecer igual. A camada nativa flutuante pode ultrapassar a superfície/card sem corte pelos ancestrais; apenas as bordas da janela limitam a posição. Sair, rolar ou redimensionar dispensa a dica. Setas, Home e End percorrem registros, incluindo pagamentos no mesmo dia; Escape fecha primeiro a dica e depois permite o retorno do card. Meses completos entre pagamentos da série mensal recebem faixa de lacuna; a frequência anual não trata os meses normais entre vencimentos como faltantes. Ausência de faixa não comprova histórico completo.

Largura responsiva, marcadores redondos e altura entre 180 e 360 px. A altura usa a preferência do card fora do foco, evitando que a expansão temporária eleve permanentemente seu mínimo. Sem rolagem interna: conteúdo adicional aumenta o card e a página. Alternância, hover, foco e navegação histórica não gravam fatos ou layout. Avulsos e faturas sem série explícita não ganham associação por nome.

Sem nova dependência, IPC, fonte, tabela, migração ou preferência. Agregado e SQL seguem a F10h; o gráfico apenas lê os fatos já disponíveis. Verificações efetivas e aprovação ficam em PROJECT_STATUS.md.
