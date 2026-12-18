# Servidor mode (lib/claude-runner.js): Claude Code and git, nothing else. Built on the server by
# the platform the first time a task runs there. The repository comes in as a volume at /work.
FROM node:22-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates curl ripgrep \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g @anthropic-ai/claude-code \
 && npm cache clean --force
# uid 1000, as the server's own user: the clone it writes stays the platform's to push.
USER node
WORKDIR /work
