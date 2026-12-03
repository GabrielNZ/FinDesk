# F10h — Pausa e retomada de recorrência

## Levantamento em 02/12/2026

Gabriel autorizou continuidade após F10g aprovada/enviada (`f04b901`, encerramento documental `330773d`). Árvore limpa antes do levantamento. Respostas registradas antes do código: “Retomar sem acumular meses” e “Data e confirmação no painel”. D199–D200; D198 permanece aplicável.

## Pesquisa técnica local

- FIN-034 e seção 10 da especificação exigem pausar sem apagar compromissos anteriores; não há intervalo de pausa no modelo F10g.
- Agenda deriva da regra por período e usa identidade série/data. Registros materializados validam contra a regra original ou sua vigência, independentemente de novo corte de previsão. A pausa deve agir somente na projeção, mantendo esse caminho de validação/pagamento/correção.
- Próximo vencimento hoje procura no máximo 13 meses por ser suficiente para mensal/anual sem pausa. Uma pausa longa exige saltar diretamente para sua retomada, sem limitar a agenda a um ano nem percorrer todos os meses intermediários.
- Contrato do agregado 6 é estrito; novo campo exige versão compatível preservando formatos antigos. Os recibos transacionais de gestão podem atender os novos comandos sem novo esquema SQL ou tabela.
- Tokens incluem série/eventos e ciclo de pagamentos: pausa/retomada deve invalidar formulários anteriores e pedidos repetidos devem retornar o estado atual, sem recriar pausa ou desfazer retomada.

## Decisões e critérios confirmados

- Apenas séries manuais com agenda explícita. Pausa com início inclusivo >= referência; retomada >= referência e >= início (igual cancela a pausa agendada). A retomada permite previsão nesse dia, sempre pela âncora original e vigência aplicável. Nenhum acúmulo/compensação dos vencimentos omitidos.
- Registrar intervalo aberto até haver retomada explícita, que pode ser futura. Manter histórico de pausas, sem sobreposição; uma nova pausa começa após a retomada anterior. Não modificar períodos antigos ao criar outro intervalo.
- Preservar corte original/encerramento; não oferecer retomada de série encerrada. Encerrar uma série pausada continua possível, sem remover sua história. Conta/moeda/frequência/dia original e vigências preservados.
- Previsão dentro da pausa não é materializada por pagamento novo; compromisso já registrado continua visível e pode pagar/corrigir pelo valor original. Remover vínculo conserva registro e despesa conforme D198. Consulta/cancelamento não grava.
- Ações no painel atual com data, explicação/confirmar e próximo vencimento após retomada. Cards/detalhe identificam pausa vigente/programada e datas; foco/Escape, campos em erro, altura natural, arraste/resize e expansão mantidos.
- Validação renderer/main/worker/store, gravação atômica/idempotente e conflitos; formatos antigos preservados ao abrir e preferências/layout mantidos na restauração demo. Testes somente em perfis temporários.

## Fora desta entrega

Compensação/adiamento de meses, término automático da pausa sem registro de retomada, reabertura de encerrada, mudança de conta/frequência/dia original, valor variável, Energia histórica, cancelamento em fornecedor ou ação bancária. Sem novas perguntas pendentes.

## Resultado para revisão em 02/12/2026

- Intervalos de pausa com início inclusivo e retomada exclusiva da supressão de previsões. Retomada mantém dia e valor vigentes e não compensa meses omitidos. Pausa de duração longa salta diretamente para a retomada na busca do próximo vencimento; sem limitar a agenda a 12 meses ou gerar milhares de meses intermediários.
- Painel atual oferece Pausar/Retomar, data, confirmação e prévia; Cancelar/Escape/foco e campos em erro preservados. Catálogo/detalhe mostram datas e histórico, inclusive pausa futura desfeita pela retomada na mesma data. Sem retorno registrado, pausa permanece aberta. Registrar retomada futura torna essa data explícita na agenda.
- Previsões dentro do intervalo não são materializadas por pagamento novo; registro já materializado mantém valor/regra e acesso a pagamento/correção. Remover vínculo conserva compromisso e despesa, mesmo durante pausa/encerramento. Pendências anteriores não desaparecem e meses pausados não se tornam débitos acumulados.
- Agregado **7/seed 6** acrescenta intervalos opcionais (`id`, `from`, `until`) à gestão. Originais e regras por vigência permanecem intactos; formatos 1–6 continuam estritos, sem regravar ao abrir. Schemas SQL **11/3** mantidos; novos modos de comando têm validação fechada e reutilizam token/recibo transacional de gestão. Repetir pedido antigo retorna estado atual sem desfazer retomada. Restaurar demo limpa pausas junto dos fatos/recibos e mantém preferências/layout.
- `npm run check` passou com **297 Node**, dez novos, além de tipos/templates/lint/formatação. Builds e **16 fluxos Electron** de Compromissos/armazenamento passaram. Capturas ampla/estreita e catálogo inspecionadas. Testes/falhas somente em perfis temporários.

F10h aguarda aprovação; sem commit/push. Próxima proposta: **F11a — Estrutura de Assinaturas**, ainda sem composição/metodologia novas confirmadas ou implementação iniciada.
