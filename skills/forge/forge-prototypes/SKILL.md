---
name: forge-prototypes
description: "Use when uploading, listing, reading, updating, sharing, or deleting interactive HTML screen prototypes in Forge, or when fetching pinned review comments and user text overrides to fold back into the prototype HTML."
license: MIT
metadata:
  author: elmerjacobo97
  version: "1.0.0"
---

# Forge Prototypes (`forge-cli prototype` or MCP)

Prototypes stores self-contained HTML screen prototypes per project in Forge, displayed inside an isolated `sandbox="allow-scripts"` iframe with device frames (`phone` 390×800, `tablet` 820×1080, `desktop` 1280×800), light/dark theme toggle, public read-only links (`/s/proto/[token]`), pinned comments, and separate `data-k` text overrides.

Use the global binary **`forge-cli`** (not Laravel Forge's `forge`):

```bash
npm install -g @codigoconelmer/forge-cli@latest
forge-cli prototype --help
```

Prototypes sync to Supabase `public.prototypes` and `public.prototype_comments`, displayed in `/prototypes` and `/dev-board/[projectId]/prototypes/[prototypeId]`. Auth is per-user; there is no offline mode.

## Transport: CLI or MCP

With the Forge MCP connector, use the `forge_*_prototype` tools. Without it, use `forge-cli prototype`.

MCP `create`/`get`/`update`/`share` and CLI (`--json` `forgeUrl` or `forge:` line) results include the direct Forge URL (`https://forge.elmerjacobo.dev/dev-board/<projectId>/prototypes/<id>`), plus `shareUrl` (`https://forge.elmerjacobo.dev/s/proto/<token>`) when shared. Always show those links to the user.

| Action            | CLI                                                                                       | MCP                               |
| ----------------- | ----------------------------------------------------------------------------------------- | --------------------------------- |
| List (no HTML)    | `prototype list [--project-id <id>] [--status …] [--q …]`                                 | `forge_list_prototypes`           |
| Read (+ download) | `prototype get <id> [--out <file>]`                                                       | `forge_get_prototype`             |
| Create            | `prototype create --project-id <id> --title … --file <path\|-> [--version …]`             | `forge_create_prototype`          |
| Update            | `prototype update <id> [--file <path\|->] [--version …] [--status …] [--clear-overrides]` | `forge_update_prototype`          |
| Delete            | `prototype delete <id>`                                                                   | `forge_delete_prototype`          |
| Share / unshare   | `prototype share <id> --enable \| --disable [--regenerate] [--comments on\|off]`          | `forge_share_prototype`           |
| List comments     | `prototype comments <id> [--status all\|open\|resolved]`                                  | `forge_list_prototype_comments`   |
| Resolve / reopen  | `prototype comments <id> --resolve <cid> \| --reopen <cid>`                               | `forge_resolve_prototype_comment` |

## HTML ↔ Frame contract (`forge-prototype/v1`)

Every prototype is **one self-contained HTML file** (max **512 KB** UTF-8) that renders **only the project's app** — never Forge's chrome, sidebars, or device bezels.

### 1. Required manifest (`#forge-prototype-manifest`)

Include one `<script type="application/json" id="forge-prototype-manifest">` tag inside `<head>`:

```html
<script
  type="application/json"
  id="forge-prototype-manifest"
>
  {
    "contractVersion": 1,
    "defaultTheme": "light",
    "devices": ["phone", "tablet", "desktop"],
    "initial": { "screen": "preview", "state": "errors" },
    "screens": [
      {
        "id": "list",
        "label": "List",
        "states": [{ "id": "default", "label": "Default" }]
      },
      {
        "id": "preview",
        "label": "Preview",
        "states": [
          { "id": "errors", "label": "With errors" },
          { "id": "ready", "label": "All ready" }
        ]
      }
    ],
    "design": {
      "sourcePath": "DESIGN.md",
      "colors": ["#1f4d43", "#eef1ee", "#dfe6e2", "#c80000"],
      "font": "Geist",
      "radius": "7px"
    },
    "editableKeys": ["list.title", "preview.submit"]
  }
</script>
```

Rules validated by `@forge/core`:

- `contractVersion`: must be `1`.
- `defaultTheme`: `"light"` or `"dark"`.
- `devices`: 1–3 unique values from `"phone"`, `"tablet"`, `"desktop"`. Forge only shows the devices you declare.
- `screens`: 1–50 screens with unique lowercase `id` (`/^[a-z0-9][a-z0-9_-]{0,63}$/`), `label` (1–80), and 1–20 unique `states`.
- `initial` (optional): `{ screen, state }` matching an entry in `screens`; defaults to the first screen and state.
- `design` (optional): `{ sourcePath?, colors? (<=12 hex/rgb/hsl/oklch), font?, radius? }`.
- `editableKeys` (optional): list of `data-k` keys if your HTML generates DOM dynamically with JS (static `data-k="..."` attributes are also discovered automatically).

### 2. Editable text attributes (`data-k`)

Mark editable copy with a stable identifier:

```html
<button data-k="preview.submit">Import 120 suppliers</button>
```

Keep keys stable across versions (`screen.element`). If a newer upload removes a key the user edited, Forge preserves the user's text and returns it in `orphanedOverrideKeys` + `warnings` instead of discarding it silently.

### 3. `postMessage` bridge (`channel: "forge-prototype"`, `version: 1`)

Forge runs the HTML inside `<iframe sandbox="allow-scripts">` with a strict CSP:

- Allowed external CSS/fonts: `https://fonts.googleapis.com`, `https://fonts.gstatic.com`, `https://cdn.jsdelivr.net`.
- Blocked: external `<script src>`, `fetch`/`XHR`/`WebSocket` (`connect-src 'none'`), forms, nested iframes, `<base>`, cookies, and parent DOM access.

Minimal bridge snippet to include in your prototype `<script>`:

```html
<script>
  (() => {
    const CHANNEL = "forge-prototype";
    const defaults = new Map();
    let state = {
      screen: "",
      state: "",
      theme: "light",
      mode: "view",
      overrides: {},
      selectedKey: null,
    };

    function applyOverrides() {
      document.querySelectorAll("[data-k]").forEach((el) => {
        const key = el.getAttribute("data-k");
        if (!defaults.has(key)) defaults.set(key, el.textContent ?? "");
        el.textContent = Object.hasOwn(state.overrides, key)
          ? state.overrides[key]
          : defaults.get(key);
        el.classList.toggle("forge-selected", state.mode === "edit" && state.selectedKey === key);
      });
    }

    function render() {
      document.documentElement.dataset.theme = state.theme;
      document.documentElement.dataset.mode = state.mode;
      // Update your screen/state view here using state.screen and state.state, then:
      applyOverrides();
    }

    window.addEventListener("message", (event) => {
      const msg = event.data;
      if (!msg || msg.channel !== CHANNEL || msg.version !== 1 || msg.type !== "forge:state")
        return;
      state = msg.payload;
      render();
    });

    document.addEventListener("click", (event) => {
      if (state.mode !== "edit") return;
      const el = event.target.closest("[data-k]");
      if (!el) return;
      event.preventDefault();
      const key = el.getAttribute("data-k");
      window.parent.postMessage(
        {
          channel: CHANNEL,
          version: 1,
          type: "forge:select-text",
          payload: { key, currentText: el.textContent ?? "", defaultText: defaults.get(key) ?? "" },
        },
        "*",
      );
    });

    window.parent.postMessage(
      {
        channel: CHANNEL,
        version: 1,
        type: "forge:ready",
        payload: {
          keys: [...document.querySelectorAll("[data-k]")].map((el) => el.getAttribute("data-k")),
        },
      },
      "*",
    );
  })();
</script>
```

## Review round-trip workflow (pulling comments & text overrides)

1. Read the prototype and open comments:
   - MCP: `forge_get_prototype({ prototypeId })` + `forge_list_prototype_comments({ prototypeId, status: "open" })`
   - CLI: `forge-cli prototype get <id> --out ./prototype.html --json` + `forge-cli prototype comments <id> --status open --json`
2. Inspect `textOverrides` (keyed by `data-k`) and each open comment (`pinNumber`, `screenId`, `stateId`, `device`, `xPct`, `yPct`, `body`).
3. Fold the requested copy edits and layout/state fixes into the HTML file.
4. Upload the updated HTML with a bumped `version` and pass `expectedUpdatedAt` (from step 1) to avoid overwriting concurrent edits:
   - MCP: `forge_update_prototype({ prototypeId, version: "v0.3", html, textOverrides: {}, expectedUpdatedAt })`
   - CLI: `forge-cli prototype update <id> --file ./prototype.html --version v0.3 --clear-overrides --expected-updated-at <iso> --json`
   - Check `orphanedOverrideKeys` / `warnings` in the response before clearing overrides if you did not fold all of them.
5. Resolve only the comments you actually addressed (`forge_resolve_prototype_comment` / `forge-cli prototype comments <id> --resolve <cid>`).

## Agent checklist

- Always show `forgeUrl` (and `shareUrl` when shared) to the user after create/get/update/share.
- Use **`forge-cli`**, never bare `forge`.
- Never include Forge chrome or device bezels inside the prototype HTML.
- Keep the HTML self-contained, under 512 KB, and compliant with the strict CSP (no external scripts or network calls).
- Never store secrets, tokens, or real customer PII in prototypes.
- Delete only when the user asks.
