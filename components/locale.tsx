"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const english = {
  "Não foi possível renovar a configuração TURN.": "Could not refresh TURN configuration.",
  "Este navegador não consegue listar os dispositivos.": "This browser cannot list devices.",
  "O microfone escolhido foi desconectado. A próxima ativação usará o padrão do sistema.":
    "Microphone disconnected. The system default will be used next time.",
  "A saída escolhida foi desconectada. Usando a saída padrão do sistema.":
    "Output disconnected. Using the system default.",
  "Não foi possível atualizar a lista de dispositivos.": "Could not refresh devices.",
  "Lista atualizada. A permissão temporária não transmite áudio.":
    "Devices refreshed. Temporary access does not transmit audio.",
  "Redução de ruído ativada.": "Noise suppression on.",
  "Redução de ruído desativada.": "Noise suppression off.",
  "O navegador não conseguiu aplicar a redução de ruído. A configuração anterior foi mantida.":
    "Could not apply noise suppression. Previous setting retained.",
  "Não foi possível trocar o microfone. O anterior foi mantido.":
    "Could not switch microphones. Your previous microphone is still selected.",
  "Saída de áudio atualizada; volumes individuais preservados.":
    "Audio output changed. Individual volumes preserved.",
  "Não foi possível usar essa saída. Confira a permissão ou escolha a saída nas configurações do sistema.":
    "Check permissions or select an output in system settings.",
  "Fundo original: seu ambiente real está visível.": "Original background. Your surroundings are visible.",
  "Efeito aplicado ao vídeo enviado à sala.": "Effect applied to your outgoing video.",
  "Não foi possível aplicar o efeito. Escolha Original para voltar sem efeito; o vídeo foi pausado para não expor o fundo.":
    "Effect unavailable. Video paused to protect your background. Choose Original to resume without effects.",
  "Não foi possível atualizar a webcam.": "Could not update webcam.",
  "Escolha PNG, JPEG ou WebP de até 8 MB.": "Choose a PNG, JPEG or WebP up to 8 MB.",
  "Não foi possível abrir essa imagem.": "Could not open this image.",
  "Não foi possível carregar este mapa.": "Could not load this map.",
  "TURN indisponível. Algumas redes podem não conectar.": "TURN unavailable. Some networks may not connect.",
  "Não foi possível negociar a chamada. Tente desligar e ligar o microfone.":
    "Call negotiation failed. Try turning your microphone off and on.",
  "Reconectando a mídia. Se persistir, esta rede pode precisar de TURN.":
    "Reconnecting media. This network may require TURN.",
  "Não foi possível conectar o áudio de um participante. Tente reativar o microfone.":
    "Could not connect participant audio. Try restarting the microphone.",
  "Não foi possível abrir o microfone selecionado. Confira o dispositivo e a permissão do navegador.":
    "Check your microphone and browser permissions.",
  "Compartilhamento cancelado ou indisponível neste navegador.":
    "Screen sharing was cancelled or is unavailable in this browser.",
  "Não foi possível iniciar a webcam com a configuração escolhida. Confira as permissões ou selecione Original nas configurações.":
    "Could not start the camera. Check permissions or select Original in settings.",
  "Copie o endereço da barra do navegador.": "Copy the URL from your browser address bar.",
  "Compartilhe sua tela e áudio": "Share your screen and audio",
  "Você vai entrar na sala deste convite.": "You will join the room in this invitation.",
  "Ao entrar, você cria uma sala exclusiva para seu grupo.": "Joining creates a room for your group.",
  "Ajustar voz e transmissão": "Adjust voice and screen audio",
  "Silenciar todo áudio recebido": "Mute all incoming audio",
  "Configurações de voz e câmera": "Voice and camera settings",
  "Áudio recebido silenciado · seus volumes individuais foram mantidos.":
    "Incoming sound muted · individual volume levels saved.",
  "Microfone, áudio, webcam e tela. Você decide como participar.":
    "Microphone, audio, camera and screen. Choose how you participate.",
  "Não foi possível testar o áudio.": "Could not test audio.",
  "Voz, áudio e câmera": "Voice, audio and camera",
  "Fechar configurações": "Close settings",
  "Escolha seus dispositivos e como você aparece para a sala.":
    "Choose your devices and how you appear in the room.",
  Microfone: "Microphone",
  "Dispositivo de entrada": "Input device",
  "Padrão do sistema": "System default",
  "Ganho do meu microfone": "Microphone gain",
  "Ajusta sua voz enviada à sala. Acima de 100% amplifica e pode distorcer.":
    "Adjust your outgoing voice. Gain above 100% may cause distortion.",
  "Redução de ruído do meu microfone": "Microphone noise suppression",
  "Reduz sons de fundo usando o processamento do navegador. Não altera o áudio da transmissão.":
    "Reduce background noise in the browser. Screen audio is unaffected.",
  "Este navegador não oferece controle de redução de ruído.":
    "This browser does not support noise suppression controls.",
  "Sua voz está sendo detectada": "Voice detected",
  "Ligue o microfone e fale para ver o indicador": "Turn on your mic and speak to see the indicator",
  "Fone / saída de áudio": "Headphones / audio output",
  "Dispositivo de saída": "Output device",
  "Saída de áudio": "Audio output",
  "Volume geral do meu fone": "Master volume",
  "Ajusta tudo que você ouve na sala, mantendo a proporção dos volumes individuais.":
    "Adjust all incoming sound while preserving individual volume levels.",
  "Este navegador usa a saída escolhida no sistema. A troca dentro do site não é suportada aqui.":
    "This browser uses the system output. Change it in your system settings.",
  "Testar saída": "Test output",
  "Liberar dispositivos": "Allow devices",
  "Atualizar lista": "Refresh devices",
  "A permissão de microfone libera a lista. Ao trocar de fone, os volumes individuais são mantidos.":
    "Microphone permission reveals the list. Switching headphones preserves individual levels.",
  "Fundo da webcam": "Camera background",
  Desfocado: "Blurred",
  "Escolher imagem de fundo": "Choose a background",
  "PNG, JPEG ou WebP · até 8 MB": "PNG, JPEG or WebP · up to 8 MB",
  "Imagem de fundo da webcam": "Camera background image",
  "Escolha um mapa ou envie uma imagem própria; ela fica neste dispositivo.":
    "Choose a map or upload your own image. It stays on this device.",
  "Prévia dos efeitos da webcam": "Camera effects preview",
  "A câmera está desligada.": "Camera is off.",
  "O efeito é aplicado ao vídeo enviado para todos. Original mostra seu fundo real.":
    "Effects apply to outgoing video. Original shows your real surroundings.",
  "Aplicando configuração…": "Applying settings…",
  "O indicador acende ao detectar áudio no microfone.":
    "The indicator lights up when your mic detects sound.",
  Concluir: "Done",
  "O papo fica.": "You left the call.",
  "A sala, não.": "See you next time.",
  "Você saiu da sala. Se era o último, o convite já encerrou.":
    "You left the room. If you were the last person, the invitation has expired.",
  "Criar uma nova sala": "Create another room",
  "Entrar na sala": "Enter room",
  "Mapas ativos": "Available maps",
  "Feito para o agora.": "Made for the moment.",
  "Até 8 pessoas · volumes individuais · salas temporárias":
    "Up to 8 people · personal volumes · temporary rooms",
  Fechar: "Close",
  "· convite para sala": "· room invitation",
  "· uma nova sala": "· new room",
  "Como quer ser chamado?": "What should we call you?",
  "Seu nome": "Your name",
  "Seu nome ou nickname": "Your name or nickname",
  "Conectando…": "Connecting…",
  "Entrar pelo convite": "Join by invitation",
  "Criar e entrar": "Create and join",
  "Criar uma sala nova": "Create a new room",
  Cancelar: "Cancel",
  "ativa · encerra quando todos saírem": "active · closes when everyone leaves",
  "Mapa ·": "Map ·",
  "Abrir chat": "Open chat",
  "Link copiado": "Link copied",
  "Copiar convite": "Copy invitation",
  CANAIS: "CHANNELS",
  geral: "general",
  voz: "voice",
  Você: "You",
  "Ajustar áudio de ": "Adjust audio for ",
  " (você)": " (you)",
  "na sala": "in room",
  "Seus volumes afetam só você.": "Volumes only change for you.",
  "Sala de comunicação": "Call room",
  "Fechar aviso": "Dismiss alert",
  "Lounge de voz": "Voice lounge",
  "Ativar som da chamada": "Enable call audio",
  "Toque para liberar o áudio neste dispositivo.": "Tap to enable sound on this device.",
  "AO VIVO · sua tela": "LIVE · your screen",
  "Sua tela": "Your screen",
  "AO VIVO ·": "LIVE ·",
  Participante: "Participant",
  "Tela de ": "Screen of ",
  "Esta transmissão está sem áudio compartilhado.": "This screen has no shared audio.",
  "Webcam de ": "Camera of ",
  Falando: "Speaking",
  "Um link, e a galera está aqui.": "Invite someone to join you.",
  "Convite copiado!": "Invite copied!",
  "Copiar convite para chamar amigos": "Copy invitation link",
  "Desligar microfone": "Turn off microphone",
  "Ligar microfone": "Turn on microphone",
  "Ativar áudio recebido": "Enable incoming audio",
  "Desligar webcam": "Turn off camera",
  "Ligar webcam": "Turn on camera",
  "Parar compartilhamento": "Stop sharing",
  "Compartilhar tela": "Share screen",
  "Sair da sala": "Leave room",
  "Chat e participantes": "Chat and participants",
  Participantes: "Participants",
  "Fechar chat": "Close chat",
  "O começo de uma boa conversa.": "Start a conversation.",
  "Bem-vindo ao #geral.": "Welcome to #general.",
  "Este histórico some quando a sala encerrar.": "Messages disappear when the room closes.",
  Mensagem: "Message",
  "Conversar em #geral": "Message #general",
  "Enviar mensagem": "Send message",
  "Acesso à sala apenas por convite": "Room access by invitation only",
  "Áudio de ": "Audio for ",
  "Fechar volumes": "Close volume controls",
  "Áudio individual · só muda para você": "Personal audio · only affects you",
  "Voz do usuário": "Participant voice",
  "Áudio da transmissão": "Screen audio",
  "O ajuste da transmissão será usado quando ela enviar áudio.":
    "Screen volume applies when audio is shared.",
  "Restaurar para 100%": "Reset to 100%",
  "Sair da tela cheia": "Exit fullscreen",
  "Tela cheia": "Fullscreen",
  "Sair da tela cheia: ": "Exit fullscreen: ",
  "Tela cheia: ": "Fullscreen: ",
  "Escolha uma imagem de fundo abaixo antes de aplicar.": "Choose a background image first.",
  "Como podemos te chamar?": "What should we call you?",
  "Convite inválido.": "Invalid invitation.",
  "Esta sala encerrou. Crie uma nova sala.": "This room has closed. Create another room.",
  "Esta sala está cheia. Limite de 8 pessoas.": "Room full. Up to 8 people can join.",
  "Sua conexão expirou ou não pertence a esta sala.":
    "Your session has expired or does not belong to this room.",
  "Não foi possível conectar.": "Could not connect.",
  "Não foi possível completar a operação.": "Could not complete the operation.",
  "Solicitação inválida.": "Invalid request.",
  "Muitas solicitações. Aguarde um minuto.": "Too many requests. Wait one minute.",
  "Não foi possível conectar à sala. Tente novamente.": "Could not connect to the room. Try again.",
  "O efeito parou. A imagem foi pausada; escolha Original para voltar sem efeito.":
    "Effect stopped. Video paused. Choose Original to resume without effects.",
  "Configuração pendente: conecte o banco de dados do site.": "Database connection setup is pending.",
  "Configuração pendente: inicialize as tabelas do banco de dados.": "Database initialization is pending.",
  "Origem inválida.": "Invalid origin.",
  "JSON inválido.": "Invalid JSON.",
  "Solicitação muito grande.": "Request too large.",
  "Sem cadastro": "No account needed",
  "Salas temporárias · até 8 pessoas": "Temporary rooms · up to 8 people",
  "Sua turma,": "Your people,",
  "na mesma onda.": "on one wavelength.",
  "Converse por voz, vídeo e chat. Compartilhe sua tela e convide quem quiser com um link.":
    "Talk over voice, video and chat. Share your screen and invite people with a link.",
  "Tenho um convite": "I have an invite",
  "Cole o link do convite": "Paste invitation link",
  Continuar: "Continue",
  "Voz e vídeo": "Voice and video",
  "Ajuste o áudio de cada pessoa.": "Set individual volume levels.",
  "Compartilhe sua tela": "Share your screen",
  "Mostre a tela com ou sem som.": "Present with or without audio.",
  "Conversa temporária": "Temporary chat",
  "O histórico some ao fechar a sala.": "History clears when the room closes.",
  "Microfone e câmera começam desligados.": "Microphone and camera start off.",
  "Enviando…": "Sending…",
  "Indisponível neste navegador": "Unavailable in this browser",
  "Preparando mídia…": "Preparing media…",
  Mudo: "Muted",
  "Abrir convite": "Open invite",
  Fundo: "Background",
  "Áudio indisponível": "Audio unavailable",
} as const;
type Phrase = keyof typeof english;
type Language = "pt-BR" | "en";
const Locale = createContext<{ language: Language; change: (next: Language) => void }>({
  language: "pt-BR",
  change: () => {},
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("pt-BR");
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore the browser preference after server rendering.
      if (localStorage.getItem("yoda-language") === "en") setLanguage("en");
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  function change(next: Language) {
    setLanguage(next);
    try {
      localStorage.setItem("yoda-language", next);
    } catch {}
  }
  return <Locale.Provider value={{ language, change }}>{children}</Locale.Provider>;
}

export function useLocale() {
  const { language } = useContext(Locale);
  const t = (key: Phrase) => (language === "en" ? english[key] : key);
  // Localize known notices at the UI boundary. Never translate chat or device names.
  const notice = (message: string) => (Object.hasOwn(english, message) ? t(message as Phrase) : message);
  return { language, t, notice };
}

export function LanguageButton() {
  const { language, change } = useContext(Locale);
  const pt = language === "pt-BR";
  return (
    <button
      type="button"
      className="language"
      aria-label={pt ? "EN · English" : "PT · Português brasileiro"}
      onClick={() => change(pt ? "en" : "pt-BR")}
    >
      {pt ? "EN" : "PT"}
    </button>
  );
}
