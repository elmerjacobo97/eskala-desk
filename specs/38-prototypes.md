# SPEC 38 — Prototypes: visor aislado, revisión compartida y edición de textos

> **Estado:** Aprobada
> **Depende de:** SPEC 04 — Proyectos del Dev Board · SPEC 18 — Servidor MCP remoto · SPEC 34 — Docs & Specs · SPEC 37 — Docs compartidos
> **Fecha:** 2026-12-29
> **Objetivo:** Guardar, inspeccionar, comentar, editar textos y compartir prototipos HTML autocontenidos por proyecto dentro de Forge (marco aislado del contenido vía `iframe`), con paridad completa en Web, `@forge/core`, MCP, CLI (`forge-cli`), skill y documentación en cada fase.

---

## Alcance

**Incluye (en 3 fases incrementales):**

- **Contrato HTML ↔ Marco (`forge-prototype/v1`):**
  - Cada prototipo es un solo archivo HTML autocontenido que dibuja únicamente la app del proyecto (sin controles de Forge).
  - Manifiesto JSON embebido (`<script type="application/json" id="forge-prototype-manifest">`) validado con Zod en `@forge/core`.
  - Protocolo `postMessage` versionado y estricto (el marco envía pantalla, estado, tema, modo y textos editados; el HTML avisa `ready` y selección de texto `[data-k]`).
- **Fase 1 — Guardar y ver:**
  - Tabla `public.prototypes` en Supabase (RLS por dueño, trigger `updated_at`, `prevent_user_id_change`, realtime privado y límite de tamaño 512 KB en BD).
  - Lógica compartida en `packages/forge-core` (esquemas Zod, parser de manifiesto, inyección/saneado de CSP, servicio `createPrototypesService` y generadores de enlaces).
  - Galería de prototipos en `/prototypes` y `/dev-board/[projectId]/prototypes` (título, versión, estado, número de pantallas, comentarios abiertos y estado vacío) + visor aislado con `iframe` en `/dev-board/[projectId]/prototypes/[prototypeId]`.
  - Dispositivos (`phone` 390×800, `tablet` 820×1080, `desktop` 1280×800 — mostrando solo los declarados por el prototipo), escalado automático con medidas y porcentaje, botón de tema claro/oscuro propio del prototipo, vista **All screens** con carga diferida (`IntersectionObserver`) y estado completo en URL (`screen`, `state`, `device`, `view`, `theme`, `mode`).
  - Paridad en Fase 1: MCP (`forge_list_prototypes`, `forge_get_prototype`, `forge_create_prototype`, `forge_update_prototype`, `forge_delete_prototype`), CLI (`forge-cli prototype list|get|create|update|delete` con lectura/escritura de archivos HTML), skill nueva `skills/forge/forge-prototypes/SKILL.md` y documentación.
- **Fase 2 — Compartir y comentar:**
  - Columnas de compartición en `public.prototypes` (`share_token`, `shared_at`, `comments_enabled`) y tabla `public.prototype_comments` (con número de pin secuencial `pin_number`, `screen_id`, `state_id`, `device`, `x_pct`, `y_pct`, `resolved_at`) + RPCs `SECURITY DEFINER` (`get_shared_prototype`, `add_shared_prototype_comment`).
  - Enlace público de solo lectura `/s/proto/[token]` (activar, desactivar, regenerar y apagar comentarios públicos).
  - Modo **Comment** con capa superpuesta sobre el `iframe` para colocar pines numerados en porcentaje, panel de comentarios con salto a pantalla/estado/dispositivo y acciones de resolver, reabrir y borrar.
  - Paridad en Fase 2: MCP (`forge_share_prototype`, `forge_list_prototype_comments`, `forge_resolve_prototype_comment`), CLI (`forge-cli prototype share|comments`), actualización de skill y documentación.
- **Fase 3 — Editar textos:**
  - Columna `text_overrides JSONB` en `public.prototypes` (actualizando `get_shared_prototype` para mostrar los textos corregidos a revisores).
  - Modo **Edit text**: clic en `[data-k]` dentro del `iframe` → edición en panel derecho con vista previa en vivo, guardado aparte del HTML original y deshacer individual o total.
  - Detección de claves huérfanas (`orphanedOverrideKeys`) cuando el agente sube una versión nueva del HTML sin perder cambios en silencio.
  - Detección de conflictos de edición (`expectedUpdatedAt` + alerta **Keep mine / Load latest**, mismo patrón que Docs).
  - Paridad en Fase 3: `forge_get_prototype` / `forge_update_prototype` y `forge-cli prototype get|update` exponen `textOverrides`, advertencias de claves huérfanas y limpieza controlada; actualización de skill y documentación.

**Fuera de alcance:**

- Dibujar, arrastrar, mover o redimensionar elementos dentro del prototipo (no es un editor tipo Figma).
- Edición colaborativa simultánea entre varias personas.
- Generación de prototipos con IA dentro de la web de Forge (flujo MCP/CLI-first).
- Importar desde Figma o exportar prototipos a código de producción.
- Modificar la skill externa `spec-design` (vive en otro repo; aquí solo se documenta el contrato `forge-prototype/v1`).
- Enlaces automáticos de prototipos a tickets o docs específicos (`Linked to` del mock queda para una spec futura si se necesita).
- Historial de versiones / diffs de HTML en base de datos.
- Incluir prototipos dentro del enlace compartido de proyecto `/s/p/[token]` (no se cambia el comportamiento actual de Docs ni de sus enlaces públicos).

---

## Decisiones de diseño

1. **Tabla propia (`public.prototypes`) vs tipo nuevo en `public.notes` → Recomendación: Sí, tabla propia (`public.prototypes` + `public.prototype_comments`).**
   Un prototipo almacena HTML autocontenido (hasta 512 KB), manifiesto estructurado, `project_id` obligatorio, `text_overrides` por clave y comentarios con coordenadas `(screen_id, state_id, device, x_pct, y_pct)`. Separarlo evita contaminar búsqueda, índices y realtime de `notes` y garantiza cero impacto en Docs.
2. **HTML en columna `TEXT` de Postgres vs Supabase Storage → Recomendación: Columna `html TEXT` en Postgres con límite de 512 KB.**
   Postgres comprime automáticamente valores >2 KB en TOAST y las listas omiten `html` (proyección resumen, igual que `notes` omite `content`). Da atomicidad con el manifiesto y `updated_at`, RLS estándar sin buckets ni URLs firmadas, RPC público directo y compatibilidad sin fricción con el Worker de MCP.
3. **Ubicación en navegación: solo por proyecto vs también menú principal → Recomendación: Ambos (`/prototypes` en el sidebar principal + `/dev-board/[projectId]/prototypes` en cada proyecto).**
   Replica exactamente el patrón de Docs y el mock de referencia: `/prototypes` sirve de índice global con filtro por proyecto/estado y acceso rápido desde Command Palette, mientras `/dev-board/[projectId]/prototypes` vive junto a `Board`, `Docs` y `Analytics`. Todo prototipo pertenece siempre a un proyecto (`project_id NOT NULL`).
4. **Historial de versiones vs solo la última → Recomendación: Solo la última versión (con etiqueta editable `version` tipo `v0.2` y `updated_at` para conflictos).**
   El código fuente del prototipo ya puede versionarse en git en el repo del proyecto; guardar snapshots en Postgres multiplicaría almacenamiento y complejidad sin resolver el ciclo de revisión. Al subir una versión nueva, `text_overrides` se preserva y se avisa qué claves ya no aplican.
5. **Paridad de CLI desde Fase 1 (definido por ajuste del usuario) → Sí, obligatorio en cada fase.**
   Ninguna fase se da por cerrada hasta que `@forge/core`, Web, MCP (`forge_*_prototype`), CLI (`forge-cli prototype`), la skill `skills/forge/forge-prototypes/SKILL.md`, la documentación y las pruebas de los 4 paquetes estén alineados.

### Hallazgos y ajustes frente al código actual del repo

- **`Dialog` en lugar de `AlertDialog`:** `apps/web/src/components/ui/` no incluye `alert-dialog.tsx`; Forge usa `dialog.tsx` con `disablePointerDismissal` (como en `delete-note-dialog.tsx`). Se reutiliza `Dialog` sin agregar dependencias ni componentes innecesarios.
- **Variante `base-vega` (Base UI) y `react-resizable-panels` v4:**
  - Los triggers (`PopoverTrigger`, `DropdownMenuTrigger`, `TooltipTrigger`, `SheetTrigger`) usan la prop `render`, nunca `asChild`.
  - `ToggleGroup` (`@base-ui/react/toggle-group`) trabaja con `value: string[]` y estado activo `aria-pressed` (ver uso en `doc-workspace.tsx`).
  - `ResizablePanelGroup` (`react-resizable-panels` v4) usa `orientation="horizontal"` (no `direction`), y `defaultSize` numérico se interpreta en píxeles (`"18%"` para porcentajes).
- **Íconos:** aunque `components.json` declara `"tabler"`, toda la aplicación usa `@hugeicons/react` + `@hugeicons/core-free-icons`. Prototypes seguirá el código (Hugeicons).
- **Navegación de proyectos (`project-navigation.ts`):** hoy `findProjectByPath`, `ProjectHeader` y `HeaderBreadcrumb` comparan `section.path === path`. Para soportar `/dev-board/[projectId]/prototypes/[prototypeId]`, se ajustará el emparejamiento de secciones no-home a prefijo (`path === section.path || path.startsWith(\`${section.path}/\`)`), manteniendo exactitud para el home `/dev-board/[projectId]`.
- **Ruta pública compartida:** `/s/[token]` pertenece a Docs y `/s/p/[token]` a proyectos compartidos. Prototypes usará `/s/proto/[token]` (segmento estático bajo `/s/`, ya público en `src/proxy.ts` y cubierto por `app/s/loading.tsx` y `app/s/not-found.tsx`, sin interferir con Docs ni con tokens hex de 32–64 caracteres).
- **Botón "New prototype" en web:** el flujo principal es MCP/CLI (el agente genera y sube el HTML), pero la galería web incluirá un diálogo sencillo **Upload prototype** (proyecto, título, versión, archivo `.html`) que usa la misma validación de `@forge/core` para pruebas y cargas manuales rápidas.

---

## Separación marco / contenido y contrato `forge-prototype/v1`

### Principio de aislamiento

- El **marco** es de Forge: usa únicamente tokens CSS de `apps/web/src/index.css` y componentes shadcn de `apps/web/src/components/ui/`.
- El **contenido** es la app del proyecto (colores, tipografías, navegación, layout propios), renderizado dentro de un `<iframe sandbox="allow-scripts" srcDoc={preparedHtml}>`.
- Los estilos y scripts del prototipo nunca alcanzan al DOM de Forge, ni los estilos de Forge afectan al prototipo.

### Manifiesto embebido en el HTML

Todo archivo HTML subido debe incluir un bloque `<script type="application/json" id="forge-prototype-manifest">` con este esquema (validado con Zod en `packages/forge-core/src/prototype-manifest.ts`):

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

Reglas de validación del manifiesto (errores claros con campo y corrección sugerida):

- `contractVersion`: literal `1`.
- `defaultTheme`: `"light" | "dark"`.
- `devices`: arreglo no vacío sin duplicados de `"phone" | "tablet" | "desktop"` (1 a 3).
- `screens`: arreglo no vacío (1 a 50), cada pantalla con `id` único (`/^[a-z0-9][a-z0-9_-]{0,63}$/`), `label` (1–80 chars) y `states` no vacío (1 a 20 estados con `id` único en la pantalla y `label` 1–80 chars).
- `initial` (opcional): `{ screen, state }`; si viene, debe existir dentro de `screens`; si se omite, toma `screens[0].id` y `screens[0].states[0].id`.
- `design` (opcional): `{ sourcePath?: string (≤200), colors?: string[] (≤12 colores CSS/hex válidos), font?: string (≤120), radius?: string (≤40) }`.
- `editableKeys` (opcional): arreglo de claves estables (`/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,99}$/`, ≤500). Complementa los atributos `data-k="..."` encontrados estáticamente en el HTML (útil cuando el prototipo arma sus vistas con helpers JS).

### Protocolo `postMessage` (`channel: "forge-prototype"`, `version: 1`)

Todos los mensajes pasan por esquemas Zod en `@forge/core`. El origen del `iframe` es opaco (`"null"` por `sandbox="allow-scripts"` sin `allow-same-origin`), por lo que:

- **Marco → Iframe** (`iframe.contentWindow.postMessage(msg, "*")`, sin incluir jamás datos privados de Forge, tokens ni comentarios):
  ```ts
  {
    channel: "forge-prototype",
    version: 1,
    type: "forge:state",
    payload: {
      screen: string,
      state: string,
      theme: "light" | "dark",
      mode: "view" | "edit" | "comment",
      overrides: Record<string, string>, // textos editados por data-k (Fase 3; {} en Fases 1-2)
      selectedKey: string | null,        // data-k actualmente seleccionado en modo edit
    }
  }
  ```
- **Iframe → Marco** (el marco descarta cualquier evento donde `event.source !== iframeRef.current?.contentWindow` o cuya carga falle `prototypeIframeMessageSchema.safeParse`):
  - `forge:ready`: `{ keys?: string[] }` — el prototipo cargó y espera el primer `forge:state`; opcionalmente informa las claves `data-k` que reconoce.
  - `forge:select-text` (Fase 3): `{ key: string, currentText: string, defaultText: string }` — el usuario hizo clic en un `[data-k]` mientras `mode === "edit"`.
  - `forge:navigate` (opcional): `{ screen: string, state?: string }` — permite que botones internos del prototipo en modo `view` soliciten cambio de pantalla/estado (el marco valida contra el manifiesto antes de aplicar).

### Textos editables (`data-k`) y detección de claves huérfanas

- Todo texto editable en el HTML lleva `data-k="pantalla.elemento"` (por ejemplo `data-k="preview.submit"`).
- Al guardar o actualizar un prototipo, `@forge/core` calcula el conjunto `knownEditableKeys` = unión de atributos literales `data-k="..."` extraídos del HTML y `manifest.editableKeys` (si se declaró).
- En Fase 3, al subir una versión nueva del HTML, `text_overrides` nunca se borra en silencio: las claves que siguen en `knownEditableKeys` se aplican normalmente, y las que dejaron de existir se devuelven como `orphanedOverrideKeys` (en UI con aviso explícito para revisar/descartar, y en MCP/CLI en la respuesta del update).

### Comentarios sobre la pantalla (aislados del iframe)

- En modo **Comment**, el marco de Forge coloca una capa interactiva transparente directamente sobre el viewport del dispositivo (por encima del `<iframe>` y por debajo de los pines numerados).
- El clic del usuario calcula `(xPct, yPct)` en porcentaje (`0..100`, 2 decimales) dentro del propio marco, sin depender del JS del prototipo ni exponer comentarios al `iframe`.

---

## Seguridad (obligatorio)

| Vector                                            | Control obligatorio                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ejecución de scripts del prototipo sobre Forge    | `<iframe sandbox="allow-scripts" referrerpolicy="no-referrer" srcDoc={preparedHtml} title={...}>`. **Prohibido** añadir `allow-same-origin`, `allow-top-navigation`, `allow-popups` o `allow-forms`. El `iframe` tiene origen opaco y cero acceso a cookies, sesión, `localStorage` o DOM de Forge.                                                                                                                                                                                                                                                      |
| Exfiltración de red / scripts externos            | `preparePrototypeHtml(html)` en `@forge/core` elimina etiquetas `<meta http-equiv="Content-Security-Policy">`, `<meta http-equiv="refresh">` y `<base>` del autor e inyecta como primer elemento de `<head>` una CSP estricta: `default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src https://fonts.gstatic.com https://cdn.jsdelivr.net data:; img-src data: blob:; script-src 'unsafe-inline'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';`. |
| Mensajes `postMessage` falsificados o malformados | Todo listener verifica `event.source === iframe.contentWindow` y valida el payload con `prototypeIframeMessageSchema` (Zod). Se ignoran mensajes de otros orígenes/ventanas o con claves/pantallas fuera del manifiesto. El marco nunca envía datos privados al `iframe`.                                                                                                                                                                                                                                                                                |
| Payloads HTML abusivos                            | Límite máximo **512 KB** (`524,288` bytes UTF-8 medidos con `TextEncoder` en `@forge/core`), validado en: (1) `@forge/core` (cubre Web y CLI), (2) esquemas de `apps/mcp`, y (3) constraint `CHECK (octet_length(html) BETWEEN 1 AND 524288)` en Postgres.                                                                                                                                                                                                                                                                                               |
| Acceso entre usuarios                             | RLS en `public.prototypes` y `public.prototype_comments` usando `user_id = (SELECT auth.uid())`, verificación de propiedad de `project_id` en `WITH CHECK`, trigger `public.prevent_user_id_change()` y `REVOKE ALL FROM anon`.                                                                                                                                                                                                                                                                                                                          |
| Acceso público `/s/proto/[token]`                 | Token de 48 caracteres hex (192 bits, `crypto.getRandomValues`). Exclusivamente mediante RPCs `SECURITY DEFINER` con `SET search_path = ''` que exigen `shared_at IS NOT NULL`, ocultan `user_id`/`share_token` y aplican `comments_enabled` en servidor (nunca solo en UI).                                                                                                                                                                                                                                                                             |

---

## Arquitectura y flujo

```mermaid
flowchart LR
  WebAuth["Web: /prototypes & /dev-board/[id]/prototypes/[pid]"] --> WebAct["prototypes/actions.ts (Server Actions)"]
  WebPub["Web pública: /s/proto/[token]"] --> PubAct["prototypes/share-actions.ts (Anon Server Action)"]
  CLI["CLI: forge-cli prototype"] --> Core["packages/forge-core (prototypes-service + manifest)"]
  MCP["MCP: forge_*_prototype"] --> Core

  WebAct --> Core
  PubAct --> RPC["Supabase RPCs SECURITY DEFINER (get/add_shared_prototype*)"]
  Core --> DB["Supabase: public.prototypes + public.prototype_comments (RLS)"]
  RPC --> DB
  WebAuth -. "postMessage (forge:state / ready / select-text)" .-> Iframe["iframe sandbox='allow-scripts' + CSP"]
  WebPub -. "postMessage (solo view)" .-> Iframe
```

---

## Modelo de datos (migraciones estrictamente aditivas)

Todas las migraciones solo agregan tablas, columnas, índices, triggers, políticas o funciones; nunca borran ni reescriben datos existentes ni alteran `public.notes` o `public.note_comments`.

### Migración Fase 1 — `supabase/migrations/<ts>_prototypes.sql`

```sql
CREATE TABLE IF NOT EXISTS public.prototypes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.dev_board_projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 200),
  version TEXT NOT NULL DEFAULT 'v0.1' CHECK (char_length(trim(version)) BETWEEN 1 AND 32),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'approved')),
  html TEXT NOT NULL CHECK (octet_length(html) BETWEEN 1 AND 524288),
  manifest JSONB NOT NULL CHECK (jsonb_typeof(manifest) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS prototypes_user_id_project_id_updated_idx
  ON public.prototypes (user_id, project_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS prototypes_user_id_status_updated_idx
  ON public.prototypes (user_id, status, updated_at DESC);
```

Incluye además:

- Triggers `prototypes_updated_at` (`system.update_updated_at()`) y `prototypes_prevent_user_change` (`public.prevent_user_id_change()`).
- RLS habilitada (`select`, `insert`, `update`, `delete` para `authenticated`; `insert` y `update` verifican además `EXISTS (SELECT 1 FROM public.dev_board_projects p WHERE p.id = project_id AND p.user_id = (SELECT auth.uid()))`).
- `REVOKE ALL ON public.prototypes FROM anon; GRANT SELECT, INSERT, UPDATE, DELETE ON public.prototypes TO authenticated;`.
- Realtime privado `prototypes:<user_id>` (`publish_prototype_change()`, payload sin `html`: solo `id`, `project_id`, `title`, `version`, `status`, `updated_at`) + política `prototypes_messages_subscribe_own` en `realtime.messages`.

### Migración Fase 2 — `supabase/migrations/<ts>_prototype_sharing_and_comments.sql`

```sql
ALTER TABLE public.prototypes
  ADD COLUMN IF NOT EXISTS share_token TEXT NULL
    CHECK (share_token IS NULL OR char_length(share_token) BETWEEN 32 AND 64),
  ADD COLUMN IF NOT EXISTS shared_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS comments_enabled BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS prototypes_share_token_unique_idx
  ON public.prototypes (share_token)
  WHERE share_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.prototype_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prototype_id UUID NOT NULL REFERENCES public.prototypes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pin_number INTEGER NOT NULL CHECK (pin_number >= 1),
  author_name TEXT NOT NULL CHECK (char_length(trim(author_name)) BETWEEN 2 AND 80),
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 4000),
  screen_id TEXT NOT NULL CHECK (char_length(trim(screen_id)) BETWEEN 1 AND 64),
  state_id TEXT NOT NULL CHECK (char_length(trim(state_id)) BETWEEN 1 AND 64),
  device TEXT NOT NULL CHECK (device IN ('phone', 'tablet', 'desktop')),
  x_pct NUMERIC(5,2) NOT NULL CHECK (x_pct >= 0 AND x_pct <= 100),
  y_pct NUMERIC(5,2) NOT NULL CHECK (y_pct >= 0 AND y_pct <= 100),
  resolved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (prototype_id, pin_number)
);

CREATE INDEX IF NOT EXISTS prototype_comments_prototype_id_created_idx
  ON public.prototype_comments (prototype_id, created_at ASC);

CREATE INDEX IF NOT EXISTS prototype_comments_user_id_idx
  ON public.prototype_comments (user_id);
```

Incluye además:

- Trigger `BEFORE INSERT` (`assign_prototype_comment_pin_number()`) que bloquea la fila padre con `FOR UPDATE` y asigna `COALESCE(MAX(pin_number), 0) + 1`, garantizando numeración estable aunque se borren comentarios.
- Trigger `prevent_user_id_change()`, RLS por dueño (`user_id = (SELECT auth.uid())` + validación de pertenencia de `prototype_id` al insertar), `REVOKE ALL FROM anon`, `GRANT ... TO authenticated`.
- RPC `public.get_shared_prototype(p_token TEXT) RETURNS JSONB` (`SECURITY DEFINER`, `SET search_path = ''`): devuelve `{ id, title, version, status, html, manifest, projectName, updatedAt, commentsEnabled, comments }` (vacío si `comments_enabled = false`; `NULL` si token inactivo/inexistente).
- RPC `public.add_shared_prototype_comment(p_token, p_author_name, p_body, p_screen_id, p_state_id, p_device, p_x_pct, p_y_pct) RETURNS JSONB` (`SECURITY DEFINER`, `SET search_path = ''`): rechaza si token no existe/inactivo o `comments_enabled = false`, valida rangos y devuelve el comentario creado con `pinNumber`.
- Trigger realtime `prototype_comments_realtime` publicando en `prototypes:<user_id>` (`prototypes:comment`).

### Migración Fase 3 — `supabase/migrations/<ts>_prototype_text_overrides.sql`

```sql
ALTER TABLE public.prototypes
  ADD COLUMN IF NOT EXISTS text_overrides JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(text_overrides) = 'object' AND octet_length(text_overrides::text) <= 65536);
```

Incluye además:

- Actualización de `public.get_shared_prototype(p_token TEXT)` para incluir `'textOverrides', v_proto.text_overrides` en la respuesta pública.

---

## Reutilización y extracción (sin duplicar ni romper Docs)

Componentes/utilidades existentes que se reutilizan o extraen con re-export en `features/notes` (cero cambios de comportamiento en Docs):

| Pieza                                             | Origen actual                                                                                                                                                                                                                                                        | Uso en Prototypes                                                                                                                                                                       |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ShareSettings` y `SharePopover`                  | `apps/web/src/features/notes/components/share-popover.tsx`                                                                                                                                                                                                           | Extraer a `apps/web/src/components/shared/share-popover.tsx` y re-exportar desde `features/notes`. Sirve para compartir prototipos con toggle de comentarios (Fase 2).                  |
| `SharedPageHeader`                                | `apps/web/src/features/notes/components/shared-page-header.tsx`                                                                                                                                                                                                      | Extraer a `apps/web/src/components/shared/shared-page-header.tsx` y re-exportar. Cabecera de `/s/proto/[token]`.                                                                        |
| `useReviewerName`                                 | `apps/web/src/features/notes/hooks/use-reviewer-name.ts`                                                                                                                                                                                                             | Extraer a `apps/web/src/lib/hooks/use-reviewer-name.ts` y re-exportar. Recuerda el nombre del revisor entre Docs y Prototypes.                                                          |
| `DOC_STATUS_LABELS` / `DOC_STATUS_BADGE_CLASSES`  | `apps/web/src/features/notes/utils/doc-meta.ts`                                                                                                                                                                                                                      | Extraer mapa compartido `REVIEW_STATUS_LABELS` / `REVIEW_STATUS_BADGE_CLASSES` (`draft`, `in_review`, `approved`) a `apps/web/src/lib/review-status.ts` y re-exportar en `doc-meta.ts`. |
| `DocConflictAlert`                                | `apps/web/src/features/notes/components/doc-conflict-alert.tsx`                                                                                                                                                                                                      | Extraer `ConflictAlert` genérico (`entityLabel?: string`, default `"doc"`) a `apps/web/src/components/shared/conflict-alert.tsx` y reutilizar en Docs y Prototypes (Fase 3).            |
| `ProjectHeader`                                   | `apps/web/src/features/dev-board/components/project-header.tsx`                                                                                                                                                                                                      | Reutilizar directamente en `/dev-board/[projectId]/prototypes`.                                                                                                                         |
| `generateShareToken` y `shareTokenSchema`         | `packages/forge-core`                                                                                                                                                                                                                                                | Reutilizar directamente (ya están exportados desde `@forge/core`).                                                                                                                      |
| `parseShareFlags` y `parseListOptions`            | `apps/cli/src/flags.ts`                                                                                                                                                                                                                                              | Reutilizar directamente en `apps/cli/src/commands/prototype.ts`.                                                                                                                        |
| Primitivos shadcn (`apps/web/src/components/ui/`) | `ToggleGroup`, `ScrollArea`, `ResizablePanelGroup`/`ResizablePanel`/`ResizableHandle`, `Sheet`, `Card`/`Item`, `Badge`, `Empty`, `Skeleton`, `Tooltip`, `DropdownMenu`, `Popover`, `Dialog`, `Textarea`, `Field`, `Switch`, `Select`, `Input`, `Separator`, `Button` | Todos ya existen en el repo; cero dependencias nuevas.                                                                                                                                  |

---

## Inventario de archivos a crear o modificar

### `supabase/migrations/`

- Fase 1: `supabase/migrations/<ts>_prototypes.sql`
- Fase 2: `supabase/migrations/<ts>_prototype_sharing_and_comments.sql`
- Fase 3: `supabase/migrations/<ts>_prototype_text_overrides.sql`

### `packages/forge-core/`

- Crear: `src/prototype-manifest.ts` (extracción y validación Zod del manifiesto, extracción de `data-k`, `preparePrototypeHtml` con CSP, partición de overrides huérfanos en Fase 3).
- Crear: `src/prototype-schema.ts` (esquemas de creación, actualización, comentarios, `textOverrides` y mensajes `postMessage`).
- Crear: `src/prototypes-service.ts` (`createPrototypesService`, proyecciones resumen/completa, `expectedUpdatedAt`, compartir, comentarios, RPCs públicos).
- Modificar: `src/types.ts`, `src/forge-links.ts`, `src/index.ts`.
- Crear tests: `tests/prototypes/prototype-manifest.test.ts`, `tests/prototypes/prototype-schema.test.ts`, `tests/prototypes/prototypes-service.test.ts`.

### `apps/web/`

- Modificar infraestructura/navegación:
  - `src/lib/tools.ts` (añadir tool `Prototypes` en `/prototypes` con ícono de Hugeicons).
  - `src/lib/project-navigation.ts` (añadir sección `Prototypes` en `getProjectSections` y soportar subrutas en `findProjectByPath`).
  - `src/components/layout/header-breadcrumb.tsx` y `src/features/dev-board/components/project-header.tsx` (soporte de coincidencia por prefijo para secciones de proyecto).
  - `src/proxy.ts` (añadir `"/prototypes"` a `protectedPathPrefixes`; `/s/proto/*` queda público).
- Extraer compartidos (manteniendo re-exports en `features/notes`):
  - `src/lib/review-status.ts`
  - `src/lib/hooks/use-reviewer-name.ts` (Fase 2)
  - `src/components/shared/share-popover.tsx` (Fase 2)
  - `src/components/shared/shared-page-header.tsx` (Fase 2)
  - `src/components/shared/conflict-alert.tsx` (Fase 3)
- Rutas delgadas en `src/app/`:
  - Fase 1:
    - `src/app/(authenticated)/prototypes/{page,loading,error}.tsx`
    - `src/app/(authenticated)/dev-board/[projectId]/prototypes/{page,loading,error}.tsx`
    - `src/app/(authenticated)/dev-board/[projectId]/prototypes/[prototypeId]/{page,loading,error}.tsx`
  - Fase 2:
    - `src/app/s/proto/[token]/page.tsx` (usa `src/app/s/loading.tsx` y `src/app/s/not-found.tsx` existentes)
- Feature `src/features/prototypes/` (con tests colocados junto a cada archivo):
  - `types/index.ts`
  - `schemas/prototype-filters.ts` (filtros de galería y estado de visor en URL: `screen`, `state`, `device`, `view`, `mode`, `theme`)
  - `services/prototypes-service.ts` (`import "server-only";`, delega a `@forge/core` como `posts-service.ts`)
  - `services/shared-prototype-service.ts` (Fase 2, cliente anon para RPCs)
  - `actions.ts` (Server Actions con `getCurrentUser()`, Zod, `revalidatePath`)
  - `share-actions.ts` (Fase 2, Server Action pública anon para comentarios)
  - `utils/device-frame.ts` (dimensiones 390×800 / 820×1080 / 1280×800, márgenes del marco y cálculo de escala)
  - `hooks/use-prototype-bridge.ts` (listener `postMessage` con validación de `event.source` + Zod)
  - `hooks/use-prototypes-realtime.ts` (suscripción `prototypes:<user_id>`)
  - `hooks/use-prototype-draft.ts` (Fase 3, borrador de `textOverrides` + detección de conflictos)
  - `components/`:
    - `prototypes-gallery.tsx`, `prototype-card.tsx`, `upload-prototype-dialog.tsx`, `delete-prototype-dialog.tsx`
    - `prototype-viewer.tsx`, `prototype-toolbar.tsx`, `prototype-screens-pane.tsx`, `prototype-inspector-pane.tsx`
    - `prototype-stage.tsx`, `prototype-device-frame.tsx`, `lazy-prototype-frame.tsx` (carga diferida para **All screens**)
    - `prototype-share-popover.tsx`, `prototype-comment-overlay.tsx`, `prototype-comments-pane.tsx`, `shared-prototype-view.tsx` (Fase 2)
    - `prototype-text-editor-pane.tsx` (Fase 3)

### `apps/mcp/`

- Modificar: `src/services.ts`, `src/tool-schemas.ts`, `src/tools.ts`, `src/index.ts`, `tests/helpers/mock-services.ts`.
- Crear tests: `tests/prototypes-tools.test.ts` (y tests de esquemas/errores en `tests/tool-schemas.test.ts`).
- Actualizar: `apps/mcp/README.md`.

### `apps/cli/`

- Crear: `src/commands/prototype.ts` (con `--file <path|->` para subir HTML y `--out <path>` para descargar HTML).
- Modificar: `src/main.ts`, `src/supabase.ts`, `src/flags.ts` (registrar boolean flags nuevos), `src/format.ts`.
- Crear tests: `tests/commands/prototype.test.ts` y pruebas de formato.

### Skills y documentación

- Crear: `skills/forge/forge-prototypes/SKILL.md` (actualizada al cierre de cada fase).
- Revisar `skills/forge/*` y `scripts/install-to-agent.sh` (`install-to-agent.sh` descubre `skills/forge/*/SKILL.md` dinámicamente y no requiere cambios; solo se enlaza donde corresponda).
- Actualizar solo donde corresponda: `README.md`, `docs/product.md`, `apps/mcp/README.md`, `AGENTS.md` (y `docs/README.md` solo si se añade algún documento nuevo en `docs/`).

---

## Plan por fases

Cada fase termina completamente funcional, verificada y con paridad Web + Core + MCP + CLI + Skill + Docs. Al cerrar cada fase se detiene el trabajo y se presenta al usuario antes de pasar a la siguiente.

### Fase 1 — Guardar y ver

**Objetivo:** Subir, listar, abrir, inspeccionar y borrar prototipos HTML aislados en `iframe`, con todos los controles de visualización y estado en URL.

- [x] 1.1 **Base de datos:** crear migración `supabase/migrations/<ts>_prototypes.sql` (`public.prototypes`, índices, triggers `updated_at` y `prevent_user_id_change`, RLS por dueño + propiedad de proyecto, límite 512 KB, realtime privado).
- [x] 1.2 **`@forge/core`:**
  - Tipos (`Prototype`, `PrototypeSummary`, `PrototypeManifest`, `PrototypeStatus`, `PrototypeDevice`, `PrototypeTheme`, constantes `PROTOTYPE_DEVICE_DIMENSIONS`, `PROTOTYPE_MAX_HTML_BYTES`).
  - `prototype-manifest.ts`: extracción/validación Zod del manifiesto, `extractEditableKeys`, `preparePrototypeHtml` (saneado de meta CSP/`<base>` + inyección CSP estricta).
  - `prototype-schema.ts`: validación de creación/actualización/filtros y mensajes `postMessage`.
  - `prototypes-service.ts`: `list` (resumen sin `html`, incluye `screenCount` y `openCommentCount: 0`), `get`, `create`, `update`, `delete`.
  - `forge-links.ts`: `prototypePath` y `prototypeForgeUrl`.
- [x] 1.3 **Web (`apps/web`):**
  - Extraer `src/lib/review-status.ts` (re-exportado por `features/notes`).
  - Registrar `Prototypes` en `tools.ts`, `project-navigation.ts`, `proxy.ts`, `header-breadcrumb.tsx` y `project-header.tsx`.
  - Galería (`/prototypes` y `/dev-board/[projectId]/prototypes`): tarjetas con título, versión, estado (`Badge`), pantallas y comentarios abiertos; filtro por proyecto/estado/búsqueda en URL; `Empty` para estado vacío; `Skeleton` en carga; diálogo **Upload prototype** y `Dialog` para borrar.
  - Visor (`/dev-board/[projectId]/prototypes/[prototypeId]`):
    - Toolbar con título, versión, estado editable, `ToggleGroup` de modo (en Fase 1: `View`; Fases 2 y 3 habilitan `Comment` y `Edit text`), `ToggleGroup` de dispositivos (solo los declarados en el manifiesto), botón **All screens**, botón tema claro/oscuro independiente de Forge y menú de acciones (`DropdownMenu`: editar metadatos, cambiar estado, descargar HTML, borrar).
    - Paneles redimensionables (`ResizablePanelGroup` `orientation="horizontal"` + `ScrollArea`) en escritorio: lista de pantallas a la izquierda, lienzo punteado al centro, inspector (Estados + resumen de `DESIGN.md`: swatches, fuente, radio) a la derecha. En celular: paneles en `Sheet` izquierdo/derecho.
    - Marco de dispositivo con escalado automático (`ResizeObserver`), cabecera indicando `<Screen> / <State> · <W> × <H> · <scale>%` y `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={...} title={...}>`.
    - **All screens:** muestra cada combinación pantalla/estado con `LazyPrototypeFrame` (`IntersectionObserver`) para no montar iframes fuera de vista; clic en etiqueta abre esa pantalla/estado.
    - Sincronización en URL (`?screen=...&state=...&device=...&view=all&theme=...`).
    - Suscripción realtime `prototypes:<user_id>` para refrescar cambios subidos desde MCP/CLI.
- [x] 1.4 **MCP (`apps/mcp`):** registrar `forge_list_prototypes`, `forge_get_prototype`, `forge_create_prototype`, `forge_update_prototype`, `forge_delete_prototype` + tests y `apps/mcp/README.md`.
- [x] 1.5 **CLI (`apps/cli`):** comando `forge-cli prototype` (`list`, `get [--out <file>]`, `create --project-id <id> --title <t> --file <path|->`, `update <id> [--file <path|->]`, `delete <id>`, todos con `--json`) + tests.
- [x] 1.6 **Skill y docs:** crear `skills/forge/forge-prototypes/SKILL.md` (con el contrato `forge-prototype/v1` completo y snippet de referencia) y actualizar `README.md`, `docs/product.md`, `AGENTS.md`.
- [x] 1.7 **Verificación Fase 1:** pruebas unitarias/componentes en core, web, CLI y MCP; pruebas en navegador real (computadora y celular, claro y oscuro) con dos prototipos de diseño distinto (tipo IBC y Gastly) confirmando aislamiento total de estilos; `pnpm check` y `pnpm --filter @forge/mcp typecheck`.

---

### Fase 2 — Compartir y comentar

**Objetivo:** Enlaces públicos de solo lectura con token y comentarios con pin numerado sobre pantalla, estado, dispositivo y posición en porcentaje.

- [x] 2.1 **Base de datos:** crear migración `supabase/migrations/<ts>_prototype_sharing_and_comments.sql` (`share_token`, `shared_at`, `comments_enabled` en `prototypes`, tabla `prototype_comments` con trigger de `pin_number`, RLS, RPCs `get_shared_prototype` y `add_shared_prototype_comment`, realtime de comentarios).
- [x] 2.2 **`@forge/core`:**
  - Extender `Prototype`, `PrototypeSummary` (conteo real `openCommentCount`), añadir `PrototypeComment`, `SharedPrototype`, `PrototypeShareOptions`, `SharedPrototypeCommentInput`.
  - Métodos en `prototypes-service.ts`: `enableShare`, `disableShare`, `listComments`, `addComment` (dueño autenticado), `resolveComment`, `deleteComment`, `getSharedPrototype`, `addSharedPrototypeComment`.
  - `prototypeShareUrl` y `sharedPrototypePath` (`/s/proto/[token]`) en `forge-links.ts`.
- [x] 2.3 **Web (`apps/web`):**
  - Extraer `ShareSettings`/`SharePopover`, `SharedPageHeader` y `useReviewerName` a módulos compartidos (re-exportando en `features/notes` sin alterar Docs).
  - `PrototypeSharePopover`: activar, desactivar, copiar URL `/s/proto/[token]`, regenerar con confirmación y toggle `Comments` (on/off).
  - Modo **Comment** en el visor autenticado:
    - Capa superpuesta en el dispositivo para hacer clic y crear un pin (`xPct`, `yPct`, `screenId`, `stateId`, `device`).
    - Pines numerados accesibles con teclado sobre el viewport; clic en pin enfoca el comentario en el panel derecho, y clic en un comentario navega a su pantalla/estado/dispositivo.
    - Panel derecho de comentarios: filtro Abiertos/Todos, botones `Resolve` / `Reopen` y `Delete`.
  - Ruta pública `/s/proto/[token]`:
    - Valida token con `shareTokenSchema` y carga vía `sharedPrototypeService` (cliente anon + RPC); devuelve `notFound()` si el token no existe, fue apagado o regenerado.
    - Muestra el visor en modo solo lectura (sin barra de Forge ni edición/borrado), con pantallas, estados, dispositivos, All screens, tema y URL compartible.
    - Si `commentsEnabled === true`, habilita modo **Comment** con `useReviewerName` y `addSharedPrototypeCommentAction`; si `commentsEnabled === false`, oculta comentarios y pines por completo.
- [x] 2.4 **MCP (`apps/mcp`):** añadir `forge_share_prototype`, `forge_list_prototype_comments`, `forge_resolve_prototype_comment` + tests y `apps/mcp/README.md`.
- [x] 2.5 **CLI (`apps/cli`):** añadir `forge-cli prototype share <id> --enable|--disable [--regenerate] [--comments on|off]` y `forge-cli prototype comments <id> [--resolve <cid> | --reopen <cid> | --delete <cid>]` (con `--json`) + tests.
- [x] 2.6 **Skill y docs:** actualizar `skills/forge/forge-prototypes/SKILL.md`, `README.md`, `docs/product.md`, `apps/mcp/README.md`.
- [x] 2.7 **Verificación Fase 2:** pruebas cubriendo token apagado/regenerado, comentarios públicos apagados (RPC y UI), otro usuario sin acceso, coordenadas fuera de rango y flujo completo en navegador (escritorio y móvil).

---

### Fase 3 — Editar textos

**Objetivo:** Editar textos `[data-k]` visualmente sin modificar el HTML original, detectar conflictos de edición y avisar si una nueva versión del HTML deja cambios huérfanos.

- [x] 3.1 **Base de datos:** crear migración `supabase/migrations/<ts>_prototype_text_overrides.sql` (`text_overrides JSONB` en `prototypes` con límite 64 KB + actualización de `get_shared_prototype` para incluir `textOverrides`).
- [x] 3.2 **`@forge/core`:**
  - Validación Zod `textOverridesSchema` (claves válidas, valor ≤2000 chars, ≤500 claves, ≤64 KB).
  - `partitionTextOverrides(overrides, knownKeys)` → `{ active, orphaned, orphanedKeys }`.
  - `update` y `updateTextOverrides` aceptan `expectedUpdatedAt` para concurrencia optimista (devuelven conflicto cuando el registro cambió en otro lado).
  - Al actualizar `html` sin tocar `textOverrides`, los overrides existentes se conservan intactos y el resultado expone `orphanedOverrideKeys` (más `warnings` descriptivos).
- [x] 3.3 **Web (`apps/web`):**
  - Extraer `ConflictAlert` a `apps/web/src/components/shared/conflict-alert.tsx` (re-exportado en `features/notes`).
  - Modo **Edit text** en el visor autenticado:
    - Al activarse, envía `mode: "edit"` y `overrides` al `iframe`; al recibir `forge:select-text`, enfoca el `<Textarea>` (`Field`) del panel derecho mostrando la clave `data-k` y aplicando cambios en vivo en el `iframe`.
    - Botones para deshacer una clave puntual (vuelve al texto original) o deshacer todos los cambios, y guardar en servidor (`updatePrototypeTextOverridesAction` con `expectedUpdatedAt`).
    - Sección de aviso cuando existan `orphanedOverrideKeys` ("No longer in this prototype version") mostrando el texto guardado para copiarlo o descartarlo explícitamente.
    - Detección de conflictos vía `usePrototypeDraft` + realtime (`ConflictAlert` con **Keep mine** / **Load latest**, igual que `useDocDraft`).
  - En `/s/proto/[token]` (solo lectura), el marco envía `overrides` en `forge:state` para que los revisores vean el texto actualizado sin poder editarlo.
- [x] 3.4 **MCP (`apps/mcp`):**
  - `forge_get_prototype` devuelve `html`, `manifest`, `textOverrides` y `orphanedOverrideKeys`.
  - `forge_update_prototype` acepta `textOverrides` (por ejemplo `{}` tras incorporar los textos al HTML) y `expectedUpdatedAt`, y devuelve `orphanedOverrideKeys` + advertencia explícita si alguna clave dejó de existir en el nuevo HTML.
- [x] 3.5 **CLI (`apps/cli`):**
  - `forge-cli prototype get <id>` muestra resumen de `textOverrides` y claves huérfanas (y objeto completo en `--json`).
  - `forge-cli prototype update <id>` añade `--clear-overrides`, `--clear-override <key>`, `--expected-updated-at <iso>` e imprime aviso cuando queden overrides huérfanos tras subir un HTML nuevo.
- [x] 3.6 **Skill y docs:** actualizar `skills/forge/forge-prototypes/SKILL.md` con el ciclo completo (leer comentarios + `textOverrides` → aplicar cambios en el HTML → subir nueva versión → resolver comentarios y limpiar overrides aplicados), más `apps/mcp/README.md`, `README.md`, `docs/product.md`, `AGENTS.md`.
- [x] 3.7 **Verificación Fase 3:** pruebas cubriendo edición, deshacer, claves huérfanas tras nueva subida, conflicto `expectedUpdatedAt`, mensajes maliciosos/de otro origen en `postMessage`, y verificación en navegador real (computadora y celular).

---

## Orden de despliegue al cerrar cada fase

Ningún paso de publicación se ejecuta sin aprobación explícita del usuario. En cada fase el orden obligatorio es:

1. **Migración de Supabase** (`supabase db push`)
2. **Web (`apps/web`)** (deploy en Vercel)
3. **Worker de MCP (`apps/mcp`)** (`pnpm --filter @forge/mcp exec wrangler deploy`)
4. **CLI (`apps/cli`)** (bump de versión en `apps/cli/package.json`, `pnpm check-cli-release-tag -- vX.Y.Z`, tag `vX.Y.Z` en `main` para disparar `.github/workflows/publish-cli.yml`)

**Qué deja de funcionar si se publican en otro orden:**

- **Web, MCP o CLI antes que la migración:** todas las lecturas/escrituras sobre `public.prototypes`, `public.prototype_comments`, las columnas nuevas (`share_token`, `text_overrides`) o los RPCs (`get_shared_prototype`) fallan inmediatamente con errores de Postgres (`relation/column/function does not exist`).
- **MCP o CLI antes que Web:** los comandos y herramientas funcionan en BD, pero los `forgeUrl` y `shareUrl` que devuelven al usuario/agente abren páginas `404` hasta que Web esté desplegado.
- **CLI antes que la migración o antes de mergear en `main`:** el workflow de publicación exige que el tag apunte a un commit en `main`, y cualquiera que actualice `forge-cli` recibiría errores contra el Supabase de producción si la migración no está aplicada.

---

## Criterios de aceptación

**Testing seams:**

- `packages/forge-core`: `parsePrototypeManifest`, `preparePrototypeHtml`, `extractEditableKeys`, `partitionTextOverrides`, `prototypeCreateSchema`, `prototypeUpdateSchema`, `prototypeIframeMessageSchema` y `createPrototypesService` (con cliente Supabase mockeado).
- `apps/web`: `prototype-filters`, `device-frame`, `use-prototype-bridge`, `use-prototype-draft`, Server Actions (`actions.ts`, `share-actions.ts`), galería, visor, `LazyPrototypeFrame` y página pública `/s/proto/[token]`.
- `apps/cli` y `apps/mcp`: subcomandos `prototype` (lectura/escritura de archivos y `--json`), formatters y handlers MCP `forge_*_prototype` + validación de esquemas.

**Checklist obligatorio (por fase):**

- [x] **Manifiesto inválido rechazado:** subir HTML sin manifiesto, con `contractVersion` distinto de `1`, sin pantallas/estados, con `initial` inexistente o dispositivo inválido falla en `@forge/core`, Web, MCP y CLI con un mensaje claro que indica qué corregir.
- [x] **HTML demasiado grande rechazado:** un HTML > 512 KB (`524,288` bytes UTF-8) se rechaza en `@forge/core`, MCP, CLI y cuenta con constraint `octet_length(html) <= 524288` en Postgres.
- [x] **Aislamiento y seguridad del `iframe`:** todo `iframe` usa exactamente `sandbox="allow-scripts"` (nunca `allow-same-origin`), `referrerPolicy="no-referrer"`, `title` accesible y documento con CSP inyectada (neutralizando cualquier CSP o `<base>` del autor).
- [x] **Validación de `postMessage`:** mensajes provenientes de otro `event.source` o que no cumplen el esquema Zod son ignorados sin alterar el estado; nunca se envían datos privados al `iframe`.
- [x] **Dos prototipos de diseño distinto (ej. IBC y Gastly):** se renderizan correctamente en computadora y celular, en temas claro/oscuro independientes de Forge, y sus estilos no se mezclan con el marco de Forge ni entre sí.
- [x] **Controles y URL (Fase 1):** selector de dispositivos muestra solo los declarados por el prototipo; muestra medidas y porcentaje de escala; **All screens** carga iframes de forma diferida al entrar en viewport; `screen`, `state`, `device`, `view` y `theme` persisten en la URL.
- [ ] **Acceso y RLS (Fases 1–2):** otro usuario autenticado no puede leer, editar, comentar ni borrar prototipos ajenos; `anon` no tiene acceso directo a `public.prototypes` ni `public.prototype_comments`.
- [x] **Token público y comentarios (Fase 2):** activar genera token de 48 chars hex para `/s/proto/[token]`; desactivar o regenerar devuelve `404` inmediato en el enlace anterior; apagar comentarios públicos los oculta y bloquea en RPC y UI sin borrar los existentes; resolver/reabrir funciona desde Web, MCP y CLI.
- [x] **Textos editables y claves huérfanas (Fase 3):** editar `[data-k]` guarda overrides fuera del HTML original y permite deshacer; al subir una versión nueva sin una clave previamente editada, el cambio no se borra en silencio y se reporta en Web, MCP y CLI; conflictos `expectedUpdatedAt` muestran alerta **Keep mine / Load latest**.
- [x] **Sin regresiones en Docs:** rutas `/docs`, `/dev-board/[projectId]/docs`, `/s/[token]` y `/s/p/[token]` conservan exactamente su comportamiento actual.
- [x] **Paridad y calidad en cada fase:** `pnpm check`, `pnpm --filter @forge/mcp typecheck` y formato Prettier sobre archivos tocados pasan en verde; skill `forge-prototypes` y documentación reflejan exactamente las capacidades implementadas.

---

## Riesgos y mitigaciones

| Riesgo                                                                                                                     | Mitigación                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Script malicioso o erróneo dentro de un prototipo intenta leer sesión de Forge o hacer peticiones de red                   | `sandbox="allow-scripts"` sin `allow-same-origin` + CSP inyectada con `connect-src 'none'`, `frame-src 'none'`, `form-action 'none'` y eliminación previa de `<meta http-equiv="Content-Security-Policy">` / `<base>` del HTML subido. |
| Degradación de rendimiento en **All screens** con muchas pantallas/estados                                                 | `LazyPrototypeFrame` con `IntersectionObserver` monta el `iframe` solo cuando el artboard está cerca/dentro del viewport; fuera de vista muestra un placeholder ligero con proporciones exactas.                                       |
| El autor del prototipo usa helpers JS para generar `data-k` y el escaneo estático no detecta claves al subir versión nueva | El manifiesto admite `editableKeys` opcional y el bridge informa `keys` en `forge:ready`; en Fase 3 se combinan fuentes y nunca se borran overrides automáticamente.                                                                   |
| Desalineación entre Web, MCP, CLI y `SKILL.md`                                                                             | Toda la validación, parseo de manifiesto y acceso a datos vive una sola vez en `@forge/core`; ninguna fase se cierra sin tests en los 4 paquetes y actualización de la skill.                                                          |
| Concurrencia al asignar números de pin en comentarios públicos                                                             | Trigger `BEFORE INSERT` bloquea la fila padre (`FOR UPDATE`) antes de calcular `MAX(pin_number) + 1`, más constraint `UNIQUE (prototype_id, pin_number)`.                                                                              |
| Regresión accidental en Docs al extraer componentes compartidos                                                            | Los componentes extraídos (`SharePopover`, `SharedPageHeader`, `ConflictAlert`, `useReviewerName`, `review-status`) se re-exportan con la misma firma desde `features/notes` y se verifican con toda la suite existente de Docs.       |
