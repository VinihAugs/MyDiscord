export type BackgroundMode = 'none' | 'blur' | 'solid' | 'image';
const ASSETS = '/segmentation/0.1.1675465747/';
type Results = { image: CanvasImageSource; segmentationMask: CanvasImageSource };
type Segmenter = { initialize(): Promise<void>; send(input: { image: HTMLVideoElement }): Promise<void>; setOptions(options: { modelSelection: number }): void; onResults(callback: (results: Results) => void): void; close(): Promise<void> };
type CameraWindow = Window & { SelfieSegmentation?: new (options: { locateFile: (file: string) => string }) => Segmenter };
let runtimeLoading: Promise<void> | null = null;
function loadRuntime(): Promise<void> {
  if ((window as CameraWindow).SelfieSegmentation) return Promise.resolve();
  if (!runtimeLoading) runtimeLoading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = ASSETS + 'selfie_segmentation.js'; script.async = true;
    const timer = setTimeout(() => { script.remove(); reject(new Error('Tempo esgotado ao carregar o efeito.')); }, 30000);
    script.onload = () => { clearTimeout(timer); resolve(); };
    script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('Não foi possível carregar o efeito.')); };
    document.head.appendChild(script);
  }).catch(error => { runtimeLoading = null; throw error; });
  return runtimeLoading;
}
/** All processing stays on this device; only the composited canvas is sent to peers. */
export class WebcamEffects {
  readonly stream: MediaStream;
  private video: HTMLVideoElement;
  private canvas: HTMLCanvasElement;
  private context: CanvasRenderingContext2D;
  private segmenter: Segmenter;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: Promise<void> = Promise.resolve();
  private mode: BackgroundMode;
  private image?: HTMLImageElement;
  private onError: (error: Error) => void;
  private constructor(video: HTMLVideoElement, segmenter: Segmenter, mode: BackgroundMode, image: HTMLImageElement | undefined, onError: (error: Error) => void) {
    this.video = video; this.segmenter = segmenter; this.mode = mode; this.image = image; this.onError = onError;
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.min(video.videoWidth || 960, 960);
    this.canvas.height = Math.round(this.canvas.width * (video.videoHeight || 540) / (video.videoWidth || 960));
    const context = this.canvas.getContext('2d');
    if (!context || !this.canvas.captureStream) throw new Error('Este navegador não suporta efeitos de webcam.');
    this.context = context;
    // Until segmentation finishes, transmit an opaque frame rather than the room.
    context.fillStyle = '#18232f'; context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.stream = this.canvas.captureStream(24);
    segmenter.onResults(results => this.draw(results));
  }
  static async create(raw: MediaStream, mode: BackgroundMode, image: HTMLImageElement | undefined, onError: (error: Error) => void): Promise<WebcamEffects> {
    await loadRuntime();
    const Constructor = (window as CameraWindow).SelfieSegmentation;
    if (!Constructor) throw new Error('Efeito de webcam indisponível.');
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.srcObject = raw;
    const segmenter = new Constructor({ locateFile: file => ASSETS + file });
    let effect: WebcamEffects | undefined;
    try {
      await video.play();
      segmenter.setOptions({ modelSelection: 1 });
      await segmenter.initialize();
      effect = new WebcamEffects(video, segmenter, mode, image, onError);
      await segmenter.send({ image: video });
      effect.loop(); return effect;
    } catch (error) {
      if (effect) effect.close();
      else { video.pause(); video.srcObject = null; void segmenter.close().catch(() => {}); }
      throw error;
    }
  }
  setBackground(mode: BackgroundMode, image?: HTMLImageElement) { this.mode = mode; this.image = image; }
  private draw({ image, segmentationMask }: Results) {
    if (this.stopped) return;
    const ctx = this.context, w = this.canvas.width, h = this.canvas.height;
    ctx.save(); ctx.clearRect(0, 0, w, h);
    ctx.drawImage(segmentationMask, 0, 0, w, h);
    ctx.globalCompositeOperation = 'source-in'; ctx.drawImage(image, 0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-over';
    if (this.mode === 'blur') {
      ctx.filter = 'blur(18px)'; ctx.drawImage(image, -24, -24, w + 48, h + 48);
    } else if (this.mode === 'image' && this.image) {
      const ratio = Math.max(w / this.image.naturalWidth, h / this.image.naturalHeight);
      const width = this.image.naturalWidth * ratio, height = this.image.naturalHeight * ratio;
      ctx.drawImage(this.image, (w - width) / 2, (h - height) / 2, width, height);
    } else { ctx.fillStyle = '#253548'; ctx.fillRect(0, 0, w, h); }
    ctx.restore();
  }
  private loop() {
    if (this.stopped) return;
    const start = performance.now();
    this.pending = this.segmenter.send({ image: this.video });
    void this.pending.then(() => {
      if (!this.stopped) this.timer = setTimeout(() => this.loop(), Math.max(0, 80 - (performance.now() - start)));
    }).catch(() => { if (!this.stopped) { this.close(); this.onError(new Error('O efeito parou. A imagem foi pausada; escolha Original para voltar sem efeito.')); } });
  }
  close() {
    if (this.stopped) return;
    this.stopped = true; clearTimeout(this.timer);
    this.stream.getTracks().forEach(track => track.stop());
    this.video.pause(); this.video.srcObject = null;
    void this.pending.catch(() => {}).then(() => this.segmenter.close()).catch(() => {});
  }
}
