# MyDiscord · Servidor do Yoda

Chat, voz, webcam e compartilhamento de tela em salas temporárias. Preparado para **Next.js na Vercel + PostgreSQL**, sem dependência de Cloudflare Workers/D1.

## Funcionalidades preservadas

- Entrar pela home cria uma sala independente; abrir o convite entra na sala existente.
- Até 8 participantes. O último a sair encerra a sala e invalida o convite.
- Fechar a aba envia a saída; quedas abruptas expiram em 45 segundos sem heartbeat.
- Chat entre dispositivos, voz, webcam e tela via WebRTC; câmera e tela simultâneas.
- Volume local independente da voz de cada participante e de cada transmissão, de 0% a 200%.
- Silenciar todo áudio recebido preserva os volumes individuais. Não altera os outros ouvintes.
- Layout do Servidor do Yoda, chat responsivo, tela cheia e prévia de webcam espelhada.

A API usa consultas a cada 1,5 segundo para presença/chat/sinalização. A mídia trafega por WebRTC; não é gravada nem passa pelas funções da Vercel. Transações e bloqueio da sala no PostgreSQL impedem conflitos entre entradas e saídas simultâneas.

## Preparar a Vercel juntos

O repositório está pronto; **nenhuma conta, banco ou publicação Vercel foi criada automaticamente**.

1. Na Vercel, importe `VinihAugs/MyDiscord`. Framework: **Next.js**. Root Directory: raiz. Node: **22.x**.
2. Mantenha Install Command `npm ci` e Build Command `npm run build`. Não configure Output Directory manualmente.
3. Conecte um banco PostgreSQL pela aba Storage/Marketplace. **Neon** é a opção sugerida. Uma região próxima à aplicação reduz a latência do polling.
4. Configure `DATABASE_URL` com a URL de conexão (preferencialmente pooled). Se a integração fornecer apenas `POSTGRES_URL`, essa variável também é aceita. Preserve os parâmetros TLS da URL fornecida.
5. Configure as tabelas uma vez antes de usar as salas. Temos duas opções:
   - No SQL Editor do banco, execute o conteúdo de [`db/migrations/001_rooms.sql`](db/migrations/001_rooms.sql).
   - Localmente, copie `.env.example` para `.env.local`, preencha a conexão e rode `npm ci` e `npm run db:migrate`.
6. Faça deploy/redeploy depois de salvar as variáveis. O build não acessa o banco; se ele não estiver pronto, o site abre e a criação de salas mostra um aviso de configuração.
7. Para amigos acessarem, confira a proteção de acesso do projeto/deployment na Vercel. O convite da sala é uma camada separada; login/preview protection da hospedagem pode bloquear visitantes.
8. Teste com dois dispositivos: convite, chat, voz, câmera e tela; saia de ambos e confirme que o link antigo encerrou.

A versão já publicada em ChatGPT Sites continua independente e não foi alterada por esta adaptação.

## Variáveis

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` | Conexão PostgreSQL usada exclusivamente no servidor. Obrigatória (ou `POSTGRES_URL`). |
| `DATABASE_URL_UNPOOLED` | Opcional: conexão direta para migrações. |
| `TURN_URL` | Opcional: URLs TURN separadas por vírgula. |
| `TURN_SECRET` | Opcional: segredo HMAC do TURN, compatível com coturn `use-auth-secret`. |

Não use prefixo `NEXT_PUBLIC_` nessas variáveis. Não envie `.env.local` ao Git. Para preview e produção, bancos separados evitam misturar testes com uso real.

## Voz, webcam e transmissão

- STUN vem configurado. Redes restritivas podem exigir um serviço **TURN**. Não foi contratado/configurado um provedor TURN; ao escolhermos um, configuraremos `TURN_URL` e `TURN_SECRET` (modelo HMAC coturn). Serviços com outra forma de credenciais precisam de adaptação no endpoint ICE.
- Webcam e microfone exigem permissão do navegador; tela/áudio exigem suporte do navegador e seleção da fonte/áudio no seletor de compartilhamento.
- `0%` silencia, `100%` mantém o sinal e `200%` amplifica. Amplificação pode distorcer fontes que já chegam altas.
- WebRTC em malha: cada participante envia mídia aos outros. O limite de 8 evita crescer indefinidamente; uso com muitos streams pode consumir banda/CPU.
- Consultas ao banco e execução das funções contam para as cotas dos serviços, inclusive enquanto a sala permanece aberta. Não há pressuposto de uso ilimitado/gratuito.

## Desenvolvimento

Node.js 22.18 ou superior dentro da linha 22.x:

```sh
npm ci
cp .env.example .env.local
# Preencha DATABASE_URL em .env.local.
npm run db:migrate
npm run dev
```

O comando de migração usa transação, lock e checksums; migrações aplicadas são imutáveis. Ele não roda no build e não expõe um endpoint público para alterar o schema. `npm run db:migrate` pode ser repetido sem apagar salas.

```sh
npm run typecheck
npm test
npm run build
npm start
```

Os testes usam PostgreSQL embarcado via PGlite (sem conta externa). Cobrem salas independentes, convite, isolamento, chat/sinalização, autenticação por token, limite, heartbeat, encerramento, limpeza, separação de câmera/tela/voz e volumes locais. O teste do mixer usa nós simulados. Conectividade WebRTC e banco remoto precisam do teste final em dispositivos reais após a configuração.

## Armazenamento e encerramento

O banco armazena apenas salas, presença, mensagens e sinalização temporária; não armazena áudio/vídeo. A saída do último membro apaga sala, membros e eventos na mesma transação. Uma sala abandonada fica inacessível após a expiração; a limpeza física ocorre na próxima tentativa de acesso ao convite ou na criação de outra sala. Não há cron de limpeza configurado. Backups/logs do provedor têm política própria de retenção.

## Estrutura

- `app/`: interface e endpoints Next.js.
- `lib/room-service.ts`: regras transacionais das salas.
- `lib/database.ts`: pool PostgreSQL compatível com Vercel Functions.
- `lib/audio-mixer.ts` e `lib/media-routing.ts`: áudio e separação das mídias.
- `db/migrations/`: schema PostgreSQL versionado.
- `tests/`: testes de comportamento.

## Dispositivos, fundos e indicador de fala

Na sala, abra a **engrenagem** para selecionar microfone e fone/saída de áudio. A troca de microfone durante a chamada preserva o estado mudo; a troca de saída mantém os volumes individuais. A seleção de saída depende de `AudioContext.setSinkId`; quando o navegador não oferece essa API, o painel informa que a saída deve ser escolhida no sistema. A permissão de microfone pode ser necessária para revelar nomes e saídas. Há atualização da lista ao conectar/desconectar dispositivos e teste de saída com um tom curto.

A webcam oferece **Original, Desfocado, Cor lisa e Minha imagem** (PNG/JPEG/WebP até 8 MB). A segmentação usa MediaPipe localmente. Runtime WASM e modelos são copiados da dependência fixada para o próprio domínio durante `prebuild`/`predev`; não é necessária chave de IA ou um serviço remoto de imagens. O vídeo composto, e não apenas a prévia, é enviado para os participantes. Ao carregar o efeito, a saída original é pausada; uma falha não reativa silenciosamente o fundo real. Original mostra o ambiente real. Os efeitos exigem WebGL, canvas.captureStream e recursos do dispositivo; podem reduzir o FPS em aparelhos mais fracos.

Os IDs de dispositivos e o modo de fundo ficam no navegador. Imagens de fundo ficam apenas na memória da aba; após recarregar, um fundo personalizado é substituído por cor lisa até você escolher outra imagem. Nenhuma imagem personalizada ou amostra do microfone é enviada a um serviço de análise.

O indicador de fala usa a amplitude do áudio do microfone (local e recebido), com limiar, ataque e liberação para evitar piscar entre sílabas. Ele não mede o som da transmissão nem depende dos volumes ajustados para ouvir. Não é reconhecimento de voz: ruído forte também pode acendê-lo. O pulso visual respeita a preferência de movimento reduzido.

Para volumes, **clique no nome** na lateral, no cartão de vídeo, no chat ou no nome da transmissão: o mesmo menu contém **Voz do usuário** e **Áudio da transmissão**, de 0% a 200%, e restauração para 100%. Ajustes de transmissão feitos antes de ela enviar áudio são aplicados quando o áudio chega. Os volumes afetam exclusivamente o ouvinte que os alterou.

A engrenagem também oferece redução de ruído do próprio microfone, ativada por padrão e salva no navegador. O controle usa `noiseSuppression` nativo, depende do suporte do navegador e preserva o estado mudo. Não afeta a transmissão; cancelamento de eco permanece habilitado. A qualidade depende do navegador e do dispositivo.

## Recuperação de áudio

O som pode ser liberado pelo botão “Ativar som da chamada” se o navegador suspender Web Audio. A ativação do microfone também tenta retomar a reprodução; voltar à aba atualiza esse estado. Faixas recebidas são reconectadas quando saem de `mute`/entram em `unmute`. A sinalização lida com ofertas simultâneas e candidatos ICE de ofertas antigas, e tenta reiniciar ICE após falha. Redes móveis ou corporativas que bloqueiam conexão direta ainda podem exigir TURN configurado nas variáveis existentes. A validação automatizada não substitui chamadas entre dispositivos reais.

## Ganho próprio e tela cheia

Na engrenagem, **Ganho do meu microfone** ajusta de 0 a 200% a voz enviada aos participantes. O microfone passa por um GainNode e um MediaStreamDestination, sem conexão ao fone local. Trocar de microfone mantém o ganho e o estado mudo; redução de ruído continua aplicada à captura original. **Volume geral do meu fone** ajusta de 0 a 200% toda a reprodução recebida, preservando os níveis individuais (os ganhos se multiplicam). Os dois valores ficam salvos neste navegador. São controles do site, não do volume do sistema; amplificação pode causar distorção.

O botão do vídeo alterna entrada/saída da tela cheia. O ícone e o rótulo acompanham `fullscreenchange`, inclusive ao sair com Escape.
