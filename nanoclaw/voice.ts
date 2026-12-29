import { execFile } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const maxAudioBytes = 20 * 1024 * 1024;
const maxDuration = 30 * 60;
const maxPcmBytes = maxDuration * 16000 * 4;

interface Attachment {
  type?: string;
  data?: string;
}

interface PreparedNote {
  content: string | null;
  ask: boolean;
  voiceFailed: boolean;
}

export async function prepareZoyaMessage(raw: string): Promise<PreparedNote> {
  const content = JSON.parse(raw) as { text?: string; attachments?: Attachment[] };
  const audio = content.attachments?.find((attachment) => attachment.type === 'audio');
  const text = content.text?.trim() ?? '';
  // Keep only the note text or transcript. NanoClaw persists this before answering.
  const { attachments, ...message } = content;
  const transcript = audio?.data && audio.data.length <= Math.ceil(maxAudioBytes / 3) * 4
    ? await transcribe(audio.data) : '';
  const voiceFailed = Boolean(audio && !transcript);
  const note = [text, transcript].filter(Boolean).join('\n');
  const askPrefix = /^(?:ask\s*:\s*|(?:a\s+)?question\s+for\s+zoya\b[\s,:.?!-]*)/i;
  const question = !voiceFailed && askPrefix.test(note) ? note.replace(askPrefix, '').trim() : '';
  return {
    content: note ? JSON.stringify({ ...message, text: question || note,
      zoyaStatus: question ? 'question' : transcript ? 'voice' : 'text' }) : null,
    ask: Boolean(question),
    voiceFailed,
  };
}

async function transcribe(base64Audio: string): Promise<string> {
  const directory = path.resolve(process.cwd(), '..', '.zoya-asr');
  let temporary: string | undefined;
  try {
    const [language, ffmpeg] = await Promise.all([
      readFile(path.join(directory, 'language'), 'utf8'),
      readFile(path.join(directory, 'ffmpeg'), 'utf8'),
    ]);
    temporary = await mkdtemp(path.join(os.tmpdir(), 'zoya-voice-'));
    const input = path.join(temporary, 'voice');
    const pcm = path.join(temporary, 'voice.f32');
    await writeFile(input, Buffer.from(base64Audio, 'base64'), { mode: 0o600 });
    await exec(ffmpeg.trim(), ['-nostdin', '-v', 'error', '-i', input,
      '-map', '0:a:0', '-t', String(maxDuration + 1), '-ac', '1', '-ar', '16000', '-f', 'f32le', pcm], { timeout: 30_000 });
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
