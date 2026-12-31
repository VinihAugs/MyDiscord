import {
  HeadphoneOff,
  Headphones,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Settings2,
  Video as CameraIcon,
  VideoOff,
} from "lucide-react";
import { useLocale } from "./locale";

type Props = {
  mic: boolean;
  deaf: boolean;
  cameraOn: boolean;
  sharing: boolean;
  settingsBusy: boolean;
  screenBusy: boolean;
  toggleMic(): void;
  toggleCamera(): void;
  toggleDeaf(): void;
  toggleScreen(): void;
  openSettings(): void;
  leave(): void;
};

export function CallControls({
  mic,
  deaf,
  cameraOn,
  sharing,
  settingsBusy,
  screenBusy,
  toggleMic,
  toggleCamera,
  toggleDeaf,
  toggleScreen,
  openSettings,
  leave,
}: Props) {
  const { t } = useLocale();
  const mediaAvailable = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
  const shareAvailable = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

  return (
    <>
      <div className="control-dock" aria-busy={settingsBusy || screenBusy}>
        <button
          disabled={settingsBusy || !mediaAvailable}
          aria-busy={settingsBusy}
          className={mic ? "control" : "control off"}
          title={mic ? t("Desligar microfone") : t("Ligar microfone")}
          aria-label={mic ? t("Desligar microfone") : t("Ligar microfone")}
          aria-pressed={mic}
          onClick={toggleMic}
        >
          {mic ? <Mic size={20} /> : <MicOff size={20} />}
        </button>
        <button
          className={deaf ? "control off" : "control"}
          title={deaf ? t("Ativar áudio recebido") : t("Silenciar todo áudio recebido")}
          aria-label={deaf ? t("Ativar áudio recebido") : t("Silenciar todo áudio recebido")}
          aria-pressed={deaf}
          onClick={toggleDeaf}
        >
          {deaf ? <HeadphoneOff size={20} /> : <Headphones size={20} />}
        </button>
        <span className="dock-divider" />
        <button
          disabled={settingsBusy || !mediaAvailable}
          aria-busy={settingsBusy}
          className={cameraOn ? "control active" : "control"}
          title={cameraOn ? t("Desligar webcam") : t("Ligar webcam")}
          aria-label={cameraOn ? t("Desligar webcam") : t("Ligar webcam")}
          aria-pressed={cameraOn}
          onClick={toggleCamera}
        >
          {cameraOn ? <CameraIcon size={20} /> : <VideoOff size={20} />}
        </button>
        <button
          disabled={screenBusy || !shareAvailable}
          aria-busy={screenBusy}
          className={sharing ? "control active" : "control"}
          title={sharing ? t("Parar compartilhamento") : t("Compartilhar tela")}
          aria-label={sharing ? t("Parar compartilhamento") : t("Compartilhar tela")}
          aria-pressed={sharing}
          onClick={toggleScreen}
        >
          <MonitorUp size={20} />
        </button>
        <button
          className="control settings-trigger"
          title={t("Configurações de voz e câmera")}
          aria-label={t("Configurações de voz e câmera")}
          onClick={openSettings}
        >
          <Settings2 size={20} />
        </button>
        <span className="dock-divider" />
        <button
          className="control leave"
          title={t("Sair da sala")}
          aria-label={t("Sair da sala")}
          onClick={leave}
        >
          <PhoneOff size={20} />
        </button>
      </div>
      <p className="call-hint" role="status">
        {settingsBusy || screenBusy
          ? t("Preparando mídia…")
          : !mediaAvailable || !shareAvailable
            ? `${!mediaAvailable ? t("Voz e vídeo") : t("Compartilhar tela")} · ${t("Indisponível neste navegador")}`
            : deaf
              ? t("Áudio recebido silenciado · seus volumes individuais foram mantidos.")
              : t("Microfone, áudio, webcam e tela. Você decide como participar.")}
      </p>
    </>
  );
}
