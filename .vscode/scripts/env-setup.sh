#!/usr/bin/env bash

# Prepares a new clone or worktree for development

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
WORKSPACE_ROOT="$(dirname "$(dirname "$SCRIPT_DIR")")"

cd "$WORKSPACE_ROOT" || exit 1

# Symlink optional agent configuration(s)
CONF_DIR=".cursor"
if [ -L "$WORKSPACE_ROOT/$CONF_DIR" ] || [ -e "$WORKSPACE_ROOT/$CONF_DIR" ]; then
    printf '\nSkipping agent config dir symlink: %s already exists.\n\n' "$WORKSPACE_ROOT/$CONF_DIR"
elif [ ! -d "/root/agent-config/$CONF_DIR" ]; then
    printf '\nSkipping agent config dir symlink: /root/agent-config/%s is not available.\n\n' "$CONF_DIR"
elif ln -s "/root/agent-config/$CONF_DIR" "$WORKSPACE_ROOT/$CONF_DIR"; then
    printf '\nSymlinked /root/agent-config/%s to %s\n\n' "$CONF_DIR" "$WORKSPACE_ROOT/$CONF_DIR"
else
    printf '\nFailed to symlink /root/agent-config/%s to %s.\n\n' "$CONF_DIR" "$WORKSPACE_ROOT/$CONF_DIR"
fi

# Update submodules. Their URLs are HTTPS and some are private, so use SSH for them if this repo was cloned with SSH
SSH_CONFIG=()
case "$(git remote get-url origin 2>/dev/null)" in
    git@* | ssh://*) SSH_CONFIG=(-c "url.git@github.com:gofractally/.insteadOf=https://github.com/gofractally/") ;;
esac
git "${SSH_CONFIG[@]}" submodule update --init --recursive --jobs 8
