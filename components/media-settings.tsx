"use client";
import { useLocale } from "./locale";
import { useEffect, useRef } from "react";
import { DeviceSelect } from "./device-select";
import { VolumeSlider } from "./volume-slider";
import { Settings2, X, Mic, Headphones, Camera, Upload, RefreshCw, Volume2, ShieldCheck } from "lucide-react";
import type { BackgroundMode } from "../lib/webcam-effects";
type Props = {
  micVolume: number;
  headphoneVolume: number;
  onMicVolume(value: number): void;
  onHeadphoneVolume(value: number): void;
  noiseEnabled: boolean;
  noiseSupported: boolean;
  onNoise(enabled: boolean): void;
  devices: MediaDeviceInfo[];
  micId: string;
  outputId: string;
  outputSupported: boolean;
  mode: BackgroundMode;
  stream: MediaStream | null;
  cameraOn: boolean;
  busy: boolean;
  speaking: boolean;
  notice: string;
  onInput(id: string): void;
  onOutput(id: string): void;
  onBackground(mode: BackgroundMode): void;
  onImage(file: File): void;
  onMap(file: string): void;
  cameraMapFile: string | null;
  onUnlock(): void;
  onRefresh(): void;
  onTest(): void;
  onCamera(): void;
  onClose(): void;
};
export function MediaSettings(props: Props) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null),
    video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      previous?.focus();
    };
  }, []);
  useEffect(() => {
    if (video.current) {
      video.current.srcObject = props.stream;
      if (props.stream) void video.current.play().catch(() => {});
    }
  }, [props.stream, props.cameraOn]);
  const inputs = props.devices.filter(
    (d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default",
  );
  const outputs = props.devices.filter(
    (d) => d.kind === "audiooutput" && d.deviceId && d.deviceId !== "default",
  );
  return (
    <dialog
      ref={dialog}
      className="settings-modal"
      aria-labelledby="settings-heading"
      onCancel={(event) => {
        event.preventDefault();
        props.onClose();
      }}
    >
      <div className="settings-heading">
        <span>
          <Settings2 size={20} />
          <h2 id="settings-heading">{t("Voz, áudio e câmera")}</h2>
        </span>
        <button aria-label={t("Fechar configurações")} onClick={props.onClose}>
          <X size={20} />
        </button>
      </div>
      <p className="settings-description">
        {t("Escolha seus dispositivos e como você aparece para a sala.")}
      </p>
      <section className="device-settings">
        <h3>
          <Mic size={15} /> {t("Microfone")}
        </h3>
        <label htmlFor="microphone-device">{t("Dispositivo de entrada")}</label>
        <DeviceSelect
          id="microphone-device"
          label={t("Dispositivo de entrada")}
          value={props.micId}
          disabled={props.busy}
          onChange={props.onInput}
          options={[
            { value: "", label: t("Padrão do sistema") },
            ...inputs.map((d, i) => ({ value: d.deviceId, label: d.label || `${t("Microfone")} ${i + 1}` })),
          ]}
        />
        <PersonalVolume
          label={t("Ganho do meu microfone")}
          value={props.micVolume}
          disabled={props.busy}
          onChange={props.onMicVolume}
        />
        <p className="settings-help">
          {t("Ajusta sua voz enviada à sala. Acima de 100% amplifica e pode distorcer.")}
        </p>
        <label className="noise-toggle">
          <input
            type="checkbox"
            role="switch"
            checked={props.noiseEnabled}
            disabled={props.busy || !props.noiseSupported}
            onChange={(event) => props.onNoise(event.target.checked)}
          />{" "}
          <span className="noise-switch-track" aria-hidden="true" />
          <span>{t("Redução de ruído do meu microfone")}</span>
        </label>
        <p className="settings-help">
          {props.noiseSupported
            ? t("Reduz sons de fundo usando o processamento do navegador. Não altera o áudio da transmissão.")
            : t("Este navegador não oferece controle de redução de ruído.")}
        </p>
        <p className={"voice-status " + (props.speaking ? "talking" : "")}>
          <i />
          {props.speaking
            ? t("Sua voz está sendo detectada")
            : t("Ligue o microfone e fale para ver o indicador")}
        </p>
      </section>
      <section className="device-settings">
        <h3>
          <Headphones size={15} /> {t("Fone / saída de áudio")}
        </h3>
        <label htmlFor="output-device">{t("Dispositivo de saída")}</label>
        <DeviceSelect
          id="output-device"
          label={t("Dispositivo de saída")}
          value={props.outputId}
          disabled={props.busy || !props.outputSupported}
          onChange={props.onOutput}
          options={[
            { value: "", label: t("Padrão do sistema") },
            ...outputs.map((d, i) => ({
              value: d.deviceId,
              label: d.label || `${t("Saída de áudio")} ${i + 1}`,
            })),
          ]}
        />
        <PersonalVolume
          label={t("Volume geral do meu fone")}
          value={props.headphoneVolume}
          disabled={props.busy}
          onChange={props.onHeadphoneVolume}
        />
        <p className="settings-help">
          {t("Ajusta tudo que você ouve na sala, mantendo a proporção dos volumes individuais.")}
        </p>
        {!props.outputSupported && (
          <p className="settings-help">
            {t(
              "Este navegador usa a saída escolhida no sistema. A troca dentro do site não é suportada aqui.",
            )}
          </p>
        )}
        <div className="settings-actions">
          <button disabled={props.busy} onClick={props.onTest}>
            <Volume2 size={15} />
            {t("Testar saída")}
          </button>
          <button disabled={props.busy} onClick={props.onUnlock}>
            <ShieldCheck size={15} />
            {t("Liberar dispositivos")}
          </button>
          <button disabled={props.busy} onClick={props.onRefresh}>
            <RefreshCw size={15} />
            {t("Atualizar lista")}
          </button>
        </div>
        <p className="settings-help">
          {t(
            "A permissão de microfone libera a lista. Ao trocar de fone, os volumes individuais são mantidos.",
          )}
        </p>
      </section>
      <section className="device-settings">
        <h3>
          <Camera size={15} /> {t("Fundo da webcam")}
        </h3>
        <div className="background-options">
          {[
            { id: "none", label: "Original" },
            { id: "blur", label: t("Desfocado") },
          ].map((item) => (
            <button
              key={item.id}
              aria-pressed={props.mode === item.id}
              className={props.mode === item.id ? "selected" : ""}
              disabled={props.busy}
              onClick={() => props.onBackground(item.id as BackgroundMode)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="camera-map-options">
          {["dust2", "mirage", "inferno", "nuke", "anubis", "ancient", "cache"].map((file) => (
            <button
              key={file}
              type="button"
              className={props.cameraMapFile === file ? "selected" : ""}
              disabled={props.busy}
              onClick={() => props.onMap(file)}
              style={{ backgroundImage: `url(/maps/${file}.jpg)` }}
            >
              {file === "dust2" ? "Dust II" : file}
            </button>
          ))}
        </div>
        <label className="background-upload">
          <Upload size={18} />
          <span>
            <strong>{t("Escolher imagem de fundo")}</strong>
            <small>{t("PNG, JPEG ou WebP · até 8 MB")}</small>
          </span>
          <input
            aria-label={t("Imagem de fundo da webcam")}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={props.busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) props.onImage(file);
              e.target.value = "";
            }}
          />
        </label>
        <small className="settings-help">
          {t("Escolha um mapa ou envie uma imagem própria; ela fica neste dispositivo.")}
        </small>
        <div className="camera-settings-preview">
          {props.cameraOn && props.stream ? (
            <video ref={video} autoPlay muted playsInline aria-label={t("Prévia dos efeitos da webcam")} />
          ) : (
            <p>{t("A câmera está desligada.")}</p>
          )}
        </div>
        <button className="outline" disabled={props.busy} onClick={props.onCamera}>
          {props.cameraOn ? t("Desligar webcam") : t("Ligar webcam")}
        </button>
        <p className="settings-help">
          {t("O efeito é aplicado ao vídeo enviado para todos. Original mostra seu fundo real.")}
        </p>
      </section>
      {props.notice && (
        <p className="settings-notice" role="status">
          {props.notice}
        </p>
      )}
      {props.busy && (
        <p className="settings-notice" role="status">
          {t("Aplicando configuração…")}
        </p>
      )}
      <div className="settings-footer">
        <span>{t("O indicador acende ao detectar áudio no microfone.")}</span>
        <button className="primary" onClick={props.onClose}>
          {t("Concluir")}
        </button>
      </div>
    </dialog>
  );
}
function PersonalVolume({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange(value: number): void;
  disabled?: boolean;
}) {
  return (
    <label className="personal-volume">
      <span>
        {label}
        <output>{value}%</output>
      </span>
      <VolumeSlider label={label} value={value} disabled={disabled} onChange={onChange} />
      <small>
        <span>0%</span>
        <span>100%</span>
        <span>200%</span>
      </small>
    </label>
  );
}
