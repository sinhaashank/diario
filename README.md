# Diario

Diario is a private Telegram journal for thoughts and feelings. Send a text or voice note naturally. Diario uses your configured LLM to remove filler and repetitions and save a concise entry in your own voice. Ask a question in the same chat whenever you want to revisit your entries.

- Reflections are saved quietly. Diario recognizes questions and journal entries from their wording. If one message contains both, it saves the reflection and answers the question.
- Voice notes up to 30 minutes and within Telegram’s bot download limit are transcribed locally. If transcription fails, Diario asks you to resend or type the entry.
- Repeat delivery and identical cleaned entries on the same day are deduplicated. Repeated observations on different days can carry different meaning and are kept.

## Run your own copy

1. Clone this repository to a Linux or macOS host with Git and Bash.
2. Run `bash nanoclaw/setup.sh`. This prepares the pinned NanoClaw runtime in `.nanoclaw-runtime/` and opens its interactive setup for Docker, model access, and Telegram.
3. Select Telegram and pair a dedicated bot in a private chat. Use `Diario` as the assistant name.
4. For voice notes, install Rust with Cargo, a C compiler, and FFmpeg on the host and run `bash nanoclaw/enable-voice.sh` once. This installs the pinned TinyASR engine and its English model. The previous voice installation is compatible. For another primary language, use `bash nanoclaw/enable-voice.sh MODEL_PACK LANGUAGE_CODE` with a matching pack and language code. [TinyASR model card](https://huggingface.co/TelegramMessenger/TinyASR)
5. Send a reflection and later ask a natural question such as `What did I write about feeling overwhelmed last week?` Repeat with a voice note to check the transcription setup.

## Model and data

Qwen3.8 Flash (`qwen/qwen3.8-flash`) is the recommended model for cleanup and answers. The existing OpenCode workflow can use `OPENCODE_PROVIDER=openrouter`, `OPENCODE_MODEL=openrouter/qwen/qwen3.8-flash`, and `OPENCODE_BASE_URL=https://openrouter.ai/api/v1` in `.nanoclaw-runtime/.env` with the OpenRouter credential configured in OneCLI. Set `"provider": "opencode"` in the paired agent’s `container.json` and restart the NanoClaw service after changing the provider. The standard installer also supports its default Claude setup. [Qwen3.8 Flash on OpenRouter](https://openrouter.ai/qwen/qwen3.8-flash)

The host decodes voice audio in temporary files and sends the resulting text to the configured model for cleanup or answering. The cleaned journal lives in `diario.sqlite` in the agent workspace. NanoClaw also keeps the original incoming text or transcript in its local session history. Back up both `.nanoclaw-runtime/groups/` and `.nanoclaw-runtime/data/` when moving an installation.
