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
