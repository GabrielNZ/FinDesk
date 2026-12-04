# F11b — Evolução do preço das assinaturas

## Decisões confirmadas em 04/12/2026

Gabriel confirmou nas caixinhas linha com pontos no card expandido e histórico com marcador previsto separado. D207/D208 registradas antes da implementação dependente.

- Gráfico individual acima do histórico, somente no card expandido; cards fechados, seleção múltipla e resumo numérico preservados.
- Todo histórico identificado da assinatura até a referência da demo, por data de compra/saída, sem repetir pagamento da fatura. Um registro aparece como ponto isolado. Ausência não vira zero; linha apenas liga observações, sem preencher cobranças ausentes.
- Comparação das últimas duas cobranças comparáveis: Netflix R$ 39,90 em 21/09/2026 e R$ 49,90 em 21/10/2026, diferença +R$ 10 (+25,1%). Não afirmar causa contratual. Moedas originais preservadas, diferença monetária convertida uma vez; percentual calculado nos originais, com base positiva. Registros no mesmo dia continuam separados; sem ordem comprovada, não inferir uma última cobrança única para a comparação.
- Próxima data/valor cadastrados aparecem como marcador vazado separado e identificado Prevista: Netflix R$ 49,90 em 21/11/2026. Nenhuma geração de agenda, soma ou movimento. Valor anual integral R$ 239,90; equivalente mensal permanece somente no resumo.
- Dica acima do ponto, fora do recorte do card, com data, valor e origem. Teclado consulta pontos; Escape, saída, rolagem e resize dispensam. Gráfico acompanha tamanho do card e rolagem fica na página.

## Pesquisa e critérios

A base contém duas compras vinculadas de Netflix e uma despesa para cada serviço genérico. `subscriptionRows` já oferece vínculos e originais; `CommitmentHistoryChartComponent` demonstra SVG responsivo e popover manual nativo acima do ponto. Não é necessária dependência, nova fonte, migração ou IPC.

Validar cálculo, precisão, moeda/conversão indisponível, ausência, registro isolado, múltiplas cobranças no mesmo dia, previsão fora das somas e sem extrapolação. Conferir integração Electron: foco/retorno, consulta por mouse/teclado, dica fora do card, resize, seleção múltipla/filtros e invariância de fatos/layout durante consulta, em perfis temporários.

## Resultado e limites

Gráfico implementado em componente próprio, usando o histórico já consultado e somente a próxima data/quantia cadastradas. A linha liga apenas observações registradas em datas únicas; múltiplos registros no mesmo dia continuam disponíveis individualmente, sem linha que imponha ordem nessa data. Marcador previsto permanece separado, sem alterar somas. Todos os valores por serviço usam a moeda original como referência; conversão indisponível ou precisão inválida não publica gráfico parcial. Diferença convertida uma vez e percentual original com arredondamento explícito a uma casa.

Dica em popover manual nativo, acima do ponto, limitada pela janela. Home/End e setas consultam todos os pontos. Escape fecha primeiro a dica e depois a expansão; saída, rolagem e resize dispensam a dica e listeners são removidos ao destruir. Dimensões derivadas da largura útil e janela, evitando realimentar o mínimo do card com o próprio crescimento. Sem rolagem interna, nova dependência, schema ou IPC. Verificações efetivas e aprovação em PROJECT_STATUS.
