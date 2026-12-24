# Bot setup

The tracker observes a Discord bot's `playing` presence events. This page walks
through creating the bot, enabling the right intents, and getting the token and
guild ID for your `.env`. The bot does **not** read messages, DMs, or voice
content.

*Applies to: current `main` (post-v1.1.3).*

## Step 1: Create a Discord application

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications)
2. Click **New Application** and give it a name
3. Navigate to the **Bot** section in the left sidebar

## Step 2: Configure bot intents

Under **Privileged Gateway Intents**, enable:

- **Server Members Intent** - required to sync guild members on startup
- **Presence Intent** - required to observe `playing` presence events

> Without these intents, the bot cannot see what games people are playing.

## Step 3: Get your bot token

1. In the **Bot** section, click **Reset Token** (or **Copy Token** if already set)
2. Save this token securely - it will be used as `DISCORD_BOT_TOKEN` in your `.env` file
3. **Never share your bot token publicly**

## Step 4: Invite the bot to your server

1. Go to **OAuth2 → URL Generator**
2. Select scopes:
   - `bot`
3. Select permissions:
   - `View Channels` (under General Permissions)
4. Copy the generated URL and open it in your browser
5. Select your server and authorize

## Step 5: Get your guild ID

1. In Discord, open **User Settings → Advanced** and enable **Developer Mode**
2. Right-click your server icon
3. Click **Copy Server ID**
4. This is your `DISCORD_GUILD_ID`

## Step 6: App verification URLs (required by Discord)

Discord requires public URLs for Terms of Service and Privacy Policy when
adding a bot to public servers. If your server is private, you can skip this.
Otherwise, host these files publicly (e.g., GitHub Pages) and paste the URLs in:

**OAuth2 → General Information → Terms of Service URL**
**OAuth2 → General Information → Privacy Policy URL**

The files live in this repository:
[TERMS_OF_SERVICE.md](../TERMS_OF_SERVICE.md) and
[PRIVACY_POLICY.md](../PRIVACY_POLICY.md).

## Next

Put the token and guild ID into `.env` per [configuration](configuration.md),
then follow the [quickstart](quickstart.md).
