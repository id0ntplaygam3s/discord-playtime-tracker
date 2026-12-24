# Troubleshooting

Common failures and how to fix them.

*Applies to: current `main` (post-v1.1.3).*

- **401 login**: verify `ADMIN_USERNAME`/`ADMIN_PASSWORD` and `SECRET_KEY`.
- **No live sessions**: verify bot intents (Server Members + Presence) are enabled and the bot is in your server.
- **Status unavailable**: this is normal if the bot token is not configured. The tracker will still work for manual/historical data.
- **Steam import fails**: verify `STEAM_API_KEY` and profile visibility/identifier.
- **Empty dashboard or "Failed to load dashboard data"**: verify `VITE_GUILD_ID` is the internal DB guild id (query `guilds.id`) and not the Discord server ID. If `VITE_GUILD_ID=0`, the backend auto-resolves to the configured guild.
- **Postgres error `could not determine data type of parameter $4`**: update the backend image to a version that includes typed casts for optional `from/to` filters, then recreate the backend.
- **Bot not connecting**: check logs with `docker compose logs discord-playtime-tracker-backend` for errors. Common causes: invalid token, missing intents, or the bot not being invited to the server.
- **Cannot access dashboard**: ensure you're using the correct port (`WEB_PORT`, default 4091) and that the frontend container is healthy.

## Next

Still stuck? Check [operations](operations.md) for service health commands, or
read the [architecture](architecture.md) page to understand how the containers
fit together.
