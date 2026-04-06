# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Development Commands

### Building
```bash
# Build entire project (includes web-ui)
npm run build

# Build web-ui only
npm run web:build

# Clean all build artifacts
npm run clean
```

### Development
```bash
# Run main kanban CLI in dev mode (auto-restarts on changes)
npm run dev

# Run web-ui dev server
npm run web:dev

# Install all dependencies (root + web-ui)
npm run install:all
```

### Testing
```bash
# Run all tests
npm run test

# Run tests in watch mode
npm run test:watch

# Run web-ui tests
npm run web:test

# Run single test file
npx vitest run path/to/test.test.ts
```

### Code Quality
```bash
# Typecheck main codebase
npm run typecheck

# Typecheck web-ui
npm run web:typecheck

# Lint all code (uses Biome)
npm run lint

# Format all code
npm run format

# Full check (lint + typecheck + test)
npm run check
```

### Distribution
```bash
# Build and create a locally linkable package
npm run link

# Unlink global package
npm run unlink

# Run local build as if it were installed
npm run dogfood
```

## Architecture Overview

Kanban is a unified CLI and web interface for running multiple coding agents in parallel with task card management. The project has two main parts:

### Monorepo Structure
- **`src/`** - Node.js backend (TypeScript, ES modules)
  - `cli.ts` - Entry point for the `kanban` CLI command
  - `server/` - HTTP runtime server with tRPC, WebSocket, and static web UI
  - `trpc/` - tRPC router and API handlers (runtime-api, workspace-api, projects-api, hooks-api, dima-api)
  - `workspace/` - Git operations, worktree management, and workspace state
  - `terminal/` - PTY terminal session management
  - `cline-sdk/` - Boundary layer integrating with `@clinebot/*` npm packages
  - `dima/` - External Dima API integration client
  - `config/` - Runtime configuration storage and persistence
  - `state/` - Workspace context loading and management

- **`web-ui/`** - React frontend (Vite + TypeScript)
  - `src/App.tsx` - Main application entry
  - `src/components/` - UI components and dialogs
  - `src/state/` - Frontend state management (board-state, drag rules)
  - `src/hooks/` - React hooks including `useTaskEditor` for task editing flow
  - `src/terminal/` - Terminal UI component integrating xterm.js
  - `src/runtime/` - Runtime data fetching and tRPC client setup
  - `src/git-actions/` - Git operations UI (commit, PR, branch switching)
  - `src/stores/` - Reactive state stores

### Data Flow

1. **CLI Launch** → `cli.ts` starts runtime server → Opens browser to `localhost:PORT`
2. **tRPC Communication** → Backend exposes `/api/trpc/` endpoints → Frontend queries via `@trpc/client`
3. **Task Execution** → Cards in board columns → Click play → Creates git worktree → Spawns agent subprocess
4. **Agent Integration** → `cline-sdk/` layer wraps `@clinebot/core`, `@clinebot/agents`, `@clinebot/llms` packages
5. **Terminal I/O** → PTY sessions managed in `terminal/` → WebSocket bridge to xterm.js in browser
6. **State Updates** → Changes broadcast via WebSocket → React state updates → Board re-renders

### Key Architectural Patterns

- **Worktree Isolation**: Each task runs in an ephemeral git worktree `.worktrees/{taskId}/` with symlinks to `node_modules`
- **Dependency Chaining**: Cards can be linked (`fromTaskId` → `toTaskId`); completing one auto-starts linked tasks
- **Agent-agnostic**: Runtime supports multiple agents (claude, codex, gemini, opencode, droid, cline) via `src/core/agent-catalog.ts` detection
- **tRPC Boundaries**: All backend APIs defined in `src/core/api-contract.ts` (Zod schemas), implemented in `src/trpc/*`
- **Cline SDK Boundary**: Do not directly import from `@clinebot/*` in main code; use `src/cline-sdk/` layer instead
- **Dima Integration**: External work item management via `src/dima/dima-client.ts` with tRPC API at `src/trpc/dima-api.ts`

### Runtime Configuration

- Global config: `~/.cline/kanban/config.json` (agent selection, shortcuts, prompts, antStaffId)
- Project config: `{repo}/.cline/kanban/config.json` (project-specific shortcuts)
- Runtime config module: `src/config/runtime-config.ts` - handles loading, saving, and normalizing config
- Config persistence uses cross-platform file locking via `src/fs/locked-file-system.ts`

## Type Safety Patterns

- API contracts use Zod schemas in `src/core/api-contract.ts` → infer types with `z.infer<>`
- Dima API types in `src/dima/dima-types.ts`
- Web-ui types mirror runtime types but add React-specific props
- Never use `any` - upgrade dependencies instead if types are outdated
- Check `node_modules/` for external API type definitions rather than guessing

## Dima Integration

Dima is an external work item management service integrated as a first-class feature:

- **Configuration**: `antStaffId` in global config or `DIMA_API_TOKEN` env var
- **tRPC API**: `src/trpc/dima-api.ts` provides query, detail, sync, and import operations
- **Client**: `src/dima/dima-client.ts` handles HTTP requests with signature verification
- **Types**: `src/dima/dima-types.ts` defines request/response shapes
- **Task fields**: Board cards have `dimaId`, `syncDimaEnabled`, `syncDimaAt` for Dima linkage
- **Web UI**: `ImportFromDimaDialog` component for importing tasks from Dima service
- **Environment variables**:
  - `DIMA_API_BASE_URL` - Dima API endpoint (defaults from config)
  - `STAFF_ID` - Staff ID fallback for antStaffId
  - `DIMA_API_TOKEN` - Authentication token

## Important Constraints

- **NEVER commit unless user asks.** This is explicitly checked in AGENTS.md.
- Prefer direct process launches over interactive shell spawning for agent detection (avoid `zsh -i` on hot paths)
- Git operations should preserve uncommitted user changes in the base worktree
- Terminal sessions use `node-pty` - handle cleanup properly on worktree disposal
- Web share mode creates temporary users - do not persist to global config in share mode

## Runtime Agent Support

Runtime detects agents by checking PATH for installed commands:
- `claude` → Anthropic Claude Code CLI
- `codex` → OpenAI Codex
- `gemini` → Google_gemini (name varies)
- `opencode` → OpenCode agent
- `droid` → Droid agent
- `cline` → Cline (default, built-in)

Priority for auto-selection: `claude`, `codex` → others → fallback to `cline`

## Testing Notes

- Tests run in Node environment (no DOM, uses `jsdom` for web-ui tests)
- Unit tests are in `test/` directory
- Avoid booting full Cline SDK host in unit-style tests - use mocks or integration test approach
- CI Node 22 hanging tests were previously caused by live subprocess leakage in `runtime/cline-sdk/cline-task-session-service.test.ts`