# YODA COMMS

[English](README.md) · [Aplicação em produção](https://mymy-ruddy.vercel.app)

Salas temporárias por convite para chat, voz, webcam e compartilhamento de tela, com a identidade visual original [Midnight Violet](docs/redesign/README.md). Cada participante escolhe um nickname; não existem contas de usuário.

![Interface da sala capturada na aplicação local](docs/screenshots/room.png)

Captura real da interface local, com participantes fictícios e banco isolado de teste. [Landing em tela móvel](docs/screenshots/landing-mobile.png).

## Funcionalidades implementadas

- Até oito participantes por sala, com presença que expira após 45 segundos sem atividade.
- Chat, microfone, webcam e tela simultâneos. O áudio da tela depende do navegador e da fonte compartilhada.
- Volume individual de voz e transmissão, volume geral do fone, ganho do microfone e silenciamento local.
- Troca de microfone durante a chamada; seleção de saída e redução de ruído quando o navegador oferece suporte.
- Indicadores de fala, vídeo em tela cheia e fundo da webcam original, desfocado, com mapa ou imagem enviada pelo usuário.
- Processamento de webcam local com MediaPipe; runtime e modelos servidos pela própria aplicação.

## Arquitetura e decisões

```mermaid
flowchart LR
    A[Navegador A] -->|HTTPS: sala, chat, SDP e ICE| API[Route Handlers Next.js]
    B[Navegador B] -->|Polling HTTPS a cada 1,5 segundo| API
    API -->|Transações e bloqueio da sala| DB[(PostgreSQL)]
    A <-->|Áudio e vídeo WebRTC| B
    A <-.->|Relay opcional| TURN[Servidor TURN]
    TURN <-.-> B
    A -->|Configuração ICE autenticada| ICE[POST /api/ice]
```

O App Router hospeda a interface e as APIs. O PostgreSQL armazena salas, participantes, mensagens e sinalização. As operações de sala usam transações e bloqueio da linha da sala, mantendo a verificação de capacidade consistente com entradas e saídas. Os valores SQL são parametrizados. O executor de migrações usa advisory lock e checksum; migrações aplicadas não devem ser editadas.

O WebRTC opera em malha, conectando cada participante aos demais. A negociação trata ofertas simultâneas, guarda candidatos ICE enquanto necessário e solicita ICE restart após falha ou desconexão persistente. Identificadores de streams distinguem webcam, voz e tela. Grafos Web Audio controlam ganho do microfone e reprodução individual. A saída da sala libera tracks, conexões e listeners.

O polling foi preservado para manter o deploy serverless existente sem um serviço permanente de sinalização. Um cliente saudável faz aproximadamente 40 polls por minuto; oito clientes fazem aproximadamente 320, sem contar envios. São cálculos do intervalo configurado, não resultados de testes de carga. Polls não se sobrepõem. O cliente mostra as últimas 500 mensagens; o histórico completo da sala permanece no banco até a exclusão da sala.

## Stack e estrutura

Node.js 22, Next.js 16, React 19, TypeScript estrito, PostgreSQL com `pg`, WebRTC, Web Audio, MediaPipe Selfie Segmentation e Lucide. O `package-lock.json` fixa as versões resolvidas.

```text
app/                 página, estilos, layout e endpoints HTTP
components/          controles de mídia e modal acessível
lib/                 regras de sala, protocolo, validação HTTP e mídia
db/migrations/       migrações PostgreSQL aditivas
scripts/             migrações e cópia local dos assets MediaPipe
tests/               Node Test Runner, doubles de mídia e integração PGlite
.github/workflows/   instalação, tipagem, lint, testes e build
docs/                auditoria, assets e validação manual
public/maps/         artes existentes; direitos a confirmar
```

## Execução local

Use Node.js 22.18 ou superior na linha 22.x, pois os testes importam TypeScript com tipos removíveis, e um PostgreSQL separado para desenvolvimento.

```bash
git clone https://github.com/VinihAugs/MyDiscord.git
cd MyDiscord
npm ci
```

Copie `.env.example` para `.env.local`: `Copy-Item .env.example .env.local` no PowerShell, ou `cp .env.example .env.local` em shell POSIX. Configure o banco e execute:

```bash
npm run db:migrate
npm run dev
```

Abra `http://localhost:3000`. Câmera, microfone e captura de tela exigem contexto seguro: HTTPS no deploy ou localhost em desenvolvimento. Os scripts de desenvolvimento e build copiam os assets MediaPipe para `public/segmentation/`, ignorado pelo Git.

| Variável | Finalidade |
| --- | --- |
| `DATABASE_URL` | Conexão PostgreSQL obrigatória; `POSTGRES_URL` é alternativa. Preserve os parâmetros TLS do provedor. |
| `DATABASE_URL_UNPOOLED` | Conexão direta opcional para migrações; na ausência, usa a conexão de runtime. |
| `TURN_URL` | URLs `turn:` / `turns:` opcionais, separadas por vírgula. |
| `TURN_SECRET` | Segredo compartilhado compatível com coturn, exclusivo do servidor. Configure junto com `TURN_URL`. |

Não use `NEXT_PUBLIC_` nessas variáveis nem versione arquivos locais de ambiente. Nenhum serviço pago obrigatório foi adicionado; banco e relay ainda exigem infraestrutura provisionada.

## Validação

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm audit
```

Os testes cobrem isolamento de salas, tokens, expiração, capacidade, saída, payloads inválidos, destinatários da sinalização, limites de corpo HTTP, rate limiting SQL, roteamento de áudio, ganho, rollback de troca de dispositivo e negociação. Os testes unitários de mídia usam doubles. PGlite não comprova bloqueios com múltiplas conexões PostgreSQL. Consulte o [roteiro manual](docs/MANUAL-TESTS.md) e o [relatório de auditoria](docs/AUDIT.pt-BR.md) para resultados reais e limites.

Para o smoke test opcional de navegador, instale `npx playwright install chromium`, inicie o build de produção com `npm start` em outro terminal e execute `npm run test:browser`. `TEST_BASE_URL` altera o endereço local e `BROWSER_CHANNEL=chrome` seleciona um Chrome instalado. O teste verifica proteções HTTP, chat/mídia entre dois clientes, encerramento e axe; as requisições de sala são interceptadas para PGlite e os dispositivos são sintéticos. Ele grava screenshots e `docs/browser-validation.json`. Não usa banco de produção nem TURN externo.

O ESLint 9 está fixado para respeitar os peer ranges dos plugins atuais do Next.js. O npm informa fim de suporte dessa linha; atualizar a composição de lint sem peers incompatíveis permanece como dívida de ferramentas documentada.

## Deploy

O deploy de produção já é automático pela integração existente com a Vercel. O `vercel.json` usa `npm ci` e `npm run build`; configure Node.js 22 e as variáveis de servidor na Vercel. O GitHub Actions valida pushes e pull requests de forma independente; ele não faz deploy nem configura bloqueio de deploy na Vercel.

Antes de publicar estas mudanças, aplique as migrações no banco correto com `npm run db:migrate`, incluindo `002_rate_limits.sql`. Valide primeiro em staging e mantenha backup conforme seu procedimento operacional. O build não executa migrações. Esta auditoria não executou migração em produção nem fez push.

Em hospedagem Node convencional, use `npm run build` e `npm start`, com HTTPS e acesso ao PostgreSQL. TURN atende clientes sem conectividade direta; configure portas de relay, quotas de alocação e monitoramento no servidor TURN.

## Segurança, privacidade e retenção

- O link funciona como convite: qualquer pessoa que o possua pode entrar enquanto houver vaga. Não há moderação, verificação de identidade nem interface de revogação.
- Tokens individuais autorizam leitura, envio e saída; ficam na memória da aba. A lista de participantes não expõe tokens. Nickname e preferências de dispositivos ficam no armazenamento local.
- `POST /api/ice` exige participante ativo. Credenciais TURN duram uma hora e são renovadas a cada 45 minutos; o segredo não é enviado ao navegador. Credenciais já emitidas continuam válidas até expirar, mesmo após a saída.
- A leitura de JSON limita o corpo a 70 KB na API de sala e 1 KB em ICE. A API valida estrutura de sinalização/estado e destinatário na mesma sala. O React renderiza mensagens como texto.
- Limites compartilhados no banco: 30 entradas/criações, 1.200 outras operações de sala e 60 pedidos ICE por minuto por origem. Na Vercel, a origem usa o cabeçalho de IP controlado pela plataforma; fora dela, o bucket é compartilhado pelo deploy. Para uso mais amplo fora da Vercel, configure limitação no ingresso. Isso não constitui proteção contra DDoS ou criação anônima distribuída de salas.
- A aplicação não grava áudio/vídeo. Participantes e operadores de relay podem conhecer metadados de rede; participantes podem gravar a mídia recebida por outros meios.
- Chat e SDP/ICE passam pelo servidor e são armazenados. Eventos sem chat com mais de um minuto são removidos no polling. A saída explícita do último participante exclui a sala. Salas abandonadas são fisicamente limpas em criação ou acesso posterior: expiração não garante exclusão física imediata enquanto o sistema estiver ocioso. Backups/logs seguem a retenção do provedor.

## Limitações e evolução

Uma malha com oito pessoas tem 28 pares e até sete cópias enviadas de cada fonte local. O limite é uma decisão de produto, não garantia de desempenho validada. CPU, banda, processamento de efeitos e aquecimento em dispositivos móveis precisam de medição. Abas em segundo plano podem perder a sessão. Permissões, troca de saída e áudio de tela variam entre navegadores. O chat de uma sala de longa duração pode crescer no banco.

Prioridades: concorrência com PostgreSQL real, automação de chamadas entre navegadores, testes móveis e de rede, limpeza agendada, telemetria sem tokens/mensagens e melhorias de polling orientadas por medição. Sinalização persistente e SFU devem depender de uso observado e custo operacional. A página ainda concentra parte importante da orquestração; extrações graduais precisam de testes de ciclo de vida.

A interface inicia em português brasileiro e oferece inglês pelo seletor de idioma. Artes de mapas e o favicon antigo não têm origem/licença comprovada no repositório: veja o [inventário de assets](docs/ASSETS.md). Nenhuma licença para o código próprio foi escolhida nesta auditoria.
