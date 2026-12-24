/** Мягкий локальный сигнал входящего сообщения на Web Audio (без файлов и сети). */
export function playChime(): void {
  try {
    const AudioCtor = window.AudioContext;
    if (!AudioCtor) return;
    const context = new AudioCtor();
    if (context.state === "suspended") {
      void context.resume();
    }
    const now = context.currentTime + 0.02;
    const tones = [
      { frequency: 880, offset: 0, duration: 0.35, gain: 0.075 },
      { frequency: 1174.66, offset: 0.09, duration: 0.4, gain: 0.065 },
      { frequency: 1318.51, offset: 0.19, duration: 0.55, gain: 0.05 },
    ];
    for (const tone of tones) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(tone.frequency, now + tone.offset);
      gain.gain.setValueAtTime(0.0001, now + tone.offset);
      gain.gain.exponentialRampToValueAtTime(tone.gain, now + tone.offset + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.offset + tone.duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now + tone.offset);
      oscillator.stop(now + tone.offset + tone.duration + 0.03);
    }
    window.setTimeout(() => {
      void context.close().catch(() => undefined);
    }, 1200);
  } catch {
    // Звук — необязательная часть интерфейса; молча игнорируем любые ошибки Web Audio.
  }
}
