# Zoya

Zoya is a personal Telegram assistant powered by NanoClaw. It can work through questions, use screenshots with a vision-capable model, and schedule reminders that persist across restarts.

## Run your own copy

1. Clone this repository to a Linux or macOS host with Git and Bash.
2. Run `bash nanoclaw/setup.sh`. The launcher fetches a pinned NanoClaw checkout into `.nanoclaw-runtime/`, installs the project profile, and opens NanoClaw's interactive setup. The setup configures Docker, the model provider, and your Telegram connection.
3. Select Telegram and pair a dedicated bot you created with BotFather in your private chat. Use `Zoya` as the assistant name.
4. Send a test message such as `Remind me tomorrow at 9 AM to review my notes` and confirm your timezone if asked.

Your bot token, credentials, agent memory, and session data live in your local runtime. This checkout uses the default Claude setup. Use a vision-capable model for screenshot workflows.

The shared runtime comes from the public NanoClaw repository under its MIT license. This checkout needs no other project repository.
