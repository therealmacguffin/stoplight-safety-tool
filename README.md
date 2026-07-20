# Stoplight Safety Tool

An anonymous stoplight/X-Card style safety-signaling module for Foundry VTT (v12–v14, ApplicationV2).

## What it does

- Every connected client gets a small draggable widget (bottom-left by default — drag it anywhere via the grip handle).
- The widget has two clearly labeled sections: **Table** (a single larger ring-bordered light showing the highest-priority color anyone has currently selected) and **You** (your own four small buttons: hot pink, green, yellow, red).
- **Hot pink** ("Hell Yeah!") is a bonus, non-safety signal for when a scene is landing especially well. It only shows up on the shared Table light when nobody currently has yellow or red selected — a real safety signal always takes priority and is never hidden behind a celebratory one.
- Click the **Table** light to expand a breakdown panel (who's currently what color) — only shown if the **Visibility** setting allows it.
- The GM gets a reset button that sets everyone back to green (with a confirmation prompt), for use after a break or scene change.

## Installation

1. Copy the `stoplight-safety-tool` folder into your Foundry `Data/modules/` directory (or install via manifest if you host `module.json` somewhere).
2. Enable "Stoplight Safety Tool" in your world's Module Management.

## Finding the Visibility setting

This lives in a different screen than Keybindings. From the sidebar's **Settings** tab (gear icon):

- **Configure Controls** → this is the "Controls Configuration" / keybindings list (search box, entries like "Core Keybindings", "Dice So Nice!", etc.). Stoplight Safety Tool has **no keybindings**, so it will never show up here — this is expected.
- **Configure Settings** → this is the separate dialog with a sidebar list of systems/modules. Search for or scroll to **"Stoplight Safety Tool"** in that list to find the **Visibility** dropdown.

Only a GM or a user with the "Configure Settings" permission can see/change this world-scoped setting — if you're testing as a player account, it won't appear at all.

Visibility choices:
- **Anonymous to everyone** (default): only the Table light is ever shown.
- **GM sees individuals, players see aggregate only**: lets the GM follow up privately after session.
- **Visible to everyone**: not anonymous, functions as a shared status board.

## Changelog

**1.0.3**
- Added a hot pink "Hell Yeah!" button, to the left of green, for flagging that a scene is landing especially well. Ranked above green but below yellow/red in the shared Table light, so it never masks an active safety signal.
- Fixed invalid JSON in `module.json` (a missing comma after `bugs` was breaking module load entirely).

**1.0.2**
- Widget redesigned with labeled "Table" / "You" sections and a divider so the shared aggregate light can't be confused with your own personal selection.
- Table light is now visually distinct: larger, with a solid white ring, versus the smaller personal color buttons.
- Hardened button CSS (explicit dimensions, `appearance: none`, no flex-stretch) so the color buttons render as true circles instead of being stretched into ovals by competing button styles from the system/other modules.

**1.0.1**
- Fixed widget position/layout collision — forced `position: fixed` and explicit inline positioning since frameless (`window.frame: false`) ApplicationV2 windows don't automatically inherit Foundry's normal window-positioning CSS.

## Anonymity caveat

Foundry syncs the full User collection to every connected client (this is required for core features like the player list), so each player's color is technically present in every browser's memory regardless of the Visibility setting. This module enforces anonymity at the UI level — it simply doesn't render individual selections unless the setting allows it. A user who opened the browser console could still find the raw data. There is no way to fully prevent this without a server-side component, which Foundry modules don't have access to. In practice this matches how every other Foundry-based safety-tool module works.

## Files

- `module.json` — manifest
- `scripts/stoplight.js` — widget (ApplicationV2 + HandlebarsApplicationMixin), settings, hooks
- `templates/widget.hbs` — widget markup
- `styles/stoplight.css` — styling
- `lang/en.json` — localization strings
