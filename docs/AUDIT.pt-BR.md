# Auditoria técnica — YODA COMMS

Data: 28/12/2026. Base examinada no início: `be44234` (`perf: prioritize low latency voice playback`). O commit `00954ff`, criado externamente durante o trabalho, incorporou parte das mudanças intermediárias. Esta auditoria não criou commits, não fez push, não publicou deploy e não executou migrações no banco de produção.

## 1. Diagnóstico inicial

O projeto já implementava comunicação funcional, regras de sala separadas da camada HTTP, SQL parametrizado, bloqueios por sala, migrações com checksum e testes de áudio/negociação/regras de negócio. A malha WebRTC, o processamento local e o mixer demonstravam uso relevante da stack.

As maiores lacunas eram acesso público à emissão de credenciais TURN, ausência de limites de requisições, dependências com alertas publicados, validação muito permissiva da sinalização e gerenciamento incompleto de ciclo de vida. A página concentrava orquestração e JSX muito comprimido, com `any` em conexões, mensagens e respostas HTTP. Faltavam lint e CI. A documentação apenas em português apresentava afirmações mais amplas que a evidência, como descarte imediato de histórico e fundo sólido disponível na interface.

Não foram identificadas consultas que interpolassem entradas de usuários diretamente no SQL nem renderização de mensagens via HTML bruto. Isso não equivale a uma certificação de segurança.

## 2. Achados por severidade

| Severidade | Evidência e consequência | Tratamento |
| --- | --- | --- |
| Crítica — dependência | `npm audit` inicial: sete pacotes afetados, dois classificados como críticos, quatro altos e um moderado. Next.js 16.3.4 e dependências transitivas tinham advisories publicados. Não foi demonstrada exploração da aplicação. | Next.js 16.5.3, `@vercel/functions` 3.13.0 e resoluções transitivas corrigidas no lockfile. |
| Alta | `GET /api/ice` emitia credenciais de relay sem participante autenticado, permitindo consumo indevido da infraestrutura configurada. | Endpoint convertido para POST com validação de sala, membro, token e lease; testes de autorização. |
| Alta | APIs sem rate limiting e leitura integral do corpo antes de medir seu tamanho. | Leitura incremental limitada por bytes, rate limiting atômico no PostgreSQL e timeout SQL por transação. |
| Alta | Qualquer objeto JSON era aceito como estado/sinal. Eventos de membros ausentes podiam recriar peers no cliente. | Validação estrutural, isolamento de destinatários, rejeição de sinal para si próprio, filtragem de remetentes ausentes no servidor e cliente. |
| Média | Saída aguardava rede antes de interromper captura; faltava descarte completo no unmount/pagehide e invalidação de entrada pendente. | Encerramento local imediato; remoção de listeners, conexões e tracks; tratamento de operações que terminam após desmontagem. |
| Média | Pedidos concorrentes de tela, renovação ausente de TURN e mudanças de webcam com identificador de stream antigo. | Bloqueio de captura concorrente, credenciais renovadas a cada 45 minutos, atualização de streams dos senders e rollback. |
| Média | Uma desconexão persistente não solicitava restart até chegar a `failed`. | Reinício ICE após cinco segundos em `disconnected`, com cancelamento do timer ao recuperar/encerrar. |
| Média | Atualizações de mídia recriavam streams inalterados e religavam grafos de áudio; estado de participantes ausentes acumulava. | Identidade preservada quando as tracks não mudam; descarte dos estados/volumes associados a saídas. |
| Média | Chat crescia sem limite na memória da aba; sinalização antiga permanecia no banco durante toda a sala. | Exibição limitada às últimas 500 mensagens; limpeza de sinalização/estado com mais de um minuto durante polling e índice parcial. Chat completo continua no banco até encerrar a sala. |
| Média | Modais de entrada/volume não continham foco; títulos e landmarks apresentaram problemas no axe. | Uso de `dialog`, restauração de foco, Escape, título principal da sala e região nomeada de chat; correção da hierarquia na landing. |
| Média | Origem e direitos das imagens dos mapas e favicon não estavam registrados. | Inventário explícito; direitos permanecem não confirmados. Nenhuma atribuição ou licença foi inventada. |
| Baixa | Falta de lint/CI, uso de `any`, armazenamento local sem proteção em alguns acessos e mensagens de erro usadas como protocolo. | Tipos de sessão, peer, eventos e sinalização; código de erro estruturado; acesso defensivo ao storage; ESLint e GitHub Actions. |

## 3. Alterações realizadas

- Separação dos contratos HTTP em `lib/protocol.ts`, validação de corpo em `request-guards.ts`, limitação em `rate-limit.ts` e autorização/emissão ICE em `ice-service.ts`.
- Migração aditiva `002_rate_limits.sql`: buckets persistentes e índice parcial para limpeza de sinalização. A migração 001 foi preservada.
- Tipagem estrita mantida; `any` explícito removido dos fluxos da aplicação. Código da página, componentes alterados e novos módulos formatados para leitura e revisão.
- Preservação da malha, polling de 1,5 segundo, limite de oito participantes, mixer e identidade visual. A troca para `next/image` cobre miniaturas; fundos CSS existentes foram preservados.
- Cabeçalhos `nosniff`, `DENY`, `no-referrer` e política de permissões de câmera/microfone/tela para a própria origem.
- Modal reutilizável pequeno, feedback de controles ocupados e ajuste para telas muito estreitas. Nenhum redesenho foi realizado.
- Testes de regressão para sinalização, autorização TURN, tamanho de corpo e rate limiting; teste de navegador com Playwright e axe, reproduzível por `npm run test:browser`.
- README em inglês e português, link de produção obtido do cadastro público do próprio repositório, inventário de assets, roteiro manual e este relatório.

## 4. Arquivos alterados ou adicionados no escopo completo

| Grupo | Arquivos |
| --- | --- |
| Interface | `app/page.tsx`, `app/globals.css`, `app/controls.css`, `components/device-select.tsx`, `components/media-settings.tsx`, `components/modal.tsx` |
| APIs e regras | `app/api/room/route.ts`, `app/api/ice/route.ts`, `lib/room-service.ts`, `lib/protocol.ts`, `lib/request-guards.ts`, `lib/rate-limit.ts`, `lib/ice-service.ts` |
| Mídia | `lib/audio-mixer.ts`, `lib/media-routing.ts` |
| Configuração e banco | `next.config.ts`, `tsconfig.json`, `package.json`, `package-lock.json`, `eslint.config.mjs`, `.github/workflows/validate.yml`, `db/migrations/002_rate_limits.sql` |
| Testes | `tests/audio-mixer.test.mjs`, `tests/room-service.test.mjs`, `tests/ice-service.test.mjs`, `tests/rate-limit.test.mjs`, `tests/request-guards.test.mjs`, `tests/browser-smoke.mjs` |
| Documentação e evidência | `README.md`, `README.pt-BR.md`, `docs/ASSETS.md`, `docs/MANUAL-TESTS.md`, `docs/AUDIT.pt-BR.md`, `docs/browser-validation.json`, `docs/screenshots/room.png`, `docs/screenshots/landing-mobile.png` |

## 5. Decisões e compromissos

A arquitetura foi mantida porque não houve evidência que justificasse SFU, WebSocket, Redis ou serviço pago obrigatório. Os limites compartilhados usam o PostgreSQL já existente, evitando um contador por instância serverless. Eles acrescentam uma escrita por requisição e podem criar contenção para clientes atrás do mesmo NAT. Fora da Vercel, o fallback é um bucket do deploy inteiro; produção com outro proxy precisa de configuração de ingresso apropriada.

O limite de oito usuários não comprova capacidade: são 28 pares e até sete cópias de cada fonte enviada. Polling gera cerca de 40 pedidos/minuto por cliente e 320 para oito clientes, por cálculo do intervalo. Nenhuma métrica de carga, latência, cobertura ou escalabilidade foi fabricada.

Há uma exceção pontual de lint documentada na restauração inicial do convite/nickname: os valores de URL/localStorage são sincronizados após hidratação para preservar HTML inicial idêntico. Regras de hooks e TypeScript permanecem ativas. ESLint 9.39.5 foi mantido por compatibilidade com os peer ranges dos plugins do Next.js 16.5.3; o npm informa que a linha 9 está fora de suporte. A tentativa com ESLint 10 produziu árvore inválida de peers e foi revertida. Essa dívida de ferramentas permanece registrada, sem `--force` ou `--legacy-peer-deps` como solução.

Referências verificadas: [configuração ESLint do Next.js](https://nextjs.org/docs/app/api-reference/config/eslint), [cabeçalhos de origem da Vercel](https://vercel.com/docs/headers/request-headers) e [um dos advisories que motivaram a atualização do Next.js](https://github.com/advisories/GHSA-2464-fhr4-w9xw). A URL de produção foi obtida do campo `homepage` nos [metadados do repositório](https://api.github.com/repos/VinihAugs/MyDiscord). Uma consulta GET a `https://mymy-ruddy.vercel.app` retornou HTTP 200 e o título da aplicação. Nenhuma sala foi criada em produção; essa consulta não valida chamadas nem representa publicação das alterações locais.

## 6. Validação e limites da evidência

Ambiente: Windows, Node.js 22.24.0 portátil e npm 10.9.9. O runtime original não estava no PATH; foi utilizado um runtime separado fora do repositório. Não foram disponibilizadas credenciais PostgreSQL/TURN para testes remotos. A instalação foi refeita a partir do lockfile final para verificar consistência.

Os testes unitários usam doubles de Web Audio/WebRTC e PGlite. O teste de navegador usa dois clientes reais Chromium, dispositivos sintéticos, HTTP de sala interceptado para chamar `handleRoom` em PGlite e ICE sem STUN/TURN externo. Portanto, valida integração da interface e negociação local, mas não valida NAT, relay, qualidade de áudio física ou contenção de múltiplas conexões PostgreSQL.

Na primeira execução de navegador, chat e peers conectaram, mas a espera por vídeo remoto expirou. Os controles de mídia agora ficam desabilitados enquanto outra operação de configuração está em curso; a execução seguinte confirmou webcam. O axe inicial identificou hierarquia de títulos e região de chat, corrigidas em seguida. Os resultados finais constam no bloco de validação ao final e em `browser-validation.json`.

## 7. Pendências conhecidas

- Confirmar licenciamento/proveniência dos mapas e favicon; o código próprio também não possui licença escolhida.
- Validar PostgreSQL real, TURN, chamadas longas, Safari/Firefox, dispositivos móveis e redes restritivas.
- Há convites anônimos sem aprovação, moderação ou revogação individual. Rate limiting não impede abuso distribuído nem substitui quotas de relay e defesa no ingresso.
- Tokens de participante são armazenados no banco como capacidades; comprometimento do banco pode expor sessões ativas. Credenciais TURN já emitidas valem até expirar.
- Limpeza de salas abandonadas é oportunista. Banco ocioso pode reter registros expirados; backups/logs têm retenção própria. Chat de sala permanentemente ativa pode crescer.
- A página continua concentrando orquestração de sessão; a formatação e tipagem melhoraram a revisão, mas não eliminam a necessidade de extração gradual com testes.
- ESLint 9 possui aviso de fim de suporte; atualizar quando a composição de plugins suportar a próxima versão sem peers inválidos.
- Pipeline foi criada e seus comandos executados localmente; execução hospedada e proteção de branch/deploy não foram configuradas nem comprovadas.

## 8. Testes manuais necessários

O [roteiro detalhado](MANUAL-TESTS.md) inclui concorrência PostgreSQL, migrações, isolamento, rate limiting, microfones/fones físicos, tela com áudio, webcam e efeitos simultâneos, privacidade durante falha de efeitos, TURN UDP/TCP/TLS, renovação após uma hora, perda de rede, BFCache, permissões, leitores de tela, zoom e testes de carga com 2/4/8 participantes. Todos os cenários não explicitamente registrados como executados permanecem não validados.

## 9. Melhorias futuras priorizadas

1. Executar a matriz de dispositivos/redes e concorrência em staging; guardar evidência sem tokens, SDP ou dados pessoais.
2. Definir política de retenção e limpeza agendada, monitorar tempos de consulta e falhas ICE sem registrar conteúdo de conversas.
3. Medir carga real antes de mudar polling, tamanho de pool ou topologia. Considerar sinalização persistente/SFU somente diante de limite comprovado.
4. Extrair gradualmente a sessão da página, automatizar testes de transições de dispositivos/efeitos e integrar o smoke test ao CI quando os custos forem conhecidos.
5. Regularizar assets e adicionar localização real para inglês/japonês. READMEs bilíngues não significam que a interface já foi traduzida.

## 10. Avaliação técnica antes/depois

Notas subjetivas de engenharia, baseadas no código e na evidência disponível; não são benchmarks, avaliação de contratação ou promessa de resultado comercial. O teto é limitado pelos testes remotos e de dispositivos ainda ausentes.

| Critério | Antes | Depois | Justificativa |
| --- | ---: | ---: | --- |
| Qualidade de código | 5,5 | 7,5 | Contratos explícitos, remoção de `any`, lint e legibilidade; página ainda extensa. |
| Arquitetura | 6,5 | 7,5 | Transações e módulos de mídia já eram adequados; novas fronteiras HTTP/ICE e descarte mais consistente, sem infraestrutura supérflua. |
| Domínio técnico da stack | 7,0 | 8,0 | Negociação, Web Audio e efeitos já demonstravam capacidade; correções de ciclo de vida e teste com browser fortalecem a evidência. |
| Segurança | 4,0 | 7,0 | Emissão TURN, validação, limites e dependências corrigidos; permanecem capacidades anônimas, abuso distribuído e validação operacional pendente. |
| Performance | 5,5 | 6,5 | Menos recriação de streams, descarte de estado e limites de memória/sinalização; sem medições de carga e com custo adicional dos contadores SQL. |
| Testes | 5,5 | 7,5 | Boa base inicial de helpers/salas, ampliada com casos de autorização/HTTP e smoke de browser; faltam múltiplos navegadores e PostgreSQL real. |
| Acessibilidade | 5,5 | 7,0 | Diálogos, foco, Escape, títulos e landmarks melhorados; automação não substitui leitor de tela e testes manuais. |
| Documentação | 5,5 | 8,5 | Dois idiomas, arquitetura, configuração, limitações e evidências explícitas; direitos dos assets seguem pendentes. |
| Diferencial competitivo | 6,5 | 7,0 | Combinação de mídia simultânea, mixer e efeitos é relevante; produto permanece próximo a soluções existentes e sem métricas de uso. |
| Valor como portfólio | 6,0 | 8,0 | Mudanças revisáveis, testes, CI e explicação de decisões tornam o case mais defensável; validação operacional e assets são os próximos passos. |

### Evidências finais de validação

| Validação executada | Resultado |
| --- | --- |
| `npm ci` | Aprovado a partir do lockfile final; 399 pacotes instalados e 400 auditados. |
| `npm run typecheck` | Aprovado, sem erros. |
| `npm run lint` | Aprovado com `--max-warnings=0`. |
| `npm test` | 35 testes aprovados, nenhuma falha. |
| `npm run build` | Aprovado com Next.js 16.5.3; páginas e rotas API geradas. Reexecutado após o último ajuste de títulos. |
| Auditoria de dependências | Zero vulnerabilidades reportadas na instalação final e em `npm audit --omit=dev`; resultado limitado à base de advisories consultada. |
| `npm run test:browser` | Aprovado em Chrome 159.0.8154.113 com dois clientes e dispositivos sintéticos: chat, negociação, recepção de áudio RTP, vídeo remoto, Escape, encerramento dos peers, tracks e AudioContexts. |
| axe e responsividade | Nenhuma violação retornada nas telas de configurações, sala e landing testadas; sem overflow horizontal na landing móvel. Sem erros de página capturados. |
| Inspeção visual | Screenshots reais da sala e da landing móvel conferidos. |
| `git diff --check` | Aprovado; apenas avisos de conversão LF/CRLF do ambiente. |

Os resultados estruturados estão em [browser-validation.json](browser-validation.json). O teste utiliza PGlite e interceptação das chamadas de sala; as verificações HTTP de tamanho, origem, JSON inválido, sessão inválida e método da rota ICE atingem o servidor Next.js local. A hierarquia de títulos do chat foi corrigida antes da execução final.

Avisos não bloqueantes: ESLint 9 fora de suporte, conforme decisão acima; Next.js detecta um lockfile externo em `C:\Users\vini1\package-lock.json`; `npm ls` retorna código zero, mas apresenta três dependências opcionais do Sharp/WASM como extraneous mesmo após instalação limpa, todas presentes como opcionais no lockfile. Não foi alterado conteúdo externo ao projeto para silenciar esses avisos.

Antes de publicar esta versão, aplicar a migração aditiva `002_rate_limits.sql` pelo fluxo documentado (`npm run db:migrate`) no banco de destino. O deploy automático da Vercel não comprova a execução dessa migração. A migração foi exercitada em PGlite; não foi executada em produção. A validação operacional restante está no [roteiro manual](MANUAL-TESTS.md).
