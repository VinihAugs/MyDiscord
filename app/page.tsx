"use client";
import { toggleElementFullscreen } from "../lib/fullscreen";
import {
  acceptDescription,
  type NegotiationState,
} from "../lib/peer-signaling";
import {
  ApiError,
  errorMessage,
  roomRequest,
  type Session,
  type Member,
  type RoomEvent,
  type PollResult,
  type Signal,
} from "../lib/protocol";
import { useEffectEvent } from "react";
import NextImage from "next/image";
import Link from "next/link";
import { Modal } from "../components/modal";
import { VolumeSlider } from "../components/volume-slider";
import { MediaSettings } from "../components/media-settings";
import { WebcamEffects, type BackgroundMode } from "../lib/webcam-effects";
import { watchVoice } from "../lib/voice-activity";
import {
  applyNoiseSuppression,
  replaceOutgoingStream,
} from "../lib/media-devices";
import { routeRemoteMedia, type RemoteMedia } from "../lib/media-routing";
import { MicrophoneGain } from "../lib/microphone-gain";
import { AudioMixer } from "../lib/audio-mixer";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Link2,
  ShieldCheck,
  Headphones,
  Mic,
  MicOff,
  MonitorUp,
  MessageSquare,
  X,
  Send,
  Copy,
  Users,
  ChevronDown,
  Volume2,
  Video as CameraIcon,
  VideoOff,
  HeadphoneOff,
  PhoneOff,
  Hash,
  Timer,
  ArrowRight,
  Check,
  Maximize2,
  Minimize2,
  Settings2,
} from "lucide-react";
type Peer = NegotiationState & {
  streams: Map<string, MediaStream>;
  screenId: string | null;
  cameraId: string | null;
  cameraSender?: RTCRtpSender | null;
  update?: () => void;
  dispose: () => void;
};
const MAPS = [
  { name: "DUST II", file: "dust2", sites: "A · B" },
  { name: "MIRAGE", file: "mirage", sites: "A · B" },
  { name: "INFERNO", file: "inferno", sites: "A · B" },
  { name: "NUKE", file: "nuke", sites: "SILO · OUT" },
  { name: "ANUBIS", file: "anubis", sites: "A · B" },
  { name: "ANCIENT", file: "ancient", sites: "A · B" },
  { name: "CACHE", file: "cache", sites: "A · B" },
];
function mapFor(code: string) {
  let total = 0;
  for (let i = 0; i < code.length; i++) total += code.charCodeAt(i);
  return MAPS[total % MAPS.length]!;
}
export default function Page() {
  const [name, setName] = useState(""),
    [invite, setInvite] = useState(""),
    [session, setSession] = useState<Session | null>(null),
    [members, setMembers] = useState<Member[]>([]),
    [messages, setMessages] = useState<RoomEvent[]>([]),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [mic, setMic] = useState(false),
    [sharing, setSharing] = useState(false),
    [copied, setCopied] = useState(false),
    [remote, setRemote] = useState<Record<string, RemoteMedia>>({}),
    [tab, setTab] = useState("chat"),
    [volumes, setVolumes] = useState<Record<string, number>>({}),
    [cameraOn, setCameraOn] = useState(false),
    [deaf, setDeaf] = useState(false),
    [lobby, setLobby] = useState(false),
    [ended, setEnded] = useState(false),
    [chatOpen, setChatOpen] = useState(false),
    [mapsOpen, setMapsOpen] = useState(false),
    [roomMapOpen, setRoomMapOpen] = useState(false),
    [roomMapFile, setRoomMapFile] = useState<string | null>(null),
    [cameraMapFile, setCameraMapFile] = useState<string | null>(null),
    [mediaStates, setMediaStates] = useState<
      Record<
        string,
        {
          mic: boolean;
          camera: boolean;
          screen: boolean;
        }
      >
    >({});
  useEffect(() => {
    if (!lobby) return;
    const bodyOverflow = document.body.style.overflow;
    const rootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = rootOverflow;
    };
  }, [lobby]);
  const [settingsOpen, setSettingsOpen] = useState(false),
    [settingsBusy, setSettingsBusy] = useState(false),
    [settingsNotice, setSettingsNotice] = useState(""),
    [devices, setDevices] = useState<MediaDeviceInfo[]>([]),
    [selectedMic, setSelectedMic] = useState(""),
    [selectedOutput, setSelectedOutput] = useState(""),
    [backgroundMode, setBackgroundMode] = useState<BackgroundMode>("none"),
    [speaking, setSpeaking] = useState<Record<string, boolean>>({});
  const [noiseEnabled, setNoiseEnabled] = useState(true),
    [noiseSupported, setNoiseSupported] = useState(false);
  const noisePreference = useRef(true);
  const [micVolume, setMicVolume] = useState(100),
    [headphoneVolume, setHeadphoneVolume] = useState(100);
  const micLevel = useRef(100),
    headphoneLevel = useRef(100),
    microphoneGain = useRef<MicrophoneGain | null>(null);
  function changeMicVolume(value: number) {
    micLevel.current = value;
    setMicVolume(value);
    microphoneGain.current?.setVolume(value);
    savePreference("yoda-mic-volume", String(value));
  }
  function changeHeadphoneVolume(value: number) {
    headphoneLevel.current = value;
    setHeadphoneVolume(value);
    mixer.current?.setMasterVolume(value);
    savePreference("yoda-headphone-volume", String(value));
    unlockAudio();
  }
  const inputDevice = useRef(""),
    outputDevice = useRef(""),
    modeRef = useRef<BackgroundMode>("none"),
    backgroundImage = useRef<HTMLImageElement | undefined>(undefined),
    rawCamera = useRef<MediaStream | null>(null),
    cameraEffects = useRef<WebcamEffects | null>(null),
    settingLock = useRef(false),
    settingGeneration = useRef(0);
  const onActivity = useCallback(
    (id: string, value: boolean) =>
      setSpeaking((previous) =>
        previous[id] === value || (!value && !(id in previous))
          ? previous
          : { ...previous, [id]: value },
      ),
    [],
  );
  const [volumeMenu, setVolumeMenu] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const mixer = useRef<AudioMixer | null>(null);
  function unlockAudio() {
    const playback = mixer.current;
    if (playback)
      void playback
        .resume()
        .then(() => setAudioBlocked(playback.context.state !== "running"))
        .catch(() => setAudioBlocked(true));
  }
  useEffect(() => {
    if (!session || !mixer.current) return;
    const context = mixer.current.context;
    const update = () => setAudioBlocked(context.state !== "running");
    update();
    context.addEventListener("statechange", update);
    const visible = () => {
      if (document.visibilityState === "visible") unlockAudio();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      context.removeEventListener("statechange", update);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [session]);
  const camera = useRef<MediaStream | null>(null),
    deafRef = useRef(false);
  const current = useRef<Session | null>(null),
    pcs = useRef<Record<string, Peer>>({}),
    audio = useRef<MediaStream | null>(null),
    screen = useRef<MediaStream | null>(null),
    ice = useRef<RTCIceServer[]>([{ urls: "stun:stun.l.google.com:19302" }]),
    cursor = useRef(0),
    bottom = useRef<HTMLDivElement>(null);
  const screenPending = useRef(false);
  const entering = useRef(false),
    entryGeneration = useRef(0);
  async function refreshIce(active: Session) {
    const response = await fetch("/api/ice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(active),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("ICE indisponível.");
    const config: { iceServers: RTCIceServer[] } = await response.json();
    if (current.current?.id !== active.id) return;
    ice.current = config.iceServers;
    for (const p of Object.values(pcs.current))
      p.pc.setConfiguration({ iceServers: ice.current });
  }
  const refreshSessionIce = useEffectEvent(() => {
    if (current.current)
      void refreshIce(current.current).catch(() =>
        setError("Não foi possível renovar a configuração TURN."),
      );
  });
  useEffect(() => {
    if (!session) return;
    const timer = setInterval(refreshSessionIce, 45 * 60_000);
    return () => clearInterval(timer);
  }, [session]);
  const disposeSession = useEffectEvent(() => {
    const active = current.current;
    current.current = null;
    if (active) void roomRequest({ action: "leave" }, active).catch(() => {});
    entryGeneration.current++;
    cleanup();
  });
  useEffect(() => () => disposeSession(), []);
  // Browser-only invitation and storage must be restored after hydration, with identical server/client defaults.
  useEffect(() => {
    const invitation = new URLSearchParams(location.search).get("room") || "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- One mount-only synchronization with URL/localStorage.
    setInvite(invitation);
    setLobby(!!invitation);
    try {
      setName(localStorage.getItem("elo-name") || "");
    } catch {}
  }, []);
  const refreshDeviceList = useEffectEvent(() => {
    void refreshDevices();
  });
  useEffect(() => {
    try {
      inputDevice.current = localStorage.getItem("yoda-input") || "";
      outputDevice.current = localStorage.getItem("yoda-output") || "";
      const loadVolume = (key: string) => {
        const saved = localStorage.getItem(key);
        const value = saved === null ? 100 : Number(saved);
        return Number.isFinite(value) ? Math.max(0, Math.min(200, value)) : 100;
      };
      micLevel.current = loadVolume("yoda-mic-volume");
      headphoneLevel.current = loadVolume("yoda-headphone-volume");
      setMicVolume(micLevel.current);
      setHeadphoneVolume(headphoneLevel.current);
      const saved = localStorage.getItem("yoda-background");
      modeRef.current = saved === "blur" ? saved : "none";
      setSelectedMic(inputDevice.current);
      setSelectedOutput(outputDevice.current);
      setBackgroundMode(modeRef.current);
    } catch {}
    try {
      noisePreference.current = localStorage.getItem("yoda-noise") !== "false";
    } catch {}
    setNoiseEnabled(noisePreference.current);
    setNoiseSupported(
      !!navigator.mediaDevices?.getSupportedConstraints().noiseSuppression,
    );
    refreshDeviceList();
    const changed = () => {
      refreshDeviceList();
    };
    navigator.mediaDevices?.addEventListener("devicechange", changed);
    return () =>
      navigator.mediaDevices?.removeEventListener("devicechange", changed);
  }, []);
  function savePreference(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {}
  }
  async function refreshDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setSettingsNotice("Este navegador não consegue listar os dispositivos.");
      return;
    }
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list);
      if (
        list.some((d) => d.kind === "audioinput" && d.label) &&
        inputDevice.current &&
        !list.some((d) => d.deviceId === inputDevice.current)
      ) {
        inputDevice.current = "";
        setSelectedMic("");
        savePreference("yoda-input", "");
        setSettingsNotice(
          "O microfone escolhido foi desconectado. A próxima ativação usará o padrão do sistema.",
        );
      }
      if (
        list.some((d) => d.kind === "audiooutput" && d.label) &&
        outputDevice.current &&
        !list.some((d) => d.deviceId === outputDevice.current)
      ) {
        outputDevice.current = "";
        setSelectedOutput("");
        savePreference("yoda-output", "");
        await mixer.current?.setOutputDevice("");
        setSettingsNotice(
          "A saída escolhida foi desconectada. Usando a saída padrão do sistema.",
        );
      }
    } catch {
      setSettingsNotice("Não foi possível atualizar a lista de dispositivos.");
    }
  }
  async function unlockDevices() {
    if (settingLock.current) return;
    const operation = ++settingGeneration.current;
    settingLock.current = true;
    setSettingsBusy(true);
    let temporary: MediaStream | null = null;
    try {
      if (!audio.current?.getAudioTracks().some((t) => t.readyState === "live"))
        temporary = await navigator.mediaDevices.getUserMedia({ audio: true });
      await refreshDevices();
      setSettingsNotice(
        "Lista atualizada. A permissão temporária não transmite áudio.",
      );
    } catch {
      setSettingsNotice(
        "Permita o microfone no navegador para listar os dispositivos.",
      );
    } finally {
      temporary?.getTracks().forEach((t) => t.stop());
      if (settingGeneration.current === operation) {
        settingLock.current = false;
        setSettingsBusy(false);
      }
    }
  }
  async function changeNoise(enabled: boolean) {
    if (settingLock.current || !noiseSupported) return;
    const operation = ++settingGeneration.current;
    settingLock.current = true;
    setSettingsBusy(true);
    setSettingsNotice("");
    try {
      const track = microphoneGain.current?.raw
        .getAudioTracks()
        .find((track) => track.readyState === "live");
      if (track) await applyNoiseSuppression(track, enabled);
      if (operation !== settingGeneration.current) return;
      noisePreference.current = enabled;
      setNoiseEnabled(enabled);
      savePreference("yoda-noise", String(enabled));
      setSettingsNotice(
        enabled ? "Redução de ruído ativada." : "Redução de ruído desativada.",
      );
    } catch {
      if (operation === settingGeneration.current)
        setSettingsNotice(
          "O navegador não conseguiu aplicar a redução de ruído. A configuração anterior foi mantida.",
        );
    } finally {
      if (operation === settingGeneration.current) {
        settingLock.current = false;
        setSettingsBusy(false);
      }
    }
  }
  function audioConstraints(id = inputDevice.current): MediaTrackConstraints {
    return {
      ...(id ? { deviceId: { exact: id } } : {}),
      latency: { ideal: 0.01 },
      echoCancellation: true,
      noiseSuppression: noisePreference.current,
      autoGainControl: true,
    } as MediaTrackConstraints;
  }
  const connections = () =>
    Object.values(pcs.current).map(
      (peer: Peer) => peer.pc as RTCPeerConnection,
    );
  function prioritizeVoiceCodec(pc: RTCPeerConnection) {
    const capabilities = RTCRtpReceiver.getCapabilities?.("audio");
    const transceiver = pc
      .getTransceivers()
      .find((item) => item.sender.track?.kind === "audio");
    if (!capabilities || !transceiver?.setCodecPreferences) return;
    const opus = capabilities.codecs.filter(
      (codec) => codec.mimeType.toLowerCase() === "audio/opus",
    );
    if (opus.length)
      transceiver.setCodecPreferences([
        ...opus,
        ...capabilities.codecs.filter(
          (codec) => codec.mimeType.toLowerCase() !== "audio/opus",
        ),
      ]);
  }
  async function changeInput(id: string) {
    if (settingLock.current) return;
    const operation = ++settingGeneration.current;
    settingLock.current = true;
    setSettingsBusy(true);
    setSettingsNotice("");
    let raw: MediaStream | null = null,
      next: MicrophoneGain | null = null;
    try {
      const previous = audio.current,
        activeSession = current.current?.id;
      if (previous?.getAudioTracks().some((t) => t.readyState === "live")) {
        raw = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints(id),
        });
        if (
          !activeSession ||
          current.current?.id !== activeSession ||
          !mixer.current
        ) {
          raw.getTracks().forEach((t) => t.stop());
          return;
        }
        next = new MicrophoneGain(mixer.current.context, raw, micLevel.current);
        next.setEnabled(previous.getAudioTracks().some((t) => t.enabled));
        await replaceOutgoingStream(
          connections(),
          previous,
          next.stream,
          "audio",
        );
        if (current.current?.id !== activeSession) {
          next.close();
          return;
        }
        microphoneGain.current?.close();
        microphoneGain.current = next;
        audio.current = next.stream;
        const processor = next;
        raw.getAudioTracks()[0].onended = () => {
          if (microphoneGain.current === processor) {
            processor.setEnabled(false);
            setMic(false);
            void publishState();
          }
        };
      }
      inputDevice.current = id;
      setSelectedMic(id);
      savePreference("yoda-input", id);
      await refreshDevices();
      setSettingsNotice(
        "Microfone selecionado. O estado ligado/desligado foi mantido.",
      );
    } catch {
      if (next && microphoneGain.current !== next) next.close();
      else if (!next) raw?.getTracks().forEach((t) => t.stop());
      setSettingsNotice(
        "Não foi possível trocar o microfone. O anterior foi mantido.",
      );
    } finally {
      if (settingGeneration.current === operation) {
        settingLock.current = false;
        setSettingsBusy(false);
      }
    }
  }
  async function changeOutput(id: string) {
    if (settingLock.current) return;
    const operation = ++settingGeneration.current;
    settingLock.current = true;
    setSettingsBusy(true);
    try {
      await mixer.current?.setOutputDevice(id);
      outputDevice.current = id;
      setSelectedOutput(id);
      savePreference("yoda-output", id);
      setSettingsNotice(
        "Saída de áudio atualizada; volumes individuais preservados.",
      );
    } catch {
      setSettingsNotice(
        "Não foi possível usar essa saída. Confira a permissão ou escolha a saída nas configurações do sistema.",
      );
    } finally {
      if (settingGeneration.current === operation) {
        settingLock.current = false;
        setSettingsBusy(false);
      }
    }
  }
  function effectFailed(error: Error) {
    setSettingsNotice(error.message);
    setError(error.message);
  }
  async function changeBackground(
    mode: BackgroundMode,
    image = backgroundImage.current,
    mapFile: string | null = null,
  ) {
    if (settingLock.current) return;
    if (mode === "image" && !image) {
      setSettingsNotice("Escolha uma imagem de fundo abaixo antes de aplicar.");
      return;
    }
    const operation = ++settingGeneration.current;
    settingLock.current = true;
    setSettingsBusy(true);
    setSettingsNotice("");
    let created: WebcamEffects | null = null;
    const previous = camera.current,
      raw = rawCamera.current,
      activeSession = current.current?.id;
    try {
      if (raw && previous) {
        if (
          mode !== "none" &&
          cameraEffects.current?.stream
            .getVideoTracks()
            .some((t) => t.readyState === "live")
        )
          cameraEffects.current.setBackground(mode, image);
        else {
          // Pause raw output immediately while preparing a privacy effect.
          if (mode !== "none" && previous === raw)
            previous.getVideoTracks().forEach((t) => (t.enabled = false));
          // Segmentation reads enabled raw tracks; the sender is separately detached below.
          if (mode !== "none" && previous === raw) {
            camera.current = null; // New peers must not receive raw frames while the effect loads.
            await Promise.all(
              (Object.values(pcs.current) as Peer[]).map(async (peer) => {
                if (peer.cameraSender)
                  await peer.cameraSender.replaceTrack(null);
              }),
            );
            raw.getVideoTracks().forEach((t) => (t.enabled = true));
          }
          let next = raw;
          if (mode !== "none") {
            created = await WebcamEffects.create(
              raw,
              mode,
              image,
              effectFailed,
            );
            next = created.stream;
          }
          if (!activeSession || current.current?.id !== activeSession) {
            created?.close();
            return;
          }
          // A temporarily detached sender is restored by replacing its video transceiver.
          await replaceCameraSource(previous, next);
          camera.current = next;
          cameraEffects.current?.close();
          cameraEffects.current = created;
          raw.getVideoTracks().forEach((t) => (t.enabled = true));
        }
      }
      modeRef.current = mode;
      setBackgroundMode(mode);
      backgroundImage.current = image;
      setCameraMapFile(mapFile);
      savePreference("yoda-background", mode);
      setSettingsNotice(
        mode === "none"
          ? "Fundo original: seu ambiente real está visível."
          : "Efeito aplicado ao vídeo enviado à sala.",
      );
    } catch {
      created?.close();
      if (previous === raw) {
        raw?.getVideoTracks().forEach((t) => (t.enabled = false));
        if (current.current?.id === activeSession) camera.current = previous;
      }
      setSettingsNotice(
        "Não foi possível aplicar o efeito. Escolha Original para voltar sem efeito; o vídeo foi pausado para não expor o fundo.",
      );
    } finally {
      if (settingGeneration.current === operation) {
        settingLock.current = false;
        setSettingsBusy(false);
      }
    }
  }
  async function replaceCameraSource(previous: MediaStream, next: MediaStream) {
    const track = next.getVideoTracks()[0],
      changed: Array<{
        peer: Peer;
        sender: RTCRtpSender;
        old: MediaStreamTrack | null;
        added: boolean;
      }> = [];
    const results = await Promise.allSettled(
      (Object.values(pcs.current) as Peer[]).map(async (peer) => {
        const sender: RTCRtpSender | undefined =
          peer.cameraSender ||
          peer.pc
            .getSenders()
            .find(
              (sender: RTCRtpSender) =>
                sender.track && previous.getTracks().includes(sender.track),
            );
        if (sender) {
          const old = sender.track;
          await sender.replaceTrack(track);
          sender.setStreams(next);
          peer.cameraSender = sender;
          changed.push({ peer, sender, old, added: false });
        } else {
          const added = peer.pc.addTrack(track, next);
          peer.cameraSender = added;
          changed.push({ peer, sender: added, old: null, added: true });
        }
      }),
    );
    if (results.some((result) => result.status === "rejected")) {
      await Promise.allSettled(
        changed.map(async (change) => {
          if (change.added) {
            change.peer.pc.removeTrack(change.sender);
            change.peer.cameraSender = null;
          } else {
            await change.sender.replaceTrack(change.old);
            change.sender.setStreams(previous);
          }
        }),
      );
      throw new Error("Não foi possível atualizar a webcam.");
    }
  }
  async function loadBackgroundImage(file: File) {
    if (settingLock.current) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 8 * 1024 * 1024
    ) {
      setSettingsNotice("Escolha PNG, JPEG ou WebP de até 8 MB.");
      return;
    }
    const url = URL.createObjectURL(file),
      image = new Image();
    try {
      image.src = url;
      await image.decode();
      await changeBackground("image", image);
    } catch {
      setSettingsNotice("Não foi possível abrir essa imagem.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function loadMapBackground(file: string) {
    if (settingLock.current) return;
    const image = new Image();
    try {
      image.src = "/maps/" + file + ".jpg";
      await image.decode();
      await changeBackground("image", image, file);
    } catch {
      setSettingsNotice("Não foi possível carregar este mapa.");
    }
  }
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);
  const api = <T,>(body: Record<string, unknown>, s = current.current) =>
    roomRequest<T>(body, s);
  function closeLobby() {
    if (busy) return;
    setLobby(false);
    setInvite("");
    setError("");
    history.replaceState({}, "", "/");
  }
  async function enter() {
    if (entering.current) return;
    if (!name.trim()) {
      setError("Como podemos te chamar?");
      return;
    }
    entering.current = true;
    const generation = entryGeneration.current;
    setBusy(true);
    setError("");
    try {
      if (!mixer.current)
        mixer.current = new AudioMixer(
          new AudioContext({ latencyHint: "interactive" }),
        );
      mixer.current.setMasterVolume(headphoneLevel.current);
      unlockAudio();
      if (outputDevice.current) {
        try {
          await mixer.current.setOutputDevice(outputDevice.current);
        } catch {
          outputDevice.current = "";
          setSelectedOutput("");
          savePreference("yoda-output", "");
        }
      }
      const s = await api<Session>(
        { action: invite ? "join" : "create", room: invite, name: name.trim() },
        null,
      );
      if (entryGeneration.current !== generation) {
        void roomRequest({ action: "leave" }, s).catch(() => {});
        return;
      }
      current.current = s;
      try {
        await refreshIce(s);
      } catch {
        setError("TURN indisponível. Algumas redes podem não conectar.");
      }
      if (current.current?.id !== s.id) return;
      cursor.current = 0;
      setSession(s);
      setLobby(false);
      setEnded(false);
      savePreference("elo-name", name.trim());
      history.replaceState({}, "", `?room=${s.room}`);
    } catch (e: unknown) {
      setError(errorMessage(e));
      if (!current.current) {
        mixer.current?.close();
        mixer.current = null;
      }
    } finally {
      entering.current = false;
      setBusy(false);
    }
  }
  function cleanup() {
    microphoneGain.current?.close();
    microphoneGain.current = null;
    setVolumeMenu(null);
    settingGeneration.current++;
    settingLock.current = false;
    setSettingsBusy(false);
    cameraEffects.current?.close();
    cameraEffects.current = null;
    rawCamera.current?.getTracks().forEach((t) => t.stop());
    rawCamera.current = null;
    setSpeaking({});
    setSettingsOpen(false);
    Object.values(pcs.current).forEach((p) => p.dispose());
    pcs.current = {};
    audio.current?.getTracks().forEach((t) => t.stop());
    screen.current?.getTracks().forEach((t) => t.stop());
    camera.current?.getTracks().forEach((t) => t.stop());
    camera.current = null;
    setCameraOn(false);
    setDeaf(false);
    deafRef.current = false;
    setMediaStates({});
    audio.current = null;
    screen.current = null;
    setMic(false);
    setSharing(false);
    setRemote({});
    setMembers([]);
    setMessages([]);
    setVolumes({});
    mixer.current?.close();
    mixer.current = null;
  }
  async function leave() {
    const exiting = current.current;
    current.current = null;
    void api({ action: "leave" }, exiting).catch(() => {});
    setSession(null);
    setEnded(true);
    cleanup();
    setInvite("");
    history.replaceState({}, "", "/");
  }
  function peer(id: string) {
    if (pcs.current[id]) return pcs.current[id];
    const pc = new RTCPeerConnection({ iceServers: ice.current });
    const p: Peer = {
      dispose: () => {},
      pc,
      making: false,
      answering: false,
      ignore: false,
      pending: [],
      streams: new Map<string, MediaStream>(),
      screenId: null,
      cameraId: null,
    };
    pcs.current[id] = p;
    for (const s of [audio.current, screen.current, camera.current])
      s?.getTracks().forEach((t) => {
        const sender = pc.addTrack(t, s);
        if (s === camera.current) p.cameraSender = sender;
      });
    prioritizeVoiceCodec(pc);
    pc.onicecandidate = (e) => {
      if (e.candidate) void signal(id, { candidate: e.candidate.toJSON() });
    };
    pc.onnegotiationneeded = async () => {
      try {
        p.making = true;
        await pc.setLocalDescription();
        await signal(id, {
          description: pc.localDescription,
          screenId: screen.current?.id || null,
          cameraId: camera.current?.id || null,
          state: localState(),
        });
      } catch {
        if (current.current && pc.signalingState !== "closed")
          setError(
            "Não foi possível negociar a chamada. Tente desligar e ligar o microfone.",
          );
      } finally {
        p.making = false;
      }
    };
    function update() {
      setRemote((v) => ({
        ...v,
        [id]: routeRemoteMedia(p.streams, p.screenId, p.cameraId, v[id]),
      }));
    }
    p.update = update;
    let disconnectedTimer: ReturnType<typeof setTimeout> | undefined;
    p.dispose = () => {
      clearTimeout(disconnectedTimer);
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onnegotiationneeded = null;
      pc.onconnectionstatechange = null;
      for (const stream of p.streams.values()) {
        stream.removeEventListener("addtrack", update);
        stream.removeEventListener("removetrack", update);
        for (const track of stream.getTracks()) {
          track.onunmute = null;
          track.onmute = null;
          track.onended = null;
        }
      }
      p.streams.clear();
      p.pending.length = 0;
      pc.close();
    };
    pc.ontrack = (e) => {
      const incoming = e.streams[0];
      if (!incoming) return;
      p.streams.set(incoming.id, incoming);
      update();
      e.track.onunmute = update;
      e.track.onmute = update;
      e.track.onended = update;
      incoming.addEventListener("addtrack", update);
      incoming.addEventListener("removetrack", update);
    };
    pc.onconnectionstatechange = () => {
      clearTimeout(disconnectedTimer);
      const reconnect = () => {
        if (current.current && pc.signalingState !== "closed") {
          pc.restartIce();
          setError(
            "Reconectando a mídia. Se persistir, esta rede pode precisar de TURN.",
          );
        }
      };
      if (pc.connectionState === "failed") reconnect();
      else if (pc.connectionState === "disconnected")
        disconnectedTimer = setTimeout(reconnect, 5000);
    };
    void signal(id, { state: localState() });
    return p;
  }
  async function signal(target: string, data: Signal) {
    try {
      await api({
        action: "send",
        kind: "signal",
        target,
        body: JSON.stringify(data),
      });
    } catch {}
  }
  async function receive(id: string, data: Signal) {
    const p = peer(id),
      pc = p.pc;
    try {
      const state = data.state;
      if (state) setMediaStates((v) => ({ ...v, [id]: state }));
      if (data.description) {
        if (
          !current.current ||
          !(await acceptDescription(
            p,
            data.description,
            current.current.id > id,
          ))
        )
          return;
        p.screenId = data.screenId || null;
        p.cameraId = data.cameraId || null;
        p.update?.();
        if (data.description.type === "offer") {
          await pc.setLocalDescription();
          await signal(id, {
            description: pc.localDescription,
            screenId: screen.current?.id || null,
            cameraId: camera.current?.id || null,
            state: localState(),
          });
        }
      } else if (data.candidate && !p.ignore) {
        if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
        else if (p.pending.length < 256) p.pending.push(data.candidate);
      }
    } catch {
      if (!p.ignore && current.current && pc.signalingState !== "closed")
        setError(
          "Não foi possível conectar o áudio de um participante. Tente reativar o microfone.",
        );
    }
  }
  const pollPeer = useEffectEvent((id: string) => peer(id));
  const pollReceive = useEffectEvent((id: string, data: Signal) =>
    receive(id, data),
  );
  const pageExit = useEffectEvent(() => {
    const active = current.current;
    try {
      if (active)
        navigator.sendBeacon(
          "/api/room",
          new Blob([JSON.stringify({ ...active, action: "leave" })], {
            type: "application/json",
          }),
        );
    } finally {
      current.current = null;
      entryGeneration.current++;
      setSession(null);
      setEnded(true);
      cleanup();
    }
  });
  useEffect(() => {
    if (!session) return;
    let stopped = false,
      running = false;
    async function poll() {
      if (running || stopped) return;
      running = true;
      try {
        const d = await api<PollResult>({
          action: "poll",
          after: cursor.current,
        });
        if (stopped) return;
        setMembers((previous) =>
          JSON.stringify(previous) === JSON.stringify(d.members)
            ? previous
            : d.members,
        );
        const ids = new Set(d.members.map((m: Member) => m.id));
        for (const id in pcs.current)
          if (!ids.has(id)) {
            pcs.current[id].dispose();
            delete pcs.current[id];
            setRemote((v) => {
              const n = { ...v };
              delete n[id];
              return n;
            });
            setMediaStates((v) => {
              const n = { ...v };
              delete n[id];
              return n;
            });
            setSpeaking((v) => {
              const n = { ...v };
              delete n[id];
              return n;
            });
            setVolumes((v) => {
              const n = { ...v };
              delete n[id + ":voice"];
              delete n[id + ":screen"];
              return n;
            });
          }
        for (const m of d.members) if (m.id !== session!.id) pollPeer(m.id);
        for (const e of d.events) {
          if (stopped || current.current?.id !== session!.id) return;
          cursor.current = Math.max(cursor.current, e.id);
          if (e.kind === "chat") setMessages((v) => [...v, e].slice(-500));
          else if (ids.has(e.sender) && e.kind === "state") {
            setMediaStates((v) => ({ ...v, [e.sender]: JSON.parse(e.body) }));
          } else if (ids.has(e.sender) && e.sender !== session!.id)
            await pollReceive(e.sender, JSON.parse(e.body));
        }
      } catch (e: unknown) {
        if (stopped) return;
        setError(errorMessage(e));
        if (
          e instanceof ApiError &&
          ["ROOM_CLOSED", "SESSION_EXPIRED"].includes(e.code || "")
        ) {
          current.current = null;
          setSession(null);
          setEnded(true);
          cleanup();
        }
      } finally {
        running = false;
      }
    }
    void poll();
    const t = setInterval(poll, 1500);
    const exit = () => pageExit();
    window.addEventListener("pagehide", exit);
    return () => {
      stopped = true;
      clearInterval(t);
      window.removeEventListener("pagehide", exit);
    };
  }, [session]);
  async function toggleMic() {
    unlockAudio();
    if (settingLock.current) return;
    const operation = ++settingGeneration.current;
    settingLock.current = true;
    setSettingsBusy(true);
    let raw: MediaStream | null = null,
      next: MicrophoneGain | null = null;
    try {
      const existing = audio.current;
      if (
        microphoneGain.current?.raw
          .getAudioTracks()
          .some((t) => t.readyState === "live") &&
        existing?.getAudioTracks().some((t) => t.readyState === "live")
      ) {
        const enable = !existing.getAudioTracks().some((t) => t.enabled);
        microphoneGain.current.setEnabled(enable);
        setMic(enable);
        void publishState();
        return;
      }
      const activeSession = current.current?.id;
      raw = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints(),
      });
      if (
        !activeSession ||
        current.current?.id !== activeSession ||
        !mixer.current
      ) {
        raw.getTracks().forEach((t) => t.stop());
        return;
      }
      next = new MicrophoneGain(mixer.current.context, raw, micLevel.current);
      await replaceOutgoingStream(
        connections(),
        existing,
        next.stream,
        "audio",
      );
      if (current.current?.id !== activeSession) {
        next.close();
        return;
      }
      microphoneGain.current?.close();
      microphoneGain.current = next;
      audio.current = next.stream;
      const processor = next;
      raw.getAudioTracks()[0].onended = () => {
        if (microphoneGain.current === processor) {
          processor.setEnabled(false);
          setMic(false);
          void publishState();
        }
      };
      unlockAudio();
      setMic(true);
      void publishState();
      await refreshDevices();
    } catch {
      if (next && microphoneGain.current !== next) next.close();
      else if (!next) raw?.getTracks().forEach((t) => t.stop());
      setError(
        "Não foi possível abrir o microfone selecionado. Confira o dispositivo e a permissão do navegador.",
      );
    } finally {
      if (settingGeneration.current === operation) {
        settingLock.current = false;
        setSettingsBusy(false);
      }
    }
  }
  async function toggleScreen() {
    if (screenPending.current) return;
    if (screen.current) {
      for (const p of Object.values(pcs.current) as Peer[])
        for (const sender of p.pc.getSenders())
          if (sender.track && screen.current.getTracks().includes(sender.track))
            p.pc.removeTrack(sender);
      screen.current.getTracks().forEach((t) => t.stop());
      screen.current = null;
      setSharing(false);
      void publishState();
      return;
    }
    screenPending.current = true;
    try {
      const activeSession = current.current?.id;
      const s = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      if (!activeSession || current.current?.id !== activeSession) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      screen.current = s;
      for (const p of Object.values(pcs.current) as Peer[])
        s.getTracks().forEach((t) => p.pc.addTrack(t, s));
      setSharing(true);
      void publishState();
      s.getVideoTracks()[0].onended = () => {
        if (screen.current === s) void toggleScreen();
      };
    } catch {
      setError("Compartilhamento cancelado ou indisponível neste navegador.");
    } finally {
      screenPending.current = false;
    }
  }
  function localState() {
    return {
      mic: !!audio.current
        ?.getAudioTracks()
        .some((t) => t.enabled && t.readyState === "live"),
      camera: !!camera.current,
      screen: !!screen.current,
    };
  }
  async function publishState() {
    try {
      await api({
        action: "send",
        kind: "state",
        body: JSON.stringify(localState()),
      });
    } catch {}
  }
  async function toggleCamera() {
    if (settingLock.current) return;
    const operation = ++settingGeneration.current;
    settingLock.current = true;
    setSettingsBusy(true);
    let raw: MediaStream | null = null,
      effect: WebcamEffects | null = null;
    try {
      if (camera.current) {
        for (const peer of Object.values(pcs.current) as Peer[]) {
          if (peer.cameraSender) {
            peer.pc.removeTrack(peer.cameraSender);
            peer.cameraSender = null;
          }
        }
        cameraEffects.current?.close();
        cameraEffects.current = null;
        rawCamera.current?.getTracks().forEach((t) => t.stop());
        rawCamera.current = null;
        camera.current = null;
        setCameraOn(false);
        void publishState();
        return;
      }
      const activeSession = current.current?.id;
      raw = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 960 },
          height: { ideal: 540 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
      if (!activeSession || current.current?.id !== activeSession) {
        raw.getTracks().forEach((t) => t.stop());
        return;
      }
      rawCamera.current = raw;
      if (modeRef.current !== "none")
        effect = await WebcamEffects.create(
          raw,
          modeRef.current,
          backgroundImage.current,
          effectFailed,
        );
      if (current.current?.id !== activeSession) {
        effect?.close();
        raw.getTracks().forEach((t) => t.stop());
        return;
      }
      const output = effect?.stream || raw;
      for (const peer of Object.values(pcs.current) as Peer[])
        output.getTracks().forEach((t) => {
          peer.cameraSender = peer.pc.addTrack(t, output);
        });
      rawCamera.current = raw;
      camera.current = output;
      cameraEffects.current = effect;
      setCameraOn(true);
      void publishState();
      raw.getVideoTracks()[0].onended = () => {
        if (rawCamera.current === raw) void toggleCamera();
      };
    } catch {
      effect?.close();
      raw?.getTracks().forEach((t) => t.stop());
      if (rawCamera.current === raw) rawCamera.current = null;
      setError(
        "Não foi possível iniciar a webcam com a configuração escolhida. Confira as permissões ou selecione Original nas configurações.",
      );
    } finally {
      if (settingGeneration.current === operation) {
        settingLock.current = false;
        setSettingsBusy(false);
      }
    }
  }
  function toggleDeaf() {
    const next = !deafRef.current;
    deafRef.current = next;
    setDeaf(next);
    mixer.current?.setMuted(next);
    if (!next) void mixer.current?.resume();
  }
  function openUserAudio(id: string, event: React.MouseEvent<HTMLElement>) {
    if (id === current.current?.id) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setVolumeMenu({
      id,
      x: Math.max(10, Math.min(rect.left, window.innerWidth - 330)),
      y: Math.max(10, Math.min(rect.bottom + 8, window.innerHeight - 500)),
    });
  }
  useEffect(() => {
    if (!volumeMenu) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVolumeMenu(null);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [volumeMenu]);
  function volumeControl(id: string, kind: "voice" | "screen", label: string) {
    const key = id + ":" + kind,
      value = volumes[key] ?? 100;
    return (
      <label className="volume-control">
        <span>
          {kind === "voice" ? <Mic size={17} /> : <MonitorUp size={17} />}{" "}
          {label}
          <output>{value}%</output>
        </span>
        <VolumeSlider
          label={label}
          value={value}
          onChange={(n) => {
            setVolumes((v) => ({ ...v, [key]: n }));
            mixer.current?.setVolume(key, n);
            unlockAudio();
          }}
        />
        <small className="volume-scale">
          <span>Mudo</span>
          <span>100%</span>
          <span>200%</span>
        </small>
      </label>
    );
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      await api({ action: "send", kind: "chat", body: text.trim() });
      setText("");
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError("Copie o endereço da barra do navegador.");
    }
  }
  const participantState = (id: string) =>
    id === session?.id
      ? localState()
      : mediaStates[id] || { mic: false, camera: false, screen: false };
  const activeRoomMap =
    MAPS.find((map) => map.file === roomMapFile) || mapFor(session?.room || "");
  return !session ? (
    <main className="landing">
      <div className="grid-bg" />
      <header className="landing-header">
        <Link href="/" className="brand">
          <span className="brand-mark">Y</span> Servidor do Yoda
        </Link>
        <span className="live-note">
          <i /> sem cadastro
        </span>
      </header>
      {ended ? (
        <section className="end-card">
          <div className="end-icon">
            <PhoneOff size={32} />
          </div>
          <h1>
            O papo fica.
            <br />
            <em>A sala, não.</em>
          </h1>
          <p>Você saiu da sala. Se era o último, o convite já encerrou.</p>
          <button
            className="primary"
            onClick={() => {
              setEnded(false);
              setLobby(true);
              setError("");
            }}
          >
            Criar uma nova sala <ArrowRight size={19} />
          </button>
        </section>
      ) : (
        <>
          <section className="landing-hero">
            <div className="hero-badge">
              <Timer size={16} /> Salas que somem quando todos saem
            </div>
            <h1>
              Servidor do Yoda.
              <br />
              <em>Abra, mande o link.</em>
            </h1>
            <p>
              Chat, voz, webcam e compartilhamento de tela num só lugar.
              <br />
              Seu grupo conectado. Sem cadastro, sem histórico depois.
            </p>
            <button
              className="primary hero-cta"
              onClick={() => {
                setLobby(true);
                setError("");
              }}
            >
              Entrar na sala <ArrowRight size={20} />
            </button>
            <small>Uma nova sala é criada só para você.</small>
          </section>
          <section className="feature-grid">
            {[
              {
                Icon: MessageSquare,
                title: "Chat",
                description: "Mensagens em tempo real",
              },
              {
                Icon: Mic,
                title: "Voz e câmera",
                description: "Converse cara a cara com o grupo",
              },
              {
                Icon: MonitorUp,
                title: "Tela",
                description: "Compartilhe sua tela e áudio",
              },
              {
                Icon: Link2,
                title: "Link",
                description: "Quem tem o convite, entra",
              },
            ].map(({ Icon, title, description }) => (
              <article key={title}>
                <Icon size={24} />
                <h2>{title}</h2>
                <p>{description}</p>
              </article>
            ))}
          </section>
          <section className="map-pool">
            <div className="map-pool-head">
              <button
                type="button"
                className="map-pool-toggle"
                aria-expanded={mapsOpen}
                aria-controls="active-maps"
                onClick={() => setMapsOpen((open) => !open)}
              >
                <span>Mapas ativos</span>
                <i />
                <ChevronDown size={16} aria-hidden="true" />
              </button>
            </div>
            <div id="active-maps" className="map-grid" hidden={!mapsOpen}>
              {MAPS.map((m) => (
                <article className="map-card" key={m.name}>
                  <NextImage
                    src={"/maps/" + m.file + ".jpg"}
                    alt=""
                    width={640}
                    height={512}
                    loading="lazy"
                  />
                  <span>{m.name}</span>
                  <small>{m.sites}</small>
                </article>
              ))}
            </div>
          </section>
          <footer>
            <span>Feito para o agora.</span>
            <span>Até 8 pessoas · volumes individuais · salas temporárias</span>
          </footer>
        </>
      )}
      {lobby && (
        <Modal
          className="modal-backdrop"
          label="Entrar na sala"
          onClose={closeLobby}
        >
          <form
            className="lobby-card"
            onSubmit={(e) => {
              e.preventDefault();
              void enter();
            }}
          >
            <button
              type="button"
              className="lobby-close"
              aria-label="Fechar"
              onClick={closeLobby}
            >
              <X size={18} />
            </button>
            <span className="brand-mark">Y</span>
            <p>
              Servidor do Yoda{" "}
              {invite ? "· convite para sala" : "· uma nova sala"}
            </p>
            <h2>Como quer ser chamado?</h2>
            <input
              autoFocus
              aria-label="Seu nome"
              placeholder="Seu nome ou nickname"
              maxLength={28}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <small>
              {invite
                ? "Você vai entrar na sala deste convite."
                : "Ao entrar, você cria uma sala exclusiva para seu grupo."}
            </small>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            <button className="primary" disabled={busy || !name.trim()}>
              {busy
                ? "Conectando…"
                : invite
                  ? "Entrar pelo convite"
                  : "Criar e entrar"}
              <ArrowRight size={18} />
            </button>
            <div className="lobby-maps" aria-hidden="true">
              {MAPS.slice(0, 4).map((m) => (
                <NextImage
                  key={m.name}
                  src={"/maps/" + m.file + ".jpg"}
                  alt=""
                  width={640}
                  height={512}
                />
              ))}
            </div>
            <button type="button" className="text-button" onClick={closeLobby}>
              {invite ? "Criar uma sala nova" : "Cancelar"}
            </button>
          </form>
        </Modal>
      )}
    </main>
  ) : (
    <div className="room-app">
      <header className="room-header">
        <div className="room-brand">
          <span className="brand-mark">Y</span>
          <div>
            <strong>
              Servidor do Yoda <span>· #{session.room.slice(0, 8)}</span>
            </strong>
            <small>
              <i /> ativa · encerra quando todos saírem
            </small>
          </div>
          <div className="room-map-picker">
            <button
              type="button"
              className="room-map-tag"
              aria-expanded={roomMapOpen}
              onClick={() => setRoomMapOpen((open) => !open)}
            >
              Mapa · {activeRoomMap.name}
              <ChevronDown size={13} />
            </button>
            {roomMapOpen && (
              <div className="room-map-options">
                {MAPS.map((map) => (
                  <button
                    type="button"
                    key={map.file}
                    className={
                      "room-map-option " +
                      (activeRoomMap.file === map.file ? "selected" : "")
                    }
                    onClick={() => {
                      setRoomMapFile(map.file);
                      setRoomMapOpen(false);
                    }}
                    style={{ backgroundImage: `url(/maps/${map.file}.jpg)` }}
                  >
                    <span>{map.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="header-actions">
          <button
            className="outline mobile-chat"
            onClick={() => setChatOpen((v) => !v)}
            aria-label="Abrir chat"
          >
            <MessageSquare size={17} />
          </button>
          <button className="outline" onClick={copy}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            <span>{copied ? "Link copiado" : "Copiar convite"}</span>
          </button>
        </div>
      </header>
      <div className="room-layout">
        <aside className="channels">
          <div className="channel-label">CANAIS</div>
          <button
            className="channel selected"
            onClick={() => {
              setTab("chat");
              setChatOpen(true);
            }}
          >
            <Hash size={17} /> geral
          </button>
          <div className="channel voice">
            <Volume2 size={17} /> voz <span className="tiny-dot" />
          </div>
          <div className="channel-members">
            {members.map((m) => (
              <div className="channel-member" key={m.id}>
                <button
                  className={
                    "member-name user-audio-name " +
                    (speaking[m.id] ? "is-speaking" : "")
                  }
                  title={
                    m.id === session.id ? "Você" : "Ajustar áudio de " + m.name
                  }
                  onClick={(event) => openUserAudio(m.id, event)}
                >
                  <span className="small-avatar">
                    {m.name[0]?.toUpperCase()}
                  </span>
                  <span>
                    {m.name}
                    {m.id === session.id ? " (você)" : ""}
                  </span>
                  {participantState(m.id).screen && <MonitorUp size={13} />}{" "}
                  {!participantState(m.id).mic && <MicOff size={13} />}
                </button>
              </div>
            ))}
          </div>
          <div className="channel-footer">
            <Users size={15} />
            {members.length}/8 na sala
            <small>Seus volumes afetam só você.</small>
          </div>
        </aside>
        <main className="call-stage">
          <h1 className="sr-only">Sala de comunicação</h1>
          <div
            className="stage-map"
            aria-hidden="true"
            style={{ backgroundImage: `url(/maps/${activeRoomMap.file}.jpg)` }}
          />
          {error && (
            <div className="error" role="alert">
              <span>{error}</span>
              <button onClick={() => setError("")} aria-label="Fechar aviso">
                <X size={15} />
              </button>
            </div>
          )}
          <div className="stage-toolbar">
            <span>
              <Volume2 size={15} /> Lounge de voz
            </span>
            <span>
              <Users size={14} />
              {members.length} online
            </span>
          </div>
          {audioBlocked && (
            <button className="audio-unlock-banner" onClick={unlockAudio}>
              <Headphones size={18} />
              <span>
                <strong>Ativar som da chamada</strong>
                <small>Toque para liberar o áudio neste dispositivo.</small>
              </span>
              <Volume2 size={18} />
            </button>
          )}
          <VoiceActivity
            id={session.id}
            stream={audio.current || undefined}
            context={mixer.current?.context}
            onActivity={onActivity}
            enabled={mic}
          />
          <div className="media-area">
            {sharing && screen.current && (
              <div className="transmission">
                <div className="live-badge">AO VIVO · sua tela</div>
                <Video stream={screen.current} muted label="Sua tela" />
              </div>
            )}
            {Object.entries(remote).map(([id, media]) => (
              <div key={id} className="remote-output">
                <VoiceActivity
                  id={id}
                  stream={media.voice}
                  context={mixer.current?.context}
                  onActivity={onActivity}
                />
                <GainAudio
                  mixer={mixer.current}
                  id={id + ":voice"}
                  stream={media.voice}
                  volume={volumes[id + ":voice"] ?? 100}
                />
                <GainAudio
                  mixer={mixer.current}
                  id={id + ":screen"}
                  stream={media.screen}
                  volume={volumes[id + ":screen"] ?? 100}
                />
                {media.screen && (
                  <div className="transmission">
                    <button
                      className="live-badge user-audio-name"
                      title="Ajustar voz e transmissão"
                      onClick={(event) => openUserAudio(id, event)}
                    >
                      AO VIVO ·{" "}
                      {members.find((m) => m.id === id)?.name || "Participante"}{" "}
                      <Volume2 size={11} />
                    </button>
                    <Video
                      stream={media.screen}
                      muted
                      label={
                        "Tela de " +
                        (members.find((m) => m.id === id)?.name ||
                          "Participante")
                      }
                    />
                    {!media.screen.getAudioTracks().length && (
                      <small className="no-screen-audio">
                        Esta transmissão está sem áudio compartilhado.
                      </small>
                    )}
                  </div>
                )}
              </div>
            ))}
            <div
              className={
                "participants-grid " +
                (sharing || Object.values(remote).some((m) => m.screen)
                  ? "compact"
                  : "")
              }
            >
              {members.map((m, i) => {
                const own = m.id === session.id,
                  camStream = own ? camera.current : remote[m.id]?.camera,
                  state = participantState(m.id);
                return (
                  <article
                    className={
                      "participant-tile " +
                      (camStream ? "has-camera " : "") +
                      (speaking[m.id] ? "is-speaking" : "")
                    }
                    key={m.id}
                  >
                    {camStream ? (
                      <Video
                        stream={camStream}
                        muted
                        mirror={own}
                        label={"Webcam de " + m.name}
                      />
                    ) : (
                      <div className={"tile-avatar color" + i}>
                        {m.name[0]?.toUpperCase()}
                      </div>
                    )}
                    <button
                      className="tile-name user-audio-name"
                      title={own ? "Você" : "Ajustar áudio de " + m.name}
                      onClick={(event) => openUserAudio(m.id, event)}
                    >
                      {speaking[m.id] && (
                        <span className="speaking-dot" aria-label="Falando" />
                      )}
                      {!state.mic && <MicOff size={12} />} {m.name}
                      {own ? " (você)" : ""}
                    </button>
                    <div className="tile-status">
                      {state.camera && <CameraIcon size={13} />}{" "}
                      {state.screen && <MonitorUp size={13} />}
                    </div>
                  </article>
                );
              })}
            </div>
            {members.length === 1 && (
              <div className="waiting">
                <Link2 size={18} />
                <p>Um link, e a galera está aqui.</p>
                <button onClick={copy}>
                  {copied
                    ? "Convite copiado!"
                    : "Copiar convite para chamar amigos"}{" "}
                  <ArrowUpRight size={13} />
                </button>
              </div>
            )}
          </div>
          <div className="control-dock">
            <button
              disabled={settingsBusy}
              className={mic ? "control" : "control off"}
              title={mic ? "Desligar microfone" : "Ligar microfone"}
              aria-label={mic ? "Desligar microfone" : "Ligar microfone"}
              aria-pressed={mic}
              onClick={toggleMic}
            >
              {mic ? <Mic size={20} /> : <MicOff size={20} />}
            </button>
            <button
              className={deaf ? "control off" : "control"}
              title={
                deaf ? "Ativar áudio recebido" : "Silenciar todo áudio recebido"
              }
              aria-label={
                deaf ? "Ativar áudio recebido" : "Silenciar todo áudio recebido"
              }
              aria-pressed={deaf}
              onClick={toggleDeaf}
            >
              {deaf ? <HeadphoneOff size={20} /> : <Headphones size={20} />}
            </button>
            <span className="dock-divider" />
            <button
              disabled={settingsBusy}
              className={cameraOn ? "control active" : "control"}
              title={cameraOn ? "Desligar webcam" : "Ligar webcam"}
              aria-label={cameraOn ? "Desligar webcam" : "Ligar webcam"}
              aria-pressed={cameraOn}
              onClick={toggleCamera}
            >
              {cameraOn ? <CameraIcon size={20} /> : <VideoOff size={20} />}
            </button>
            <button
              className={sharing ? "control active" : "control"}
              title={sharing ? "Parar compartilhamento" : "Compartilhar tela"}
              aria-label={
                sharing ? "Parar compartilhamento" : "Compartilhar tela"
              }
              aria-pressed={sharing}
              onClick={toggleScreen}
            >
              <MonitorUp size={20} />
            </button>
            <button
              className="control settings-trigger"
              title="Configurações de voz e câmera"
              aria-label="Configurações de voz e câmera"
              onClick={() => {
                setSettingsOpen(true);
                void refreshDevices();
              }}
            >
              <Settings2 size={20} />
            </button>
            <span className="dock-divider" />
            <button
              className="control leave"
              title="Sair da sala"
              aria-label="Sair da sala"
              onClick={leave}
            >
              <PhoneOff size={20} />
            </button>
          </div>
          <p className="call-hint">
            {deaf
              ? "Áudio recebido silenciado · seus volumes individuais foram mantidos."
              : "Microfone, áudio, webcam e tela. Você decide como participar."}
          </p>
        </main>
        <section
          aria-label="Chat e participantes"
          className={"chat-panel " + (chatOpen ? "open" : "")}
        >
          <div className="chat-heading">
            <button
              className={tab === "chat" ? "selected" : ""}
              onClick={() => setTab("chat")}
            >
              <Hash size={17} /> geral
            </button>
            <button
              className={tab === "people" ? "selected" : ""}
              onClick={() => setTab("people")}
              title="Participantes"
            >
              <Users size={16} />
              {members.length}
            </button>
            <button
              className="close-chat"
              onClick={() => setChatOpen(false)}
              aria-label="Fechar chat"
            >
              <X size={18} />
            </button>
          </div>
          {tab === "chat" ? (
            <>
              <div className="messages">
                <div className="chat-welcome">
                  <span>
                    <Hash size={23} />
                  </span>
                  <h2>O começo de uma boa conversa.</h2>
                  <p>
                    Bem-vindo ao #geral.
                    <br />
                    Este histórico some quando a sala encerrar.
                  </p>
                </div>
                {messages.map((m) => (
                  <div className="message" key={m.id}>
                    <span className="msg-avatar">
                      {
                        (m.name ||
                          members.find((p) => p.id === m.sender)?.name ||
                          "?")[0]
                      }
                    </span>
                    <div>
                      <strong className={m.sender === session.id ? "mine" : ""}>
                        <button
                          className="chat-author user-audio-name"
                          onClick={(event) => {
                            if (
                              members.some((member) => member.id === m.sender)
                            )
                              openUserAudio(m.sender, event);
                          }}
                        >
                          {m.name ||
                            members.find((p) => p.id === m.sender)?.name ||
                            "Participante"}
                        </button>{" "}
                        <time>
                          {new Date(m.created).toLocaleTimeString("pt-BR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </strong>
                      <p>{m.body}</p>
                    </div>
                  </div>
                ))}
                <div ref={bottom} />
              </div>
              <form onSubmit={send}>
                <input
                  aria-label="Mensagem"
                  placeholder="Conversar em #geral"
                  maxLength={2000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <button aria-label="Enviar mensagem" disabled={!text.trim()}>
                  <Send size={17} />
                </button>
              </form>
              <small className="chat-note">
                <ShieldCheck size={11} /> Acesso à sala apenas por convite
              </small>
            </>
          ) : (
            <div className="member-list">
              {members.map((m) => (
                <div key={m.id}>
                  <button
                    className="member-list-name user-audio-name"
                    onClick={(event) => openUserAudio(m.id, event)}
                  >
                    <span className="tiny-dot" />
                    {m.name}
                    {m.id === session.id ? " (você)" : ""}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      {volumeMenu && members.some((member) => member.id === volumeMenu.id) && (
        <>
          <div
            className="volume-menu-backdrop"
            onClick={() => setVolumeMenu(null)}
          />
          <Modal
            className="user-volume-menu"
            onClose={() => setVolumeMenu(null)}
            label={
              "Áudio de " +
              (members.find((member) => member.id === volumeMenu.id)?.name ||
                "Participante")
            }
            style={{ left: volumeMenu.x, top: volumeMenu.y }}
          >
            <div className="user-volume-heading">
              <span className="volume-profile-avatar">
                {members
                  .find((member) => member.id === volumeMenu.id)
                  ?.name[0]?.toUpperCase()}
              </span>
              <strong>
                {members.find((member) => member.id === volumeMenu.id)?.name}
              </strong>
              <button
                autoFocus
                aria-label="Fechar volumes"
                onClick={() => setVolumeMenu(null)}
              >
                <X size={16} />
              </button>
            </div>
            <p>Áudio individual · só muda para você</p>
            {volumeControl(volumeMenu.id, "voice", "Voz do usuário")}
            {volumeControl(volumeMenu.id, "screen", "Áudio da transmissão")}
            {!remote[volumeMenu.id]?.screen?.getAudioTracks().length && (
              <small className="volume-menu-note">
                O ajuste da transmissão será usado quando ela enviar áudio.
              </small>
            )}
            <button
              className="reset-volumes"
              onClick={() => {
                for (const kind of ["voice", "screen"]) {
                  const key = volumeMenu.id + ":" + kind;
                  setVolumes((previous) => ({ ...previous, [key]: 100 }));
                  mixer.current?.setVolume(key, 100);
                }
              }}
            >
              Restaurar para 100%
            </button>
          </Modal>
        </>
      )}
      {settingsOpen && (
        <MediaSettings
          micVolume={micVolume}
          headphoneVolume={headphoneVolume}
          onMicVolume={changeMicVolume}
          onHeadphoneVolume={changeHeadphoneVolume}
          noiseEnabled={noiseEnabled}
          noiseSupported={noiseSupported}
          onNoise={(enabled) => void changeNoise(enabled)}
          devices={devices}
          micId={selectedMic}
          outputId={selectedOutput}
          outputSupported={!!mixer.current?.supportsOutputSelection}
          mode={backgroundMode}
          stream={camera.current}
          cameraOn={cameraOn}
          busy={settingsBusy}
          speaking={!!speaking[session.id]}
          notice={settingsNotice}
          onInput={(id) => void changeInput(id)}
          onOutput={(id) => void changeOutput(id)}
          onBackground={(mode) => void changeBackground(mode)}
          onImage={(file) => void loadBackgroundImage(file)}
          onMap={(file) => void loadMapBackground(file)}
          cameraMapFile={cameraMapFile}
          onUnlock={() => void unlockDevices()}
          onRefresh={() => void refreshDevices()}
          onTest={() => {
            void mixer.current
              ?.testOutput()
              .catch(() =>
                setSettingsNotice("Não foi possível testar o áudio."),
              );
          }}
          onCamera={() => void toggleCamera()}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
function Video({
  stream,
  muted = false,
  label,
  mirror = false,
}: {
  stream: MediaStream;
  muted?: boolean;
  label: string;
  mirror?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null),
    wrap = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const update = () =>
      setFullscreen(document.fullscreenElement === wrap.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  async function toggleFullscreen() {
    try {
      if (wrap.current) await toggleElementFullscreen(wrap.current);
    } catch {}
  }
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
      void ref.current.play().catch(() => {});
    }
  }, [stream]);
  return (
    <div ref={wrap} className={"video-wrap " + (mirror ? "mirror" : "")}>
      <video aria-label={label} ref={ref} autoPlay playsInline muted={muted} />
      <button
        className="fullscreen"
        title={fullscreen ? "Sair da tela cheia" : "Tela cheia"}
        aria-label={
          (fullscreen ? "Sair da tela cheia: " : "Tela cheia: ") + label
        }
        aria-pressed={fullscreen}
        onClick={() => void toggleFullscreen()}
      >
        {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </button>
    </div>
  );
}
function GainAudio({
  mixer,
  id,
  stream,
  volume,
}: {
  mixer: AudioMixer | null;
  id: string;
  stream?: MediaStream;
  volume: number;
}) {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!mixer || !stream) return;
    mixer.attach(id, stream);
    const update = () => setBlocked(mixer.context.state !== "running");
    update();
    mixer.context.addEventListener("statechange", update);
    return () => {
      mixer.detach(id);
      mixer.context.removeEventListener("statechange", update);
    };
  }, [mixer, id, stream]);
  useEffect(() => {
    mixer?.setVolume(id, volume);
  }, [mixer, id, stream, volume]);
  return blocked && stream?.getAudioTracks().length ? (
    <button
      className="enable-audio"
      onClick={() => {
        void mixer
          ?.resume()
          .then(() => setBlocked(mixer.context.state !== "running"))
          .catch(() => setBlocked(true));
      }}
    >
      <Volume2 size={14} /> Ativar áudio recebido
    </button>
  ) : null;
}

function VoiceActivity({
  id,
  stream,
  context,
  onActivity,
  enabled = true,
}: {
  id: string;
  stream?: MediaStream;
  context?: AudioContext;
  onActivity(id: string, active: boolean): void;
  enabled?: boolean;
}) {
  useEffect(() => {
    if (!stream || !context || !enabled) {
      onActivity(id, false);
      return;
    }
    return watchVoice(context, stream, (active) => onActivity(id, active));
  }, [id, stream, context, onActivity, enabled]);
  return null;
}
