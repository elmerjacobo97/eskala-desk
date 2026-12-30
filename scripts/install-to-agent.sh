#!/usr/bin/env bash
set -euo pipefail

# Installs the skills in this repo into the current working directory,
# adapted to the format expected by the chosen agent.
#
# Usage: install-to-agent.sh <agent>
#   agent: claude | cursor | codex | antigravity | opencode
#
# Run this from inside the target repo (the one that will *use* the skills).

AGENT="${1:-}"
SKILLS_REPO="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="$(pwd)"

if [ -z "$AGENT" ]; then
  cat >&2 <<EOF
usage: install-to-agent.sh <agent>

agents:
  claude       symlink skills into .claude/skills/ of the current project
  cursor       generate .cursor/rules/<name>.mdc files from each SKILL.md
  codex        append a "## Skills" block to AGENTS.md with skill summaries
  antigravity  generate .antigravity/skills/<name>/SKILL.md files
  opencode     generate .opencode/commands/<name>.md files from each SKILL.md

Run this from the target repo, not the skills repo.
EOF
  exit 1
fi

if [ "$TARGET" = "$SKILLS_REPO" ]; then
  echo "error: run this from the target repo, not the skills repo." >&2
  exit 1
fi

skill_dirs() {
  find "$SKILLS_REPO/skills/desk" -name SKILL.md -not -path '*/node_modules/*' -not -path '*/deprecated/*' -print0 |
    xargs -0 -n1 dirname |
    sort
}

# Strip YAML frontmatter from a SKILL.md, returning the body.
skill_body() {
  awk 'BEGIN{f=0} /^---$/{f++; next} f>=2{print}' "$1"
}

# Read a frontmatter field. Usage: fm <file> <field>
fm() {
  awk -v key="$2" '
    BEGIN{f=0}
    /^---$/{f++; if(f==2)exit; next}
    f==1 {
      if (match($0, "^"key":[[:space:]]*")) {
        v = substr($0, RSTART+RLENGTH)
        if (v ~ /^".*"$/) v = substr(v, 2, length(v)-2)
        print v
        exit
      }
    }
  ' "$1"
}

# Quote a value for a YAML double-quoted scalar.
yaml_quote() {
  local v="${1//\\/\\\\}"
  printf '"%s"' "${v//\"/\\\"}"
}

# Return the legacy forge-* skill name for a desk-* skill name.
legacy_skill_name() {
  local name="$1"
  if [[ "$name" == desk-* ]]; then
    printf 'forge-%s' "${name#desk-}"
  fi
}

# Remove an installed legacy forge-* skill directory only if its SKILL.md belongs to that legacy skill.
cleanup_legacy_skill_dir() {
  local dir="$1"
  local legacy_name="$2"
  if [ -d "$dir" ] && [ -f "$dir/SKILL.md" ] && [ "$(fm "$dir/SKILL.md" name)" = "$legacy_name" ]; then
    rm -rf "$dir"
    echo "removed legacy $dir"
  fi
}

case "$AGENT" in
  claude)
    DEST="$TARGET/.claude/skills"
    mkdir -p "$DEST"
    skill_dirs | while IFS= read -r src; do
      name="$(basename "$src")"
      legacy="$(legacy_skill_name "$name")"
      if [ -n "$legacy" ] && [ -L "$DEST/$legacy" ]; then
        link_target="$(readlink "$DEST/$legacy" || true)"
        if [[ "$link_target" == *"/skills/forge/$legacy" ]]; then
          rm "$DEST/$legacy"
          echo "removed legacy symlink $DEST/$legacy"
        fi
      fi
      target="$DEST/$name"
      [ -e "$target" ] && [ ! -L "$target" ] && rm -rf "$target"
      ln -sfn "$src" "$target"
      echo "linked $name -> $src"
    done
    ;;

  cursor)
    DEST="$TARGET/.cursor/rules"
    mkdir -p "$DEST"
    skill_dirs | while IFS= read -r src; do
      name="$(basename "$src")"
      legacy="$(legacy_skill_name "$name")"
      if [ -n "$legacy" ] && [ -f "$DEST/${legacy}.mdc" ]; then
        if grep -q '^alwaysApply: false$' "$DEST/${legacy}.mdc" && grep -qE 'forge-cli|forge_' "$DEST/${legacy}.mdc"; then
          rm "$DEST/${legacy}.mdc"
          echo "removed legacy $DEST/${legacy}.mdc"
        fi
      fi
      desc="$(fm "$src/SKILL.md" description)"
      out="$DEST/${name}.mdc"
      {
        echo "---"
        echo "description: $(yaml_quote "$desc")"
        echo "alwaysApply: false"
        echo "---"
        echo
        skill_body "$src/SKILL.md"
      } > "$out"
      echo "wrote $out"
    done
    echo
    echo "Cursor rules written. They are 'manual' rules — invoke with @<skill-name>."
    ;;

  codex)
    OUT="$TARGET/AGENTS.md"
    BLOCK_START="<!-- desk-skills:start -->"
    BLOCK_END="<!-- desk-skills:end -->"
    LEGACY_START="<!-- forge-skills:start -->"
    LEGACY_END="<!-- forge-skills:end -->"

    tmp_block="$(mktemp)"
    {
      echo "$BLOCK_START"
      echo "## Skills (desk-skills)"
      echo
      echo "Installed from https://github.com/elmerjacobo97/eskala-desk. Each entry is a workflow you can invoke by reading the linked file and following its steps."
      echo
      skill_dirs | while IFS= read -r src; do
        name="$(basename "$src")"
        desc="$(fm "$src/SKILL.md" description)"
        rel=".codex/skills/${name}/SKILL.md"
        echo "- **${name}** — ${desc}"
        echo "  - Workflow: \`${rel}\`"
      done
      echo
      echo "$BLOCK_END"
    } > "$tmp_block"

    # Mirror skill bodies under .codex/skills/ for Codex to read.
    mkdir -p "$TARGET/.codex/skills"
    skill_dirs | while IFS= read -r src; do
      name="$(basename "$src")"
      legacy="$(legacy_skill_name "$name")"
      if [ -n "$legacy" ]; then
        cleanup_legacy_skill_dir "$TARGET/.codex/skills/$legacy" "$legacy"
      fi
      rm -rf "$TARGET/.codex/skills/$name"
      mkdir -p "$TARGET/.codex/skills/$name"
      cp -R "$src/." "$TARGET/.codex/skills/$name/"
    done

    # Replace existing desk-skills or legacy forge-skills blocks in place without leaving duplicates.
    if [ -f "$OUT" ] && (grep -qF "$BLOCK_START" "$OUT" || grep -qF "$LEGACY_START" "$OUT"); then
      awk -v start="$BLOCK_START" -v end="$BLOCK_END" -v lstart="$LEGACY_START" -v lend="$LEGACY_END" -v repl="$tmp_block" '
        BEGIN {
          while ((getline line < repl) > 0) buf = buf line "\n"
          inserted = 0
          skip = 0
        }
        $0 == start || $0 == lstart {
          skip = 1
          if (!inserted) {
            printf "%s", buf
            inserted = 1
          }
          next
        }
        $0 == end || $0 == lend {
          skip = 0
          next
        }
        !skip { print }
      ' "$OUT" > "$OUT.tmp" && mv "$OUT.tmp" "$OUT"
    else
      [ -f "$OUT" ] && echo >> "$OUT"
      cat "$tmp_block" >> "$OUT"
    fi
    rm "$tmp_block"
    echo "updated $OUT and copied skills into .codex/skills/"
    ;;

  antigravity)
    DEST="$TARGET/.antigravity/skills"
    mkdir -p "$DEST"
    skill_dirs | while IFS= read -r src; do
      name="$(basename "$src")"
      legacy="$(legacy_skill_name "$name")"
      if [ -n "$legacy" ]; then
        cleanup_legacy_skill_dir "$DEST/$legacy" "$legacy"
      fi
      rm -rf "$DEST/$name"
      mkdir -p "$DEST/$name"
      cp -R "$src/." "$DEST/$name/"
      echo "copied $name -> $DEST/$name"
    done
    ;;

  opencode)
    DEST="$TARGET/.opencode/commands"
    mkdir -p "$DEST"
    skill_dirs | while IFS= read -r src; do
      name="$(basename "$src")"
      legacy="$(legacy_skill_name "$name")"
      if [ -n "$legacy" ] && [ -f "$DEST/${legacy}.md" ]; then
        if head -n 1 "$DEST/${legacy}.md" | grep -q '^---$' && grep -qE 'forge-cli|forge_' "$DEST/${legacy}.md"; then
          rm "$DEST/${legacy}.md"
          echo "removed legacy $DEST/${legacy}.md"
        fi
      fi
      desc="$(fm "$src/SKILL.md" description)"
      out="$DEST/${name}.md"
      {
        echo "---"
        echo "description: $(yaml_quote "$desc")"
        echo "---"
        echo
        skill_body "$src/SKILL.md"
      } > "$out"
      echo "wrote $out"
    done
    ;;

  *)
    echo "unknown agent: $AGENT" >&2
    exit 1
    ;;
esac
