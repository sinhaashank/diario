# Zoya

Zoya is a private Telegram journal for thoughts and feelings. Send a text or voice note and go on with your day. Zoya saves the entry quietly so you can read it back or ask about it later.

- A regular message is a journal entry. No LLM call or reply is needed to save it.
- Start a text message with `Ask:` or a voice message with “Question for Zoya” when you want an answer. For example, `Ask: What did I write about feeling overwhelmed last week?`
- Voice notes up to 30 minutes and within Telegram’s bot download limit are transcribed locally and stored as text. If transcription fails, Zoya asks you to resend or type the entry.

## Run your own copy

1. Clone this repository to a Linux or macOS host with Git and Bash.
2. Run `bash nanoclaw/setup.sh`. This prepares the pinned NanoClaw runtime in `.nanoclaw-runtime/` and opens its interactive setup for Docker, model access, and Telegram.
3. Select Telegram and pair a dedicated bot in your private chat. Use `Zoya` as the assistant name.
4. To enable voice notes, install Rust with Cargo, a C compiler, and FFmpeg on the host, then run `bash nanoclaw/enable-voice.sh`. This builds the pinned TinyASR engine and installs an English model in `.zoya-asr/`. For another primary language, run `bash nanoclaw/enable-voice.sh MODEL_PACK LANGUAGE_CODE` with a pack and language from the TinyASR model card. [TinyASR model card](https://huggingface.co/TelegramMessenger/TinyASR)
5. Send a journal entry, then ask for it with `Ask: What did I just write?` Repeat with a short voice note to check your transcription setup.

## Model and data

Qwen3.8 Flash (`qwen/qwen3.8-flash`) is the recommended answer model for an OpenRouter deployment. The existing OpenCode workflow can use `OPENCODE_PROVIDER=openrouter`, `OPENCODE_MODEL=openrouter/qwen/qwen3.8-flash`, and `OPENCODE_BASE_URL=https://openrouter.ai/api/v1` in `.nanoclaw-runtime/.env` with the OpenRouter credential configured in OneCLI. Set `"provider": "opencode"` in the paired agent’s `container.json` and restart the NanoClaw service after changing the provider. The standard installer also supports its default Claude setup. [Qwen3.8 Flash on OpenRouter](https://openrouter.ai/qwen/qwen3.8-flash)

NanoClaw's local session database stores the journal text and transcripts. Back up `.nanoclaw-runtime/data/` to keep them when moving a deployment. Audio is decoded on the host using temporary files. When you ask a question, the configured model provider receives the question and the note excerpts used to answer it.
