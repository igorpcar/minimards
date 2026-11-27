let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (audioCtx) return audioCtx;

  const Ctx =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  try {
    audioCtx = new Ctx();
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  options: {
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startOffset: number;
    duration: number;
    gain: number;
    lowpassHz?: number;
  },
): void {
  const start = ctx.currentTime + options.startOffset;
  const end = start + options.duration;
  const attackEnd = Math.min(start + 0.008, end - 0.01);

  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = options.type;
  osc.frequency.setValueAtTime(options.startFreq, start);
  if (options.endFreq !== undefined && options.endFreq !== options.startFreq) {
    osc.frequency.exponentialRampToValueAtTime(options.endFreq, end);
  }

  gainNode.gain.setValueAtTime(0.0001, start);
  gainNode.gain.linearRampToValueAtTime(options.gain, attackEnd);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, end);

  let filter: BiquadFilterNode | null = null;
  if (options.lowpassHz) {
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(options.lowpassHz, start);
    osc.connect(filter);
    filter.connect(gainNode);
  } else {
    osc.connect(gainNode);
  }

  gainNode.connect(ctx.destination);

  osc.onended = () => {
    osc.disconnect();
    filter?.disconnect();
    gainNode.disconnect();
  };

  osc.start(start);
  osc.stop(end + 0.01);
}

function scheduleFeedback(ctx: AudioContext, remembered: boolean): void {
  if (remembered) {
    // Dois toques curtos ascendentes (D5 -> A5): limpo, leve e rápido (~165ms)
    playTone(ctx, {
      type: 'sine',
      startFreq: 587.33,
      startOffset: 0,
      duration: 0.07,
      gain: 0.22,
    });
    playTone(ctx, {
      type: 'sine',
      startFreq: 880,
      startOffset: 0.05,
      duration: 0.115,
      gain: 0.26,
    });
  } else {
    // Dois tons descendentes com mais corpo e duração (~280ms): claro e enfático, sem ser estridente
    playTone(ctx, {
      type: 'triangle',
      startFreq: 295,
      endFreq: 270,
      startOffset: 0,
      duration: 0.105,
      gain: 0.28,
      lowpassHz: 950,
    });
    playTone(ctx, {
      type: 'triangle',
      startFreq: 210,
      endFreq: 160,
      startOffset: 0.085,
      duration: 0.195,
      gain: 0.34,
      lowpassHz: 850,
    });
  }
}

function runWithAudioContext(callback: (ctx: AudioContext) => void): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          callback(ctx);
        })
        .catch(() => {});
    } else {
      callback(ctx);
    }
  } catch {
    // Ignora falhas de áudio para nunca interromper o fluxo de treino
  }
}

export function playFeedbackSound(remembered: boolean): void {
  runWithAudioContext((ctx) => scheduleFeedback(ctx, remembered));
}

export function playSessionCompleteSound(): void {
  runWithAudioContext((ctx) => {
    // Arpejo curto e leve em Ré maior (D5 -> F#5 -> A5 -> D6), ~470ms
    const notes = [
      { freq: 587.33, offset: 0, duration: 0.11, gain: 0.2 },
      { freq: 739.99, offset: 0.075, duration: 0.12, gain: 0.22 },
      { freq: 880.0, offset: 0.15, duration: 0.15, gain: 0.24 },
      { freq: 1174.66, offset: 0.225, duration: 0.245, gain: 0.26 },
    ];

    for (const note of notes) {
      playTone(ctx, {
        type: 'sine',
        startFreq: note.freq,
        startOffset: note.offset,
        duration: note.duration,
        gain: note.gain,
      });
    }
  });
}
