export interface AudioOutputDeviceInfo {
  deviceId: string;
  label: string;
}

type SinkCapableMediaElement = HTMLMediaElement & {
  setSinkId?: (sinkId: string) => Promise<void>;
  sinkId?: string;
};

export function isAudioSinkSelectionSupported(): boolean {
  if (typeof HTMLMediaElement === 'undefined') return false;
  return typeof (HTMLMediaElement.prototype as SinkCapableMediaElement).setSinkId === 'function';
}

export async function listAudioOutputDevices(
  requestPermissionIfBlank = false,
): Promise<{ devices: AudioOutputDeviceInfo[]; supported: boolean }> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return { devices: [], supported: false };
  }

  let raw = await navigator.mediaDevices.enumerateDevices();
  let outputs = raw.filter((d) => d.kind === 'audiooutput');

  const allBlankLabels = outputs.length > 0 && outputs.every((d) => !d.label?.trim());
  if (requestPermissionIfBlank && allBlankLabels && navigator.mediaDevices.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      raw = await navigator.mediaDevices.enumerateDevices();
      outputs = raw.filter((d) => d.kind === 'audiooutput');
    } catch {
      // User declined microphone/device-label permission; continue with fallback labels
    }
  }

  const seen = new Set<string>();
  const devices: AudioOutputDeviceInfo[] = [];
  let genericIdx = 1;

  for (const d of outputs) {
    if (!d.deviceId || d.deviceId === 'default' || d.deviceId === 'communications') {
      continue;
    }
    if (seen.has(d.deviceId)) continue;
    seen.add(d.deviceId);
    const label = d.label?.trim() || `Audio Output Device ${genericIdx++}`;
    devices.push({ deviceId: d.deviceId, label });
  }

  return {
    devices,
    supported: isAudioSinkSelectionSupported(),
  };
}

export async function applyAudioSink(
  element: HTMLMediaElement | null,
  deviceId: string | undefined,
): Promise<boolean> {
  if (!element) return false;
  const mediaEl = element as SinkCapableMediaElement;
  if (typeof mediaEl.setSinkId !== 'function') return false;

  const targetId = deviceId && deviceId !== 'default' ? deviceId : '';
  if (mediaEl.sinkId === targetId) return true;

  try {
    await mediaEl.setSinkId(targetId);
    return true;
  } catch {
    // Device may have been unplugged; fall back cleanly to system default
    if (targetId !== '') {
      try {
        await mediaEl.setSinkId('');
      } catch {
        // Ignore fallback failure
      }
    }
    return false;
  }
}

/**
 * Generates a gentle, pleasant 0.55-second C-major chime PCM WAV Blob in memory
 * and plays it through the selected audio output device so sound techs can verify routing.
 */
export async function playAudioRoutingTestChime(deviceId?: string): Promise<void> {
  const sampleRate = 44100;
  const durationSec = 0.55;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const freqs = [523.25, 659.25, 783.99]; // C5 - E5 - G5 triad
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.025);
    const decay = Math.exp(-t * 5.2);
    const env = attack * decay * 0.28;
    let sample = 0;
    for (const f of freqs) {
      sample += Math.sin(2 * Math.PI * f * t);
    }
    const clamped = Math.max(-1, Math.min(1, (sample / freqs.length) * env));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.volume = 0.85;
  await applyAudioSink(audio, deviceId);

  try {
    await audio.play();
    await new Promise<void>((resolve) => {
      audio.onended = () => resolve();
      window.setTimeout(resolve, 900);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
