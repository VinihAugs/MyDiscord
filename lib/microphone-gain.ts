/** Capture-only graph: it never connects your microphone to the headphone output. */
export class MicrophoneGain {
  readonly stream: MediaStream;
  private source: MediaStreamAudioSourceNode;
  private gain: GainNode;
  private destination: MediaStreamAudioDestinationNode;
  constructor(private context: AudioContext, readonly raw: MediaStream, volume = 100) {
    this.source = context.createMediaStreamSource(raw);
    this.gain = context.createGain();
    this.destination = context.createMediaStreamDestination();
    this.stream = this.destination.stream;
    this.gain.gain.value = this.level(volume);
    this.source.connect(this.gain); this.gain.connect(this.destination);
  }
  private level(volume: number) { return Math.max(0, Math.min(200, Number.isFinite(volume) ? volume : 100)) / 100; }
  setVolume(volume: number) { this.gain.gain.setTargetAtTime(this.level(volume), this.context.currentTime, .015); }
  setEnabled(enabled: boolean) { this.raw.getAudioTracks().forEach(track => track.enabled = enabled); this.stream.getAudioTracks().forEach(track => track.enabled = enabled); }
  close() { this.source.disconnect(); this.gain.disconnect(); this.stream.getTracks().forEach(track => track.stop()); this.raw.getTracks().forEach(track => track.stop()); }
}
