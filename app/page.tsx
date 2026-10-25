'use client';
import { routeRemoteMedia, type RemoteMedia } from '../lib/media-routing';
import { AudioMixer } from '../lib/audio-mixer';
import { useEffect, useRef, useState } from 'react';
import { AudioLines, ArrowUpRight, Plus, Link2, ShieldCheck, Headphones, Mic, MicOff, MonitorUp, MessageSquare, X, Send, Copy, LogOut, Users, ChevronRight, Radio, Volume2, Video as CameraIcon, VideoOff, HeadphoneOff, PhoneOff, Hash, Timer, ArrowRight, Check, Maximize2 } from 'lucide-react';
type Member = {
    id: string;
    name: string;
};
type Session = {
    room: string;
    id: string;
    token: string;
};
export default function Page() {
    const [name, setName] = useState(''), [invite, setInvite] = useState(''), [session, setSession] = useState<Session | null>(null), [members, setMembers] = useState<Member[]>([]), [messages, setMessages] = useState<any[]>([]), [text, setText] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [mic, setMic] = useState(false), [sharing, setSharing] = useState(false), [copied, setCopied] = useState(false), [remote, setRemote] = useState<Record<string, RemoteMedia>>({}), [tab, setTab] = useState('chat'), [volumes, setVolumes] = useState<Record<string, number>>({}), [cameraOn, setCameraOn] = useState(false), [deaf, setDeaf] = useState(false), [lobby, setLobby] = useState(false), [ended, setEnded] = useState(false), [chatOpen, setChatOpen] = useState(false), [mediaStates, setMediaStates] = useState<Record<string, {
        mic: boolean;
        camera: boolean;
        screen: boolean;
    }>>({});
    const mixer = useRef<AudioMixer | null>(null);
    const camera = useRef<MediaStream | null>(null), deafRef = useRef(false);
    const current = useRef<Session | null>(null), pcs = useRef<Record<string, any>>({}), audio = useRef<MediaStream | null>(null), screen = useRef<MediaStream | null>(null), ice = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]), cursor = useRef(0), bottom = useRef<HTMLDivElement>(null);
    useEffect(() => { const invitation = new URLSearchParams(location.search).get('room') || ''; setInvite(invitation); setLobby(!!invitation); setName(localStorage.getItem('elo-name') || ''); }, []);
    useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
    async function api(body: any, s = current.current) { const r = await fetch('/api/room', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...s, ...body }) }); const d: any = await r.json(); if (!r.ok)
        throw Error(d.error || 'Não foi possível conectar.'); return d; }
    async function enter() { if (!name.trim()) {
        setError('Como podemos te chamar?');
        return;
    } setBusy(true); setError(''); try {
        if (!mixer.current)
            mixer.current = new AudioMixer(new AudioContext());
        void mixer.current.resume();
        const config: any = await fetch('/api/ice').then(r => r.json());
        ice.current = config.iceServers;
        const s = await api({ action: invite ? 'join' : 'create', room: invite, name: name.trim() }, null);
        current.current = s;
        cursor.current = 0;
        setSession(s);
        setLobby(false);
        setEnded(false);
        localStorage.setItem('elo-name', name.trim());
        history.replaceState({}, '', `?room=${s.room}`);
    }
    catch (e: any) {
        setError(e.message);
    }
    finally {
        setBusy(false);
    } }
    function cleanup() { Object.values(pcs.current).forEach((p: any) => p.pc.close()); pcs.current = {}; audio.current?.getTracks().forEach(t => t.stop()); screen.current?.getTracks().forEach(t => t.stop()); camera.current?.getTracks().forEach(t => t.stop()); camera.current = null; setCameraOn(false); setDeaf(false); deafRef.current = false; setMediaStates({}); audio.current = null; screen.current = null; setMic(false); setSharing(false); setRemote({}); setMembers([]); setMessages([]); setVolumes({}); mixer.current?.close(); mixer.current = null; }
    async function leave() { try {
        await api({ action: 'leave' });
    }
    catch { } current.current = null; setSession(null); setEnded(true); cleanup(); setInvite(''); history.replaceState({}, '', '/'); }
    function peer(id: string) {
        if (pcs.current[id])
            return pcs.current[id];
        const pc = new RTCPeerConnection({ iceServers: ice.current });
        const p: any = { pc, making: false, ignore: false, pending: [], streams: new Map<string, MediaStream>(), screenId: null, cameraId: null };
        pcs.current[id] = p;
        for (const s of [audio.current, screen.current, camera.current])
            s?.getTracks().forEach(t => pc.addTrack(t, s));
        pc.onicecandidate = e => { if (e.candidate)
            void signal(id, { candidate: e.candidate.toJSON() }); };
        pc.onnegotiationneeded = async () => { try {
            p.making = true;
            await pc.setLocalDescription();
            await signal(id, { description: pc.localDescription, screenId: screen.current?.id || null, cameraId: camera.current?.id || null, state: localState() });
        }
        catch { }
        finally {
            p.making = false;
        } };
        function update() { const result = routeRemoteMedia(p.streams, p.screenId, p.cameraId); setRemote(v => ({ ...v, [id]: result })); }
        p.update = update;
        pc.ontrack = e => { const incoming = e.streams[0]; if (!incoming)
            return; p.streams.set(incoming.id, incoming); update(); e.track.onended = update; incoming.addEventListener('removetrack', update); };
        pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed')
            setError('Uma conexão de mídia falhou. Esta rede pode exigir um servidor TURN.'); };
        void signal(id, { state: localState() });
        return p;
    }
    async function signal(target: string, data: any) { try {
        await api({ action: 'send', kind: 'signal', target, body: JSON.stringify(data) });
    }
    catch { } }
    async function receive(id: string, data: any) { const p = peer(id), pc = p.pc; try {
        if (data.state)
            setMediaStates(v => ({ ...v, [id]: data.state }));
        if (data.description) {
            p.screenId = data.screenId || null;
            p.cameraId = data.cameraId || null;
            p.update?.();
            const collision = data.description.type === 'offer' && (p.making || pc.signalingState !== 'stable');
            p.ignore = current.current!.id < id && collision;
            if (p.ignore)
                return;
            await pc.setRemoteDescription(data.description);
            for (const c of p.pending)
                await pc.addIceCandidate(c);
            p.pending = [];
            if (data.description.type === 'offer') {
                await pc.setLocalDescription();
                await signal(id, { description: pc.localDescription, screenId: screen.current?.id || null, cameraId: camera.current?.id || null, state: localState() });
            }
        }
        else if (data.candidate && !p.ignore) {
            if (pc.remoteDescription)
                await pc.addIceCandidate(data.candidate);
            else
                p.pending.push(data.candidate);
        }
    }
    catch { } }
    useEffect(() => { if (!session)
        return; let stopped = false, running = false; async function poll() { if (running || stopped)
        return; running = true; try {
        const d = await api({ action: 'poll', after: cursor.current });
        if (stopped)
            return;
        setMembers(d.members);
        const ids = new Set(d.members.map((m: Member) => m.id));
        for (const id in pcs.current)
            if (!ids.has(id)) {
                pcs.current[id].pc.close();
                delete pcs.current[id];
                setRemote(v => { const n = { ...v }; delete n[id]; return n; });
            }
        for (const m of d.members)
            if (m.id !== session!.id)
                peer(m.id);
        for (const e of d.events) {
            cursor.current = Math.max(cursor.current, e.id);
            if (e.kind === 'chat')
                setMessages(v => [...v, e]);
            else if (e.kind === 'state') {
                setMediaStates(v => ({ ...v, [e.sender]: JSON.parse(e.body) }));
            }
            else if (e.sender !== session!.id)
                await receive(e.sender, JSON.parse(e.body));
        }
    }
    catch (e: any) {
        setError(e.message);
        if (/encerrou|expirou/.test(e.message)) {
            current.current = null;
            setSession(null);
            setEnded(true);
            cleanup();
        }
    }
    finally {
        running = false;
    } } void poll(); const t = setInterval(poll, 1500); const exit = () => { if (current.current)
        navigator.sendBeacon('/api/room', new Blob([JSON.stringify({ ...current.current, action: 'leave' })], { type: 'application/json' })); }; window.addEventListener('pagehide', exit); return () => { stopped = true; clearInterval(t); window.removeEventListener('pagehide', exit); }; }, [session]);
    async function toggleMic() { try {
        if (audio.current) {
            audio.current.getAudioTracks().forEach(t => t.enabled = !mic);
            setMic(!mic);
            void publishState();
            return;
        }
        const activeSession = current.current?.id;
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!activeSession || current.current?.id !== activeSession) { s.getTracks().forEach(t => t.stop()); return; }
        audio.current = s;
        for (const p of Object.values(pcs.current) as any[])
            s.getTracks().forEach(t => p.pc.addTrack(t, s));
        setMic(true);
        void publishState();
    }
    catch {
        setError('Permita o acesso ao microfone no navegador.');
    } }
    async function toggleScreen() { if (screen.current) {
        for (const p of Object.values(pcs.current) as any[])
            for (const sender of p.pc.getSenders())
                if (sender.track && screen.current.getTracks().includes(sender.track))
                    p.pc.removeTrack(sender);
        screen.current.getTracks().forEach(t => t.stop());
        screen.current = null;
        setSharing(false);
        void publishState();
        return;
    } try {
        const activeSession = current.current?.id;
        const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        if (!activeSession || current.current?.id !== activeSession) { s.getTracks().forEach(t => t.stop()); return; }
        screen.current = s;
        for (const p of Object.values(pcs.current) as any[])
            s.getTracks().forEach(t => p.pc.addTrack(t, s));
        setSharing(true);
        void publishState();
        s.getVideoTracks()[0].onended = () => { if (screen.current)
            void toggleScreen(); };
    }
    catch {
        setError('Compartilhamento cancelado ou indisponível neste navegador.');
    } }
    function localState() { return { mic: !!audio.current?.getAudioTracks().some(t => t.enabled && t.readyState === 'live'), camera: !!camera.current, screen: !!screen.current }; }
    async function publishState() { try {
        await api({ action: 'send', kind: 'state', body: JSON.stringify(localState()) });
    }
    catch { } }
    async function toggleCamera() { if (camera.current) {
        const stream = camera.current;
        for (const p of Object.values(pcs.current) as any[])
            for (const sender of p.pc.getSenders())
                if (sender.track && stream.getTracks().includes(sender.track))
                    p.pc.removeTrack(sender);
        stream.getTracks().forEach(t => t.stop());
        camera.current = null;
        setCameraOn(false);
        void publishState();
        return;
    } try {
        const activeSession = current.current?.id;
        const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (!activeSession || current.current?.id !== activeSession) { stream.getTracks().forEach(t => t.stop()); return; }
        camera.current = stream;
        for (const p of Object.values(pcs.current) as any[])
            stream.getTracks().forEach(t => p.pc.addTrack(t, stream));
        setCameraOn(true);
        void publishState();
        stream.getVideoTracks()[0].onended = () => { if (camera.current === stream)
            void toggleCamera(); };
    }
    catch {
        setError('Não foi possível acessar a webcam. Confira a permissão e se ela está em uso por outro aplicativo.');
    } }
    function toggleDeaf() { const next = !deafRef.current; deafRef.current = next; setDeaf(next); mixer.current?.setMuted(next); if (!next)
        void mixer.current?.resume(); }
    function volumeControl(id: string, kind: 'voice' | 'screen', label: string) { const key = id + ':' + kind, value = volumes[key] ?? 100; return <label className="volume-control"><span><Volume2 size={13}/>{label}<output>{value}%</output></span><input aria-label={label} type="range" min="0" max="200" step="5" value={value} onChange={e => { const n = Number(e.target.value); setVolumes(v => ({ ...v, [key]: n })); mixer.current?.setVolume(key, n); void mixer.current?.resume(); }}/><small>0 = mudo · 100 = original · 200 = amplificado</small></label>; }
    async function send(e: React.FormEvent) { e.preventDefault(); if (!text.trim())
        return; try {
        await api({ action: 'send', kind: 'chat', body: text.trim() });
        setText('');
    }
    catch (e: any) {
        setError(e.message);
    } }
    async function copy() { try {
        await navigator.clipboard.writeText(location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
    }
    catch {
        setError('Copie o endereço da barra do navegador.');
    } }
    const participantState = (id: string) => id === session?.id ? localState() : mediaStates[id] || { mic: false, camera: false, screen: false };
    return !session ? <main className="landing"><div className="grid-bg"/><header className="landing-header"><a href="/" className="brand"><span className="brand-mark">Y</span> Servidor do Yoda</a><span className="live-note"><i /> sem cadastro</span></header>{ended ? <section className="end-card"><div className="end-icon"><PhoneOff size={32}/></div><h1>O papo fica.<br /><em>A sala, não.</em></h1><p>Você saiu da sala. Se era o último, o convite já encerrou.</p><button className="primary" onClick={() => { setEnded(false); setLobby(true); setError(''); }}>Criar uma nova sala <ArrowRight size={19}/></button></section> : <><section className="landing-hero"><div className="hero-badge"><Timer size={16}/> Salas que somem quando todos saem</div><h1>Servidor do Yoda.<br /><em>Abra, mande o link.</em></h1><p>Chat, voz, webcam e compartilhamento de tela num só lugar.<br />Seu grupo conectado. Sem cadastro, sem histórico depois.</p><button className="primary hero-cta" onClick={() => { setLobby(true); setError(''); }}>Entrar na sala <ArrowRight size={20}/></button><small>Uma nova sala é criada só para você.</small></section><section className="feature-grid">{[{ Icon: MessageSquare, title: 'Chat', description: 'Mensagens em tempo real' }, { Icon: Mic, title: 'Voz e câmera', description: 'Converse cara a cara com o grupo' }, { Icon: MonitorUp, title: 'Tela', description: 'Compartilhe sua tela e áudio' }, { Icon: Link2, title: 'Link', description: 'Quem tem o convite, entra' }].map(({ Icon, title, description }) => <article key={title}><Icon size={24}/><h3>{title}</h3><p>{description}</p></article>)}</section><footer><span>Feito para o agora.</span><span>Até 8 pessoas · volumes individuais · salas temporárias</span></footer></>}{lobby && <div className="modal-backdrop"><form className="lobby-card" onSubmit={e => { e.preventDefault(); void enter(); }}><span className="brand-mark">Y</span><p>Servidor do Yoda {invite ? '· convite para sala' : '· uma nova sala'}</p><h2>Como quer ser chamado?</h2><input autoFocus aria-label="Seu nome" placeholder="Seu nome ou nickname" maxLength={28} value={name} onChange={e => setName(e.target.value)}/><small>{invite ? 'Você vai entrar na sala deste convite.' : 'Ao entrar, você cria uma sala exclusiva para seu grupo.'}</small>{error && <div className="error" role="alert">{error}</div>}<button className="primary" disabled={busy || !name.trim()}>{busy ? 'Conectando…' : invite ? 'Entrar pelo convite' : 'Criar e entrar'}<ArrowRight size={18}/></button><button type="button" className="text-button" onClick={() => { setLobby(false); setInvite(''); setError(''); history.replaceState({}, '', '/'); }}>{invite ? 'Criar uma sala nova' : 'Cancelar'}</button></form></div>}</main> : <div className="room-app"><header className="room-header"><div className="room-brand"><span className="brand-mark">Y</span><div><strong>Servidor do Yoda <span>· #{session.room.slice(0, 8)}</span></strong><small><i /> ativa · encerra quando todos saírem</small></div></div><div className="header-actions"><button className="outline mobile-chat" onClick={() => setChatOpen(v => !v)} aria-label="Abrir chat"><MessageSquare size={17}/></button><button className="outline" onClick={copy}>{copied ? <Check size={15}/> : <Copy size={15}/>}<span>{copied ? 'Link copiado' : 'Copiar convite'}</span></button></div></header><div className="room-layout"><aside className="channels"><div className="channel-label">CANAIS</div><button className="channel selected" onClick={() => { setTab('chat'); setChatOpen(true); }}><Hash size={17}/> geral</button><div className="channel voice"><Volume2 size={17}/> voz <span className="tiny-dot"/></div><div className="channel-members">{members.map(m => <div className="channel-member" key={m.id}><div className="member-name"><span className="small-avatar">{m.name[0]?.toUpperCase()}</span><span>{m.name}{m.id === session.id ? ' (você)' : ''}</span>{participantState(m.id).screen && <MonitorUp size={13}/>} {!participantState(m.id).mic && <MicOff size={13}/>}</div>{m.id !== session.id && volumeControl(m.id, 'voice', `Voz de ${m.name}`)}</div>)}</div><div className="channel-footer"><Users size={15}/>{members.length}/8 na sala<small>Seus volumes afetam só você.</small></div></aside><main className="call-stage">{error && <div className="error" role="alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Fechar aviso"><X size={15}/></button></div>}<div className="stage-toolbar"><span><Volume2 size={15}/> Lounge de voz</span><span><Users size={14}/>{members.length} online</span></div><div className="media-area">{sharing && screen.current && <div className="transmission"><div className="live-badge">AO VIVO · sua tela</div><Video stream={screen.current} muted label="Sua tela"/></div>}{Object.entries(remote).map(([id, media]) => <div key={id} className="remote-output"><GainAudio mixer={mixer.current} id={id + ':voice'} stream={media.voice} volume={volumes[id + ':voice'] ?? 100}/><GainAudio mixer={mixer.current} id={id + ':screen'} stream={media.screen} volume={volumes[id + ':screen'] ?? 100}/>{media.screen && <div className="transmission"><div className="live-badge">AO VIVO · {members.find(m => m.id === id)?.name || 'Participante'}</div><Video stream={media.screen} muted label={'Tela de ' + (members.find(m => m.id === id)?.name || 'Participante')}/>{media.screen.getAudioTracks().length ? volumeControl(id, 'screen', 'Transmissão de ' + (members.find(m => m.id === id)?.name || 'Participante')) : <small className="no-screen-audio">Esta transmissão está sem áudio compartilhado.</small>}</div>}</div>)}<div className={'participants-grid ' + (sharing || Object.values(remote).some(m => m.screen) ? 'compact' : '')}>{members.map((m, i) => { const own = m.id === session.id, camStream = own ? camera.current : remote[m.id]?.camera, state = participantState(m.id); return <article className={'participant-tile ' + (camStream ? 'has-camera' : '')} key={m.id}>{camStream ? <Video stream={camStream} muted mirror={own} label={'Webcam de ' + m.name}/> : <div className={'tile-avatar color' + i}>{m.name[0]?.toUpperCase()}</div>}<span className="tile-name">{!state.mic && <MicOff size={12}/>} {m.name}{own ? ' (você)' : ''}</span><div className="tile-status">{state.camera && <CameraIcon size={13}/>} {state.screen && <MonitorUp size={13}/>}</div>{!own && <details className="tile-volume"><summary><Volume2 size={13}/> Volume</summary>{volumeControl(m.id, 'voice', `Volume da voz de ${m.name}`)}</details>}</article>; })}</div>{members.length === 1 && <div className="waiting"><Link2 size={18}/><p>Um link, e a galera está aqui.</p><button onClick={copy}>{copied ? 'Convite copiado!' : 'Copiar convite para chamar amigos'} <ArrowUpRight size={13}/></button></div>}</div><div className="control-dock"><button className={mic ? 'control' : 'control off'} title={mic ? 'Desligar microfone' : 'Ligar microfone'} aria-label={mic ? 'Desligar microfone' : 'Ligar microfone'} aria-pressed={mic} onClick={toggleMic}>{mic ? <Mic size={20}/> : <MicOff size={20}/>}</button><button className={deaf ? 'control off' : 'control'} title={deaf ? 'Ativar áudio recebido' : 'Silenciar todo áudio recebido'} aria-label={deaf ? 'Ativar áudio recebido' : 'Silenciar todo áudio recebido'} aria-pressed={deaf} onClick={toggleDeaf}>{deaf ? <HeadphoneOff size={20}/> : <Headphones size={20}/>}</button><span className="dock-divider"/><button className={cameraOn ? 'control active' : 'control'} title={cameraOn ? 'Desligar webcam' : 'Ligar webcam'} aria-label={cameraOn ? 'Desligar webcam' : 'Ligar webcam'} aria-pressed={cameraOn} onClick={toggleCamera}>{cameraOn ? <CameraIcon size={20}/> : <VideoOff size={20}/>}</button><button className={sharing ? 'control active' : 'control'} title={sharing ? 'Parar compartilhamento' : 'Compartilhar tela'} aria-label={sharing ? 'Parar compartilhamento' : 'Compartilhar tela'} aria-pressed={sharing} onClick={toggleScreen}><MonitorUp size={20}/></button><span className="dock-divider"/><button className="control leave" title="Sair da sala" aria-label="Sair da sala" onClick={leave}><PhoneOff size={20}/></button></div><p className="call-hint">{deaf ? 'Áudio recebido silenciado · seus volumes individuais foram mantidos.' : 'Microfone, áudio, webcam e tela. Você decide como participar.'}</p></main><section className={'chat-panel ' + (chatOpen ? 'open' : '')}><div className="chat-heading"><button className={tab === 'chat' ? 'selected' : ''} onClick={() => setTab('chat')}><Hash size={17}/> geral</button><button className={tab === 'people' ? 'selected' : ''} onClick={() => setTab('people')} title="Participantes"><Users size={16}/>{members.length}</button><button className="close-chat" onClick={() => setChatOpen(false)} aria-label="Fechar chat"><X size={18}/></button></div>{tab === 'chat' ? <><div className="messages"><div className="chat-welcome"><span><Hash size={23}/></span><h3>O começo de uma boa conversa.</h3><p>Bem-vindo ao #geral.<br />Este histórico some quando a sala encerrar.</p></div>{messages.map(m => <div className="message" key={m.id}><span className="msg-avatar">{(m.name || members.find(p => p.id === m.sender)?.name || '?')[0]}</span><div><strong className={m.sender === session.id ? 'mine' : ''}>{m.name || members.find(p => p.id === m.sender)?.name || 'Participante'} <time>{new Date(m.created).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time></strong><p>{m.body}</p></div></div>)}<div ref={bottom}/></div><form onSubmit={send}><input aria-label="Mensagem" placeholder="Conversar em #geral" maxLength={2000} value={text} onChange={e => setText(e.target.value)}/><button aria-label="Enviar mensagem" disabled={!text.trim()}><Send size={17}/></button></form><small className="chat-note"><ShieldCheck size={11}/> Acesso à sala apenas por convite</small></> : <div className="member-list">{members.map(m => <div key={m.id}><p><span className="tiny-dot"/>{m.name}{m.id === session.id ? ' (você)' : ''}</p>{m.id !== session.id && volumeControl(m.id, 'voice', `Volume de ${m.name}`)}</div>)}</div>}</section></div></div>;
}
function Video({ stream, muted = false, label, mirror = false }: {
    stream: MediaStream;
    muted?: boolean;
    label: string;
    mirror?: boolean;
}) { const ref = useRef<HTMLVideoElement>(null), wrap = useRef<HTMLDivElement>(null); useEffect(() => { if (ref.current) {
    ref.current.srcObject = stream;
    void ref.current.play().catch(() => { });
} }, [stream]); return <div ref={wrap} className={'video-wrap ' + (mirror ? 'mirror' : '')}><video aria-label={label} ref={ref} autoPlay playsInline muted={muted}/><button className="fullscreen" title="Tela cheia" aria-label={'Tela cheia: ' + label} onClick={() => { void wrap.current?.requestFullscreen?.().catch(() => { }); }}><Maximize2 size={16}/></button></div>; }
function GainAudio({ mixer, id, stream, volume }: {
    mixer: AudioMixer | null;
    id: string;
    stream?: MediaStream;
    volume: number;
}) {
    const [blocked, setBlocked] = useState(false);
    useEffect(() => { if (!mixer || !stream)
        return; mixer.attach(id, stream); const update = () => setBlocked(mixer.context.state !== 'running'); update(); mixer.context.addEventListener('statechange', update); return () => { mixer.detach(id); mixer.context.removeEventListener('statechange', update); }; }, [mixer, id, stream]);
    useEffect(() => { mixer?.setVolume(id, volume); }, [mixer, id, stream, volume]);
    return blocked && stream?.getAudioTracks().length ? <button className="enable-audio" onClick={() => void mixer?.resume()}><Volume2 size={14}/> Ativar áudio recebido</button> : null;
}
