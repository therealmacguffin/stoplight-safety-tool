/**
 * Stoplight Safety Tool
 * -----------------------------------------------------------------------
 * Gives every connected client a small draggable widget with four buttons
 * (hot pink / green / yellow / red) for signaling their own comfort level,
 * plus a shared "aggregate" light showing the highest-priority color
 * currently selected by anyone active at the table.
 *
 * Hot pink ("Hell Yeah!") notes:
 * Pink is not a safety-escalation color like yellow/red — it's a positive
 * "this scene is landing great" signal. It ranks above green but below
 * yellow/red in the aggregate (see COLOR_RANK), so the shared light will
 * proudly show pink when the table's vibing and nobody has a concern, but
 * a real yellow/red signal always takes priority and is never masked by it.
 *
 * Design notes / anonymity caveat:
 * Each user's color is stored as a flag on their own User document
 * (`game.user.setFlag`), which every user is natively permitted to write
 * on their own account. Foundry's User collection is synced in full to
 * every connected client (this is required for core features like the
 * player list), so "anonymous" here is enforced at the UI layer, not
 * cryptographically: the module simply chooses not to *display* who
 * picked what unless the GM (or everyone) explicitly enables that in the
 * "Visibility" setting. A technically savvy GM could still find the raw
 * flag data via the console. That limitation is inherent to a
 * server-less module and is called out in the settings hint and README.
 *
 * Positioning notes (v1.0.1+):
 * This widget uses `window.frame: false` + `window.positioned: true` so
 * it renders without normal window chrome but is still moved around via
 * JavaScript (as opposed to `positioned: false`, which is how Foundry's
 * own docked HUD elements like the Hotbar/Players list are pinned to a
 * fixed layout area via CSS only). Because there is no header for the
 * core drag-handling to hook into, position/inline-style handling and
 * drag-to-move are both implemented explicitly below and forced with
 * `!important`-backed CSS as a safety net against layout interference
 * from system-specific UI (custom sidebars/drawers, etc.).
 */

const MODULE_ID = "stoplight-safety-tool";

const COLORS = ["pink", "green", "yellow", "red"];
const COLOR_RANK = { green: 0, pink: 1, yellow: 2, red: 3 };

/** Read a user's current stoplight color, defaulting to green. */
function getUserColor(user) {
  const color = user.getFlag(MODULE_ID, "color");
  return COLORS.includes(color) ? color : "green";
}

/** Compute the highest color among currently-active users. */
function computeAggregate() {
  let aggregate = "green";
  for (const user of game.users.filter((u) => u.active)) {
    const color = getUserColor(user);
    if (COLOR_RANK[color] > COLOR_RANK[aggregate]) aggregate = color;
  }
  return aggregate;
}

/**
 * Compute a sane default screen position for first-ever launch (before
 * the player has dragged the widget anywhere). Anchored near the
 * bottom-left, clear of the hotbar (bottom-center) and most sidebars
 * (right edge), and clamped so it can never land off-screen.
 */
function computeDefaultPosition() {
  const left = 24;
  const top = Math.max(24, (window.innerHeight || 800) - 140);
  return { left, top };
}

class StoplightWidget extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2
) {
  static DEFAULT_OPTIONS = {
    id: "stoplight-widget",
    classes: ["stoplight-module"],
    tag: "div",
    window: {
      frame: false,
      positioned: true
    },
    position: {
      width: "auto",
      height: "auto",
      zIndex: 200
    },
    actions: {
      setColor: StoplightWidget.#onSetColor,
      resetAll: StoplightWidget.#onResetAll,
      toggleBreakdown: StoplightWidget.#onToggleBreakdown
    }
  };

  static PARTS = {
    widget: {
      template: `modules/${MODULE_ID}/templates/widget.hbs`
    }
  };

  /** Whether the per-user breakdown list is currently expanded. */
  #expanded = false;

  /** @override */
  async _prepareContext(_options) {
    const myColor = getUserColor(game.user);
    const mode = game.settings.get(MODULE_ID, "visibilityMode");
    const activeUsers = game.users.filter((u) => u.active);
    const breakdown = activeUsers
      .map((u) => ({ id: u.id, name: u.name, color: getUserColor(u) }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const showBreakdown =
      mode === "all" || (mode === "gm" && game.user.isGM);

    return {
      isGM: game.user.isGM,
      myColor,
      isPink: myColor === "pink",
      isGreen: myColor === "green",
      isYellow: myColor === "yellow",
      isRed: myColor === "red",
      aggregate: computeAggregate(),
      showBreakdown,
      breakdown,
      expanded: this.#expanded
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);

    // Belt-and-suspenders: force this element out of normal document flow
    // and pin it at its known position, regardless of what any
    // system/module-specific CSS on the page might otherwise do to a
    // frameless, unpositioned-by-default element.
    const el = this.element;
    el.style.position = "fixed";
    el.style.zIndex = "200";
    el.style.margin = "0";
    if (!el.style.left) el.style.left = `${this.position.left ?? 24}px`;
    if (!el.style.top) el.style.top = `${this.position.top ?? 24}px`;

    const handle = el.querySelector(".stoplight-drag");
    if (handle && !handle.dataset.stoplightBound) {
      handle.dataset.stoplightBound = "true";
      handle.addEventListener("pointerdown", this.#onDragPointerDown.bind(this));
    }
  }

  #onDragPointerDown(event) {
    // Only left-click / primary touch should initiate a drag.
    if (event.button !== 0) return;
    event.preventDefault();

    const el = this.element;
    const rect = el.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = rect.left;
    const startTop = rect.top;

    const onMove = (moveEvent) => {
      const left = Math.max(0, startLeft + (moveEvent.clientX - startX));
      const top = Math.max(0, startTop + (moveEvent.clientY - startY));
      // Update inline styles directly for immediate, reliable feedback...
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
      // ...and keep the Application's internal position state in sync.
      this.position.left = left;
      this.position.top = top;
    };

    const onUp = async () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      await game.settings.set(MODULE_ID, "widgetPosition", {
        left: this.position.left,
        top: this.position.top
      });
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  static async #onSetColor(_event, target) {
    const color = target.dataset.color;
    if (!COLORS.includes(color)) return;
    await game.user.setFlag(MODULE_ID, "color", color);
    // The updateUser hook (fired for every client) handles re-rendering,
    // but re-render immediately here too for a snappy local response.
    this.render();
  }

  static async #onResetAll(_event, _target) {
    if (!game.user.isGM) return;

    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("STOPLIGHT.ResetConfirmTitle") },
      content: `<p>${game.i18n.localize("STOPLIGHT.ResetConfirmContent")}</p>`,
      rejectClose: false,
      modal: true
    });
    if (!confirmed) return;

    const updates = game.users.map((u) => ({
      _id: u.id,
      [`flags.${MODULE_ID}.color`]: "green"
    }));
    await User.updateDocuments(updates);
    ui.notifications.info(game.i18n.localize("STOPLIGHT.ResetNotification"));
    this.render();
  }

  static #onToggleBreakdown(_event, _target) {
    this.#expanded = !this.#expanded;
    this.render();
  }
}

let widgetApp;

function refreshWidget() {
  if (widgetApp?.rendered) widgetApp.render();
}

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "visibilityMode", {
    name: "STOPLIGHT.SettingVisibilityName",
    hint: "STOPLIGHT.SettingVisibilityHint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      anonymous: "STOPLIGHT.VisibilityAnonymous",
      gm: "STOPLIGHT.VisibilityGM",
      all: "STOPLIGHT.VisibilityAll"
    },
    default: "anonymous",
    onChange: refreshWidget
  });

  // Client-scoped: remembers where each individual player dragged the
  // widget to, so it doesn't reset position every reload. `null` means
  // "never dragged yet" and triggers computeDefaultPosition() on launch.
  game.settings.register(MODULE_ID, "widgetPosition", {
    scope: "client",
    config: false,
    type: Object,
    default: null
  });
});

Hooks.once("ready", () => {
  const saved = game.settings.get(MODULE_ID, "widgetPosition");
  const position =
    saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)
      ? saved
      : computeDefaultPosition();

  widgetApp = new StoplightWidget({ position });
  widgetApp.render(true);

  // Expose for macros / console debugging.
  game.modules.get(MODULE_ID).api = {
    get aggregate() {
      return computeAggregate();
    },
    widget: widgetApp
  };
});

// Any User document update (i.e. someone changed their color flag, or a
// user's active/connection state changed) should refresh every client's
// widget so the aggregate light and breakdown stay current.
Hooks.on("updateUser", refreshWidget);
Hooks.on("userConnected", refreshWidget);
