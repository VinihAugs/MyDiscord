# Servidor do Yoda — salas temporárias

Aplicação em React + TypeScript (Vinext), Cloudflare Workers, D1 e WebRTC.

## Fluxo
- A página inicial cria uma sala independente a cada entrada.
- O convite `?room=<uuid>` só permite entrar em uma sala existente; nunca recria uma sala encerrada.
- Até 8 participantes; chat com consulta a cada 1,5 s, voz e tela via WebRTC em malha.
- Sair remove o participante. O último a sair apaga sala e eventos em transação D1.
- `pagehide` envia a saída por beacon; falhas abruptas usam lease de 45 s.
- Uma sala sem participantes válidos é inacessível após a lease. A limpeza física de quedas abruptas acontece na próxima solicitação ao convite.
- Sem gravação de mídia. Nome é preferência local; tokens de sessão ficam em memória.
- Fechar/recarregar a última aba encerra a sala. Um link encerrado nunca revive.

## Desenvolvimento
Node >=22.13.0. Instale as dependências, gere o build e aplique as migrations locais:

```sh
npm install
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_special_guardsmen.sql
npm run dev
```

O manifesto `.openai/hosting.json` declara DB. A publicação em Sites aplica migrations em produção. O projeto usa o runtime Cloudflare e não é diretamente compatível com hospedagem estática/Vercel sem adaptar o backend.

## TURN
STUN está habilitado. Para redes com NAT restritivo, configure no ambiente de produção `TURN_URL` (URLs separadas por vírgula) e `TURN_SECRET`, usando um serviço TURN compatível com credenciais HMAC temporárias (ex.: coturn com `use-auth-secret`). O endpoint `/api/ice` gera credenciais com duração de uma hora; o segredo não vai ao cliente. Não há serviço TURN contratado/configurado neste projeto.

A tela exige HTTPS (ou localhost), navegador compatível e permissão do usuário. Captura de áudio da transmissão é solicitada e depende do navegador e da fonte selecionada. Voz e transmissão usam streams separados e ganhos locais independentes de 0% a 200%; ajustar um deles não altera o áudio dos demais ouvintes. A mídia depende da conectividade WebRTC; funcionamento em redes distintas exige teste com dispositivos reais. O limite de 8 mantém o custo de conexões em malha controlado.

## Validação
Build e TypeScript. QA em navegador: criação, entrada pelo convite, mensagem entre abas, saída e convite inválido após último participante. Mídia entre dispositivos e TURN ainda precisam de validação real.

## Acesso
Publicação inicial privada para o proprietário. Para amigos acessarem de fora, a audiência do site precisa permitir acesso público; o convite da sala é independente da permissão do site.

## Testes do mixer
`node tests/audio-mixer.test.mjs` valida isolamento entre participantes e entre voz/tela, mute, amplificação, limites e desconexão dos nós.

## Interface adaptada
Visual integrado a partir do projeto fornecido: identidade Servidor do Yoda, cores e fontes, lobby, canais laterais, cartões de participantes, dock de chamada, chat móvel e saída. O backend D1 e o protocolo WebRTC anteriores são preservados; não usamos a simulação localStorage do projeto de referência.

Webcam e compartilhamento simultâneos são enviados como streams independentes com IDs informados na sinalização. A prévia própria fica espelhada e sem reprodução do próprio áudio. Tela cheia em vídeos; mute global local preserva volumes de voz e transmissão (0–200%). Desligar webcam/tela remove seus senders e encerra captura; sair encerra todos os dispositivos.
