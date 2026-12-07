# matterbridge-ecovacs

A [Matterbridge](https://github.com/Luligu/matterbridge) plugin that exposes **Ecovacs Deebot** robot vacuums as native **Matter RVC** devices in Apple Home (and any other Matter-compatible platform) — without Home Assistant.

## Why this plugin?

Ecovacs only added native Matter support to newer flagship models. Older and mid-range models like the **T30 Omni**, T20, X2, T8, T9 etc. have no official Matter update. This plugin fills that gap using the Ecovacs cloud API.

## What you get in Apple Home

| Feature | Details |
|---|---|
| ▶ Start / Stop / Pause / Resume | Full control |
| 🏠 Return to dock | One tap |
| 🧹 Clean mode | Vacuum / Mop / Vacuum+Mop (3 modes) |
| 🗺 Room / zone selection | Select one or more rooms before starting |
| 🔋 Battery level | Real-time percentage |
| 📊 Operational state | Cleaning · Charging · Docked · Returning · Washing mop · Error |
| ⚠️ Error reporting | Stuck · Bin full/missing · Water tank · Mop pad · Wheels jammed · Low battery… |
| 🎙 Siri voice control | "Hey Siri, start Jarvis" |
| ⚙️ Automations and Scenes | Full HomeKit automation support |

## Architecture

```
Ecovacs Cloud (MQTT)
       │
  ecovacs-deebot.js
       │
  matterbridge-ecovacs  (this plugin)
       │
  Matterbridge (childbridge)
       │
  Matter fabric → Apple Home / Google Home / Alexa
```

## Requirements

- [Matterbridge](https://github.com/Luligu/matterbridge) >= 3.7.0
- Node.js >= 22.15 (24 LTS recommended)
- An Ecovacs account (email + password)
- A 950-type Deebot (T8, T9, T10, T20, T30, X1, X2 series and variants)

## Installation

### Via Matterbridge UI (recommended)

1. Open the Matterbridge web interface (`http://your-ip:8283`)
2. Go to **Plugins → Install**
3. Search for `matterbridge-ecovacs` and install
4. Configure with your credentials (see below)
5. Restart Matterbridge

### Via command line

```bash
npm install -g matterbridge-ecovacs
matterbridge --add matterbridge-ecovacs
```

## Childbridge mode required

Apple Home requires each robot vacuum to be its own Matter node. You **must** run Matterbridge in `childbridge` mode:

```bash
matterbridge --childbridge
```

Or set it in the Matterbridge UI under **Settings → Bridge mode**.

## Configuration

| Field | Required | Description | Example |
|---|---|---|---|
| `email` | yes | Ecovacs account email | `you@example.com` |
| `password` | yes | Ecovacs account password | `yourpassword` |
| `countryCode` | yes | Two-letter country code | `IT` `DE` `US` `FR` |
| `verificationCode` | no | Only when the log asks for it: the code e-mailed by Ecovacs to verify this device. Cleared automatically once used | `123456` |
| `authDomain` | no | Leave empty for Ecovacs; use `yeedi.com` for Yeedi devices | |
| `whiteList` | no | Only expose these device nicknames or DIDs | `["T30 Omni"]` |
| `rooms` | no | Auto-populated on first run — edit names and enable/disable rooms | |

### Minimal config example

```json
{
  "name": "Ecovacs",
  "type": "DynamicPlatform",
  "email": "you@example.com",
  "password": "yourpassword",
  "countryCode": "IT"
}
```

### Room configuration

On first startup the plugin auto-discovers all rooms from the robot's map and saves them to the plugin config. You can then rename rooms and enable/disable them via the Matterbridge UI. Changes take effect after restarting Matterbridge.

If you re-map the house (or the map is lost and rebuilt), the room IDs change. The plugin reads the robot map at every start and every 6 hours; when the map changed it rebuilds the room list, saves it to the config and updates Apple Home by itself. A room keeps your custom name and Enabled setting if it has the same name in the Ecovacs app; new rooms get their Ecovacs name. You may need to assign the rooms in the Home app again.

```json
"rooms": [
  { "id": "0", "name": "Living Room", "enabled": true },
  { "id": "1", "name": "Kitchen", "enabled": true },
  { "id": "2", "name": "Bedroom", "enabled": true },
  { "id": "3", "name": "Bathroom", "enabled": false }
]
```

## Adding to Apple Home

1. Open **Apple Home → + → Add Accessory**
2. Scan the QR code shown in the Matterbridge UI, or enter the pairing code manually
3. Accept "Uncertified Accessory" (expected for community plugins)
4. The vacuum appears with the robot vacuum icon

## Country codes

`IT` · `DE` · `FR` · `GB` · `US` · `ES` · `NL` · `BE` · `SE` · `DK` · `NO` · `CH` · `AT` · `PT` · `AU` · `JP` · `CN`

For unlisted countries, try `WW`.

## Supported models

Developed and tested on **Deebot T30 Omni**. Should work with all 950-type protocol models including T8 / T9 / T10 / T20 / T30 series, X1 / X2 series, and any model supported by [ecovacs-deebot.js](https://github.com/mrbungle64/ecovacs-deebot.js).

## Operational states

| Apple Home shows | Meaning |
|---|---|
| Cleaning | Robot is actively cleaning |
| Paused | Cleaning paused |
| Returning | Heading back to the dock |
| Charging | On dock, charging |
| Docked | On dock, idle |
| Cleaning mop | Washing or drying mop pad at station |
| Error | See error details in Apple Home |
| Ready | Stopped / standby |

## Troubleshooting

**Vacuum does not appear in Apple Home**
- Verify Matterbridge is in `childbridge` mode
- Check the Matterbridge logs for authentication errors
- Make sure the country code matches your Ecovacs account region

**Authentication fails**
- Double-check email and password
- For Yeedi devices, set `authDomain` to `yeedi.com`

**Rooms do not appear or are wrong**
- The plugin rebuilds the list by itself when the robot map changes (at start and every 6 hours). To force it, delete the `rooms` array from the plugin config and restart

**State does not update**
- The plugin polls every 5 seconds; state changes from the Ecovacs app may take up to 10 seconds to appear in Apple Home

## Technical notes

- Authentication tokens are cached in `~/.matterbridge/ecovacs-token.json` (mode 600) to avoid rate limiting. The token is renewed automatically about 1 h before it expires (validity ~7 days) without dropping the connection; if the MQTT broker ever rejects it ("Not authorized"), the plugin re-authenticates once, refreshes the cache and reconnects.
- **Device verification.** On the first login from a new device, Ecovacs asks to verify it (the app's "login risk check", required since 2026-11-28). The plugin asks Ecovacs to e-mail a code to your account, and logs: *"Ecovacs requires device verification. A code has been e-mailed to …"*. Enter the code in the plugin settings (**Verification code**) and restart the plugin. The code is valid for 24 hours. On the next start the plugin confirms the code, clears the setting and saves the verified identity in `~/.matterbridge/ecovacs-device-auth.json`; later logins need no code. If the code is wrong or expired, the plugin requests a new one and says so in the log. Accounts in China (`CN`) still use the old login.
- As an alternative, an already verified identity can be stored in `~/.matterbridge/ecovacs-device-auth.json` (`email`, `deviceId`, `uid`, `accessToken`); the plugin then logs in with that identity instead of email/password.
- Robot errors are shown in Apple Home: while an error is active the vacuum reports the Matter `Error` state together with the error type.
- Some warnings are sent by the robot as `Evt` messages, which `ecovacs-deebot` does not decode. Known codes are mapped: `1128` = mop pad missing → "Insert the mop pad" (clears as soon as the pad is reattached, detected through `WaterInfo.mopCount`); `1131` = bumper stuck → Stuck (clears on the next start); `1026` = charging dock not found (clears when the robot is back on the dock). Errors stay visible until resolved; a real cleaning start or `ErrorCode 0` also clears them. Other codes known to ecovacs-deebot are logged by name. Unknown codes are logged as `Unhandled Evt code: N` — please open an issue with the code and what the Ecovacs app showed.
- Built on `ecovacs-deebot` 1.0 (MQTT/JSON).

## License

Apache-2.0

## Credits

Built on [ecovacs-deebot.js](https://github.com/mrbungle64/ecovacs-deebot.js) by mrbungle64 and [Matterbridge](https://github.com/Luligu/matterbridge) by Luligu.
