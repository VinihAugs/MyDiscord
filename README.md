# YODA COMMS

<div align="center">

![Yoda Comms — comunicação tática inspirada em Counter-Strike](public/maps/dust2-hero.jpg)

### Seu squad. Sua call. Sem cadastro.

Uma plataforma de comunicação em tempo real que combina a experiência de salas do Discord com uma interface tática inspirada no universo de Counter-Strike.

[![Next.js](https://img.shields.io/badge/Next.js-16-090d12?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-090d12?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-e8a33c?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![WebRTC](https://img.shields.io/badge/WebRTC-P2P-e8a33c?style=for-the-badge&logo=webrtc&logoColor=white)](https://webrtc.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Rooms-26384a?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)

**Chat · Voz · Webcam · Compartilhamento de tela · Salas temporárias**

</div>

---

## A proposta

O **Yoda Comms** nasceu como um “Discord para a partida”: você cria uma sala, envia o link para o squad e começa a call. Não há cadastro, instalação ou histórico permanente.

A identidade visual transforma a sala em um lobby competitivo, com tons escuros, detalhes em âmbar, mapas clássicos e componentes inspirados em interfaces táticas — sem sacrificar acessibilidade ou as funcionalidades de comunicação.

> A partida termina. A sala também.

## Experiência temática

| Lobby tático | Pool de mapas | Sala de comunicação |
| --- | --- | --- |
| Entrada rápida por nickname e convite | Dust II, Mirage, Inferno, Nuke, Anubis, Ancient e Cache | Canais, participantes, chat e controles de mídia em uma única tela |

O mapa da sala é escolhido de forma determinística a partir do código do convite. Ele aparece como ambientação visual e não interfere na lógica ou na comunicação.

## Recursos

### Comunicação em tempo real

- Chat temporário entre todos os dispositivos conectados.
- Voz, webcam e compartilhamento de tela via WebRTC.
- Webcam e transmissão de tela funcionando simultaneamente.
- Tela cheia para vídeos e transmissões.
- Indicador visual de quem está falando.

### Controle individual de áudio

- Volume separado para a voz e a transmissão de cada participante.
- Ajustes entre `0%` e `200%`.
- Volume geral do fone e ganho do próprio microfone.
- Silenciamento local sem afetar os demais participantes.
- Troca de microfone e saída de áudio durante a chamada.
- Redução de ruído nativa quando suportada pelo navegador.

### Webcam personalizada

- Fundo original, desfocado, cor lisa ou imagem personalizada.
- Segmentação executada localmente com MediaPipe.
- Nenhuma imagem é enviada para serviços externos de análise.
- O efeito aplicado é transmitido aos outros participantes, não apenas exibido na prévia.

### Salas efêmeras

- Até 8 participantes por sala.
- Convites exclusivos por link.
- Presença mantida por heartbeat.
- Participantes desconectados expiram após 45 segundos.
- A saída do último participante encerra a sala e invalida o convite.
- Áudio e vídeo nunca são armazenados no banco.

## Como funciona

```text
                       ┌──────────────────────┐
                       │  Next.js / Vercel    │
                       │  UI + APIs de sala   │
                       └──────────┬───────────┘
                                  │
                         presença, chat e ICE
                                  │
                       ┌──────────▼───────────┐
                       │      PostgreSQL      │
                       │ dados temporários    │
                       └──────────────────────┘

       áudio, webcam e tela: WebRTC peer-to-peer entre navegadores
```

A API consulta presença, chat e sinalização em intervalos curtos. As mídias seguem diretamente entre os participantes por WebRTC e não passam pelo banco de dados.

As operações de entrada, saída e encerramento usam transações e bloqueios no PostgreSQL para evitar conflitos entre participantes simultâneos.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Interface | Next.js 16, React 19 e TypeScript |
| Ícones | Lucide React |
| Comunicação | WebRTC e Web Audio API |
| Efeitos de webcam | MediaPipe Selfie Segmentation |
| Persistência temporária | PostgreSQL |
| Testes | Node Test Runner e PGlite |
| Deploy | Vercel |

## Executando localmente

### Pré-requisitos

- Node.js `22.x`
- PostgreSQL ou uma instância Neon

### Instalação

```bash
git clone https://github.com/VinihAugs/MyDiscord.git
cd MyDiscord
npm ci
```

Copie as variáveis de exemplo:

```bash
cp .env.example .env.local
```

Preencha `DATABASE_URL` e prepare o banco:

```bash
npm run db:migrate
npm run dev
```

A aplicação ficará disponível em `http://localhost:3000`.

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `DATABASE_URL` | Sim¹ | Conexão PostgreSQL usada pelo servidor. |
| `DATABASE_URL_UNPOOLED` | Não | Conexão direta preferida para migrações. |
| `TURN_URL` | Não | URLs TURN separadas por vírgula para redes restritivas. |
| `TURN_SECRET` | Não | Segredo HMAC compatível com coturn. |

¹ `POSTGRES_URL` também é aceita como alternativa a `DATABASE_URL`.

Não use o prefixo `NEXT_PUBLIC_` nessas variáveis e nunca envie `.env.local` ao Git.

## Validação

```bash
npm run typecheck
npm test
npm run build
```

Os testes cobrem mixer de áudio, volumes individuais, troca de dispositivos, efeitos de webcam, sinalização WebRTC, salas independentes, autenticação por token, limite de participantes, heartbeat e encerramento.

Chamadas WebRTC e conectividade TURN também devem ser validadas entre dispositivos e redes reais.

## Deploy na Vercel

1. Importe `VinihAugs/MyDiscord` na Vercel.
2. Use a raiz do repositório e mantenha o framework **Next.js**.
3. Configure Node.js `22.x`, instalação com `npm ci` e build com `npm run build`.
4. Conecte um PostgreSQL — Neon é uma opção recomendada.
5. Cadastre `DATABASE_URL` nas variáveis do projeto.
6. Execute `npm run db:migrate` uma vez para preparar o schema.
7. Faça o deploy e teste convite, chat, voz, câmera e tela em dois dispositivos.

Em redes corporativas, móveis ou com NAT restritivo, configure um servidor TURN por meio de `TURN_URL` e `TURN_SECRET`.

## Estrutura do projeto

```text
app/                    interface, estilos e endpoints Next.js
components/             controles de mídia reutilizáveis
lib/                    WebRTC, áudio, dispositivos e regras de sala
db/migrations/          schema PostgreSQL versionado
public/maps/            identidade visual e artes dos mapas
public/segmentation/    runtime e modelos locais do MediaPipe
tests/                  testes de comportamento
```

## Privacidade e limites

- O banco guarda somente salas, presença, mensagens e sinalização temporária.
- Áudio, webcam e tela não são gravados nem persistidos.
- Imagens usadas como fundo permanecem apenas na memória da aba.
- O WebRTC opera em malha; o limite de 8 pessoas controla o consumo de banda e CPU.
- Backups e logs do provedor de banco seguem a política de retenção do próprio serviço.

---

<div align="center">

### READY. CONNECT. PLAY.

Feito para squads que querem entrar na call tão rápido quanto entram no servidor.

</div>
