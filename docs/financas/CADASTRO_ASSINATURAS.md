# F11c — Cadastro de assinatura manual

## Levantamento em 04/12/2026

**Respostas confirmadas — D209/D210:** painel com prévia; cadastro sem vincular cobranças; imagem do computador. Rodada seguinte confirmou PNG/JPG até 5 MB, encaixe inteiro em PNG quadrado até 512×512, sem corte, original preservado e cópia local apenas ao salvar. Troca/remoção antes de salvar; fallback com iniciais. Cancelar não persiste imagem; restauração demo remove cadastro/imagem manuais e preserva preferências/layout. Nada enviado à internet. As alternativas abaixo são histórico do levantamento, não pendências atuais.

Continuidade autorizada por Gabriel após F11b aprovada e enviada em `5501d0a`, com registro de envio em `69ff5d0`. As propostas abaixo aguardam respostas nas caixinhas; não constituem decisões confirmadas.

1. **Composição proposta:** Adicionar assinatura junto dos filtros; painel direito mantendo os cards à esquerda, com prévia compacta. Nome, Mensal/Anual, valor positivo, próxima data na referência da demo ou depois, conta e pagamento por conta/cartão compatíveis. Cancelar/Escape sem salvar; salvar preserva organização, filtros e seleção múltipla; Ver assinatura quando oculta. Alternativa: sem prévia.
2. **Alcance proposto:** criar somente acompanhamento ativo e próxima data/valor, sem gerar cobrança, agenda ou compromisso. Mensal R$ 29,90 levaria equivalente geral a R$ 139,69, mantendo R$ 369,60 em cobranças identificadas. Histórico começa vazio, gráfico apenas com previsão cadastrada. Alternativa: incluir vínculo explícito de cobrança existente nesta entrega, com regras adicionais de correção.
3. **Identidade proposta:** iniciais e cor locais, bloco quadrado à esquerda; preservar logos existentes. Alternativa: imagem escolhida do computador, exigindo fechar formatos/armazenamento/substituição antes do código dependente. Não inferir marca pelo nome.

## Pesquisa local

`SubscriptionFact` já contém periodicidade, valor e próxima data. `SubscriptionProfile` contém nome, estado, conta/cartão e origem; catálogo v1 persistido separadamente no SQL demo 12. Consulta já calcula equivalentes e permite histórico vazio. A escrita deve salvar fato/catálogo atomicamente, com validação privilegiada e repetição idempotente, usando o padrão existente de cadastros. Não é necessária nova biblioteca ou serviço remoto. Mecanismo de layout reconcilia novos IDs em memória e deve preservar dimensões/posições dos serviços existentes.

As respostas e a implementação posterior estão registradas em PROJECT_STATUS/DECISIONS.

## Preparação técnica independente das respostas

- Reutilizar validação de valor em centavos e data civil; validar novamente na fronteira privilegiada. Conta/moeda e eventual cartão devem existir e ser compatíveis.
- Pedido com identidade estável para repetição: mesma identidade/conteúdo devolve a mesma assinatura; identidade repetida com conteúdo diferente é recusada. Fato e metadados/recibo devem reverter juntos em falha.
- A estrutura atual de `SubscriptionFact` comporta um cadastro sem mudar o formato do agregado; identidade visual depende da resposta pendente. Nenhuma gravação de layout ao apenas incorporar o ID recém-criado.
- Verificar criação, rejeições, repetição, falha transacional, reabertura/restauração e preservação dos valores anteriores em perfis temporários. Formulário deve manter dados após erro e impedir duplicação durante envio; consulta/filtros/layout atuais permanecem verificáveis.

## Resultado e limites

**Orientação final dos filtros esclarecida em 04/12/2026:** botão de filtro abre lista vertical como select, com os seis itens um abaixo do outro e divisórias entre Situação, Periodicidade e Pagamento; apenas ✓ nos selecionados, sem quadrado visível, cabeçalho ou opção Todas. Um grupo livre exibe ambas as opções marcadas; desmarcar a última opção devolve o grupo às duas, sem deixar todos implícitos como marcas vazias. Opções do mesmo grupo se somam e grupos se intersectam, com atualização imediata sem fechar a cada escolha. Contador só indica grupos com uma opção marcada. Padrão Ativas / Mensais e Anuais / Conta e Cartão. Escape/clique fora fecham, teclado e foco preservados; Restaurar filtros segue ao lado, voltando ao padrão e limpando a seleção dos serviços. Sem persistência, IPC ou mudança de fatos nesta revisão.

Painel com prévia, nome, valor/moeda, periodicidade, próxima data e pagamento por conta/cartão. Janela estreita coloca o formulário acima dos cards, com rolagem na página. Novos cards usam imagem local ou iniciais; logos existentes preservadas. Filtros/seleção são mantidos; Ver assinatura abre o recorte necessário com Voltar à consulta anterior, recuperando também conta, moeda, mês e modo do período anteriores. Novo ID é incorporado em memória sem gravar posição/tamanho nem reorganizar cards existentes.

SQL demo 13 acrescenta tabelas de recibos/imagens; catálogo v1 admite marcador opcional de imagem local, mantendo perfis legados. Agregado/seed e preferências SQL 3 preservados. Gravação transacional e idempotente com hash do pedido; falha reverte fato, metadados, PNG e recibo. Restauração remove cadastros/imagens manuais preservando preferências/layout.

Arquivo explicitamente escolhido é normalizado no renderer isolado; PNG limitado tem estrutura, CRC, dimensões e descompressão validados no worker, e decodificação conferida por nativeImage no main. Sem caminho original, recursos remotos ou ponte genérica de arquivos; nenhuma biblioteca adicionada. Pesquisa oficial: [nativeImage](https://www.electronjs.org/docs/latest/api/native-image) e [validação de remetente IPC](https://www.electronjs.org/docs/latest/tutorial/security#17-validate-the-sender-of-all-ipc-messages).

Somente acompanhamento e marcador da próxima data cadastrada: nenhum vínculo, despesa, compra, fatura, compromisso ou agenda futura gerados. Edição de cadastro/imagem e associação de cobranças seguem para entregas posteriores. Verificações efetivas e aprovação em PROJECT_STATUS.
