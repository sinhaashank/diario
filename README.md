# Diario

Diario is a self-hosted journal you use through Telegram. Send a thought as text or a voice note. Diario replies with 👍 when it receives your message, saves your reflections, and can answer questions about what you wrote.

## What you need

- **A Telegram bot token.** Open [@BotFather](https://t.me/BotFather), send `/newbot`, and choose a name and username. Save the token BotFather gives you. You'll paste the token into setup and use the bot's `@username` to find its chat. Setup doesn't ask for a separate numeric bot ID. [Telegram's bot setup guide](https://core.telegram.org/bots/tutorial)
- **An LLM.** Choose a model to clean up your notes and answer questions about your journal. It needs tool calling so it can save and search entries. [Browse models on OpenRouter](https://openrouter.ai/models?supported_parameters=tools)
- **A machine with Docker.** Use a Linux server such as a Hetzner VM or your own Linux or macOS computer. You'll need Git, Bash, and Docker with Compose v2. NanoClaw recommends at least 4 GB of RAM.

## How it works

**NanoClaw** connects your Telegram bot to the model and runs the journaling agent in Docker. **OneCLI** is the credential vault NanoClaw sets up. It stores your model key on your host and adds it to the requests that need it. **Diario** supplies the journaling instructions and the tools to save and search entries. **TinyASR** is the optional speech-to-text engine that turns voice notes into text on your host. [OneCLI credential guide](https://onecli.sh/docs/integrations/api-keys) · [TinyASR model card](https://huggingface.co/TelegramMessenger/TinyASR)

## 1. Install and pair Telegram

Clone Diario.

```bash
git clone https://github.com/sinhaashank/diario.git
cd diario
```

Start the setup wizard:

```bash
bash nanoclaw/setup.sh
```

Choose your LLM provider in the wizard. It has presets for Anthropic, OpenRouter, OpenAI, and Google Gemini. For another provider, choose **Other OpenAI-compatible provider** and enter its HTTPS API base URL. Use a tool-calling model and enter its model ID when prompted. The wizard configures the model and stores the key in OneCLI.

Then select **Telegram**, paste your BotFather token, and send the one-time pairing code to your bot in a direct message.

NanoClaw keeps your Telegram token and journal files in the ignored `.nanoclaw-runtime/` directory.

## 2. Test your bot

Send `Test: anything` to your bot and wait for a 👍 reply. Messages that start with `Test:` are skipped when saving journal entries.

## 3. Enable voice notes (optional)

Text entries work immediately after setup. For voice notes, Diario ships an installer for **TinyASR**, a speech-to-text model that runs locally and needs no transcription API key. FFmpeg decodes the Telegram audio and TinyASR transcribes it. The AI model receives the resulting text for journal cleanup.

Install Rust with Cargo, a C compiler, and FFmpeg on the machine running Diario. From the Diario checkout, run:

```bash
bash nanoclaw/enable-voice.sh
```

The installer builds TinyASR, downloads its model pack, and defaults to English. For another supported language, pass the matching model pack and language code with `bash nanoclaw/enable-voice.sh MODEL_PACK LANGUAGE_CODE`. TinyASR is the transcription engine wired into this setup. Using another engine requires adapting Diario's transcription integration. [TinyASR model card and languages](https://huggingface.co/TelegramMessenger/TinyASR)

Record a voice note beginning with “Test,” such as “Test, the microphone is working.” Wait for a 👍 reply. Diario skips saving voice notes whose transcript starts with “Test.” Diario accepts voice notes up to 30 minutes within Telegram's bot download limit. If transcription fails, resend the note or type it instead.

## Troubleshooting

From `.nanoclaw-runtime/`, run `pnpm exec tsx setup/index.ts --step verify` to check the service and channel configuration. Setup details are in `logs/setup.log` and `logs/setup-steps/`. If the bot pairs and then fails to answer a question, check `logs/nanoclaw.error.log` for model or container errors. Keep these logs private.

## Credits

Diario builds on NanoClaw and uses TinyASR for optional voice transcription. The NanoClaw license notice is in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
