import { execFile } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const maxAudioBytes = 20 * 1024 * 1024;
const maxDuration = 30 * 60;
// Give TinyASR's voice activity detector room to catch the first word.
const leadInMs = 700;
const maxPcmBytes = (maxDuration + leadInMs / 1000) * 16000 * 4;

interface Attachment {
  type?: string;
  data?: string;
}

interface PreparedNote {
  content: string | null;
  voiceFailed: boolean;
}

export async function prepareDiarioMessage(
  raw: string,
  onReceived?: () => void,
): Promise<PreparedNote> {
  const content = JSON.parse(raw) as { text?: string; attachments?: Attachment[] };
  const audio = content.attachments?.find((attachment) => attachment.type === 'audio');
  const text = content.text?.trim() ?? '';
  if (text || audio) onReceived?.();
  if (/^test\s*:/i.test(text)) return { content: null, voiceFailed: false };

  const transcript = audio?.data && audio.data.length <= Math.ceil(maxAudioBytes / 3) * 4
    ? await transcribe(audio.data) : '';
  if (/^test\b/i.test(transcript)) return { content: null, voiceFailed: false };

  // Keep only the note text or transcript. NanoClaw persists this before answering.
  const { attachments, ...message } = content;
  const voiceFailed = Boolean(audio && !transcript);
  const note = [text, transcript].filter(Boolean).join('\n');
  return {
    content: note ? JSON.stringify({ ...message, text: note, diarioSource: transcript ? 'voice' : 'text' }) : null,
    voiceFailed,
  };
}

async function transcribe(base64Audio: string): Promise<string> {
  const hostProject = path.resolve(process.cwd(), '..');
  const installed = path.join(hostProject, '.diario-asr');
  const directory = existsSync(installed) ? installed : path.join(hostProject, '.zoya-asr');
  let temporary: string | undefined;
  try {
    const [language, ffmpeg] = await Promise.all([
      readFile(path.join(directory, 'language'), 'utf8'),
      readFile(path.join(directory, 'ffmpeg'), 'utf8'),
    ]);
    temporary = await mkdtemp(path.join(os.tmpdir(), 'diario-voice-'));
    const input = path.join(temporary, 'voice');
    const pcm = path.join(temporary, 'voice.f32');
    await writeFile(input, Buffer.from(base64Audio, 'base64'), { mode: 0o600 });
    await exec(ffmpeg.trim(), ['-nostdin', '-v', 'error', '-i', input,
      '-map', '0:a:0', '-af', `adelay=${leadInMs}:all=1`, '-t', String(maxDuration + 1),
      '-ac', '1', '-ar', '16000', '-f', 'f32le', pcm], { timeout: 30_000 });
    const { size } = await stat(pcm);
    if (!size || size > maxPcmBytes) throw new Error('Voice note exceeds the supported duration.');
    const transcript = await new Promise<string>((resolve, reject) => {
      const process = execFile(path.join(directory, 'transcribe'), [path.join(directory, 'asr.tzf'),
        path.join(directory, 'vad.onnx'), language.trim()], { timeout: 300_000 }, (error, output) => {
        if (error) reject(error);
        else resolve(output);
      });
      const source = createReadStream(pcm);
      source.on('error', reject);
      process.on('exit', () => source.destroy());
      if (process.stdin) {
        process.stdin.on('error', reject);
        source.pipe(process.stdin);
      }
    });
    const words = transcript.trim().split('\n').filter(Boolean).flatMap((line) =>
      (JSON.parse(line) as Array<{ text: string }>).map((word) => word.text));
    return words.join(' ').trim();
  } catch {
    // The caller tells the user to retry. Avoid logging private audio or model output.
  } finally {
    if (temporary) await rm(temporary, { recursive: true, force: true });
  }
  return '';
}
