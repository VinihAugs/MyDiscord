/** Hysteresis avoids flickering on noise and holds the highlight between syllables. */
export class SpeechGate {
  private active = false;
  private loudSince: number | null = null;
  private quietSince: number | null = null;
  update(rms: number, now: number, enabled = true): boolean {
    if (!enabled) { this.active = false; this.loudSince = null; this.quietSince = null; return false; }
    if (rms >= (this.active ? 0.01 : 0.018)) {
      this.quietSince = null;
      this.loudSince ??= now;
      if (now - this.loudSince >= 80) this.active = true;
    } else {
      this.loudSince = null;
      this.quietSince ??= now;
      if (now - this.quietSince >= 300) this.active = false;
    }
    return this.active;
  }
}
export function watchVoice(context: AudioContext, stream: MediaStream, onChange: (speaking: boolean) => void) {
  const tracks = stream.getAudioTracks();
  if (!tracks.length) return () => {};
  const source = context.createMediaStreamSource(new MediaStream(tracks));
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser); // Never connect a local microphone to the speakers.
  const samples = new Float32Array(analyser.fftSize), gate = new SpeechGate();
  let last = false;
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
    const next = gate.update(rms, performance.now(), context.state === 'running' && tracks.some(t => t.enabled && t.readyState === 'live'));
    if (next !== last) { last = next; onChange(next); }
  }, 50);
  return () => { clearInterval(timer); source.disconnect(); analyser.disconnect(); onChange(false); };
}
