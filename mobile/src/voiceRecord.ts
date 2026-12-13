import * as FileSystem from "expo-file-system/legacy";

type Recorder = {
  prepareToRecordAsync: () => Promise<unknown>;
  record: () => void;
  stop: () => Promise<unknown>;
  uri: string | null;
};

let active: Recorder | null = null;

export async function startRecording(): Promise<void> {
  const audio = await import("expo-audio");
  const permission = await audio.requestRecordingPermissionsAsync();
  if (!permission.granted) {
    throw new Error("Microphone permission is required.");
  }
  await audio.setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: true,
  });
  if (active) {
    await active.stop().catch(() => undefined);
    active = null;
  }
  const recorder = new audio.AudioModule.AudioRecorder(audio.RecordingPresets.HIGH_QUALITY) as Recorder;
  await recorder.prepareToRecordAsync();
  recorder.record();
  active = recorder;
}

export async function stopRecording(): Promise<{ base64: string; mime: string }> {
  const recorder = active;
  active = null;
  if (!recorder) {
    throw new Error("No recording in progress.");
  }
  await recorder.stop();
  const audio = await import("expo-audio");
  await audio.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  const uri = recorder.uri;
  if (!uri) {
    throw new Error("Could not read that recording.");
  }
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: "base64" });
  const mime = uri.includes(".webm")
    ? "audio/webm"
    : uri.includes(".wav")
      ? "audio/wav"
      : "audio/mp4";
  return { base64, mime };
}

export function discardRecording(): void {
  const recorder = active;
  active = null;
  if (recorder) {
    recorder.stop().catch(() => undefined);
  }
}
