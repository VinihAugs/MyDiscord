/** Local playback only: each input gets its own gain, never edits remote tracks. */
export class AudioMixer {
    private inputs = new Map<string, {
        source: MediaStreamAudioSourceNode;
        gain: GainNode;
        volume: number;
    }>();
    private muted = false;
    private masterVolume = 100;
    constructor(readonly context: AudioContext) { }
    attach(id: string, stream: MediaStream, volume = 100) {
        this.detach(id);
        if (!stream.getAudioTracks().length)
            return;
        const source = this.context.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
        const gain = this.context.createGain();
        gain.gain.value = this.muted ? 0 : this.level(volume) * this.level(this.masterVolume);
        source.connect(gain);
        gain.connect(this.context.destination);
        this.inputs.set(id, { source, gain, volume });
    }
    setVolume(id: string, volume: number) { const input = this.inputs.get(id); if (input) {
        input.volume = volume;
        input.gain.gain.setTargetAtTime(this.muted ? 0 : this.level(volume) * this.level(this.masterVolume), this.context.currentTime, 0.015);
    } }
    setMasterVolume(volume: number) { this.masterVolume = Math.max(0, Math.min(200, Number.isFinite(volume) ? volume : 100)); for (const [id, input] of this.inputs) this.setVolume(id, input.volume); }
    setMuted(muted: boolean) { this.muted = muted; for (const [id, input] of this.inputs)
        this.setVolume(id, input.volume); }
    private level(volume: number) { return Math.max(0, Math.min(200, Number.isFinite(volume) ? volume : 100)) / 100; }
    detach(id: string) { const input = this.inputs.get(id); if (input) {
        input.source.disconnect();
        input.gain.disconnect();
        this.inputs.delete(id);
    } }
    get supportsOutputSelection() { return typeof (this.context as AudioContext & { setSinkId?: (id: string) => Promise<void> }).setSinkId === 'function'; }
    async setOutputDevice(deviceId: string) {
        const context = this.context as AudioContext & { setSinkId?: (id: string) => Promise<void> };
        if (context.setSinkId) await context.setSinkId(deviceId);
        else if (deviceId) throw new Error('A troca de saída não é suportada neste navegador.');
    }
    async testOutput() {
        await this.resume();
        const tone = this.context.createOscillator(), volume = this.context.createGain();
        tone.frequency.value = 440; volume.gain.value = 0;
        volume.gain.linearRampToValueAtTime(0.03 * this.level(this.masterVolume), this.context.currentTime + 0.02);
        volume.gain.linearRampToValueAtTime(0, this.context.currentTime + 0.24);
        tone.connect(volume); volume.connect(this.context.destination);
        tone.onended = () => { tone.disconnect(); volume.disconnect(); };
        tone.start(); tone.stop(this.context.currentTime + 0.25);
    }
    async resume() { await this.context.resume(); }
    close() { for (const id of this.inputs.keys())
        this.detach(id); if (this.context.state !== 'closed') void this.context.close().catch(() => {}); }
}
