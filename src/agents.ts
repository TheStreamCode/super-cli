/** Operating systems supported by platform-specific agent commands. */
export type CommandPlatform = 'windows' | 'macos' | 'linux';

/** A command shared by every OS or explicitly defined for each supported OS. */
export type PlatformCommand = string | Record<CommandPlatform, string>;

/** A packaged icon shared across themes or a dedicated light/dark pair. */
export type AgentIconPath = string | { light: string; dark: string };

/** A configured coding agent before its platform-specific commands are resolved. */
export interface AgentDefinition {
  id: string;
  label: string;
  command: PlatformCommand;
  icon?: string;
  iconPath?: AgentIconPath;
  installationDocumentationUrl?: string;
  env?: Record<string, string>;
  updateCommand?: PlatformCommand;
  versionCommand?: PlatformCommand;
}

/** A coding agent with commands resolved for the terminal environment. */
export interface Agent extends Omit<AgentDefinition, 'command' | 'updateCommand' | 'versionCommand'> {
  command: string;
  updateCommand?: string;
  versionCommand?: string;
}

function isAgent(value: unknown): value is Agent {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<Agent>;
  return typeof candidate.id === 'string'
    && typeof candidate.label === 'string'
    && typeof candidate.command === 'string';
}

/** Accepts both direct command arguments and agent nodes supplied by VS Code tree item menus. */
export function resolveCommandAgentArgument(argument: unknown): Agent | undefined {
  if (isAgent(argument)) {
    return argument;
  }

  if (!argument || typeof argument !== 'object') {
    return undefined;
  }

  const node = argument as { kind?: unknown; agent?: unknown };
  return node.kind === 'agent' && isAgent(node.agent) ? node.agent : undefined;
}

/** Resolves a command argument to the canonical agent from trusted effective configuration. */
export function resolveConfiguredCommandAgentArgument(
  argument: unknown,
  availableAgents: readonly Agent[],
): Agent | undefined {
  const candidate = resolveCommandAgentArgument(argument);
  return candidate ? availableAgents.find((agent) => agent.id === candidate.id) : undefined;
}

function onAllPlatforms(command: string): Record<CommandPlatform, string> {
  return { windows: command, macos: command, linux: command };
}

/** Built-in agent presets shipped with the extension. Users override them by reusing an id. */
export const BUILTIN_AGENTS: readonly AgentDefinition[] = [
  {
    id: 'claude',
    label: 'Claude Code',
    command: onAllPlatforms('claude'),
    icon: 'sparkle',
    iconPath: {
      light: 'media/agents/claude-light.svg',
      dark: 'media/agents/claude-dark.svg',
    },
    installationDocumentationUrl: 'https://code.claude.com/docs/en/setup',
    updateCommand: onAllPlatforms('claude update'),
    versionCommand: onAllPlatforms('claude --version'),
    // Super CLI is one extension for every CLI, so skip Claude Code's IDE extension
    // auto-install using its own official environment variable.
    env: { CLAUDE_CODE_IDE_SKIP_AUTO_INSTALL: '1' },
  },
  {
    id: 'codex',
    label: 'Codex CLI',
    command: onAllPlatforms('codex'),
    icon: 'rocket',
    iconPath: {
      light: 'media/agents/codex-light.svg',
      dark: 'media/agents/codex-dark.svg',
    },
    installationDocumentationUrl: 'https://learn.chatgpt.com/docs/codex/cli',
    updateCommand: onAllPlatforms('codex update'),
    versionCommand: onAllPlatforms('codex --version'),
  },
  {
    id: 'copilot',
    label: 'GitHub Copilot CLI',
    command: onAllPlatforms('copilot'),
    icon: 'github',
    iconPath: {
      light: 'media/agents/copilot-light.svg',
      dark: 'media/agents/copilot-dark.svg',
    },
    installationDocumentationUrl: 'https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli',
    updateCommand: onAllPlatforms('copilot update'),
    versionCommand: onAllPlatforms('copilot --version'),
  },
  {
    id: 'grok',
    label: 'Grok CLI',
    command: onAllPlatforms('grok'),
    icon: 'zap',
    iconPath: {
      light: 'media/agents/grok-light.svg',
      dark: 'media/agents/grok-dark.svg',
    },
    installationDocumentationUrl: 'https://docs.x.ai/build/overview',
    versionCommand: onAllPlatforms('grok --version'),
  },
  {
    id: 'kilo',
    label: 'Kilo CLI',
    command: onAllPlatforms('kilo'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/kilo-light.svg',
      dark: 'media/agents/kilo-dark.svg',
    },
    installationDocumentationUrl: 'https://kilo.ai/docs/code-with-ai/platforms/cli',
    updateCommand: onAllPlatforms('kilo upgrade'),
    versionCommand: onAllPlatforms('kilo --version'),
  },
  {
    id: 'kiro',
    label: 'Kiro CLI',
    command: onAllPlatforms('kiro-cli'),
    icon: 'sparkle-filled',
    iconPath: {
      light: 'media/agents/kiro-light.svg',
      dark: 'media/agents/kiro-dark.svg',
    },
    installationDocumentationUrl: 'https://kiro.dev/docs/cli/',
    // Kiro also downloads updates in the background and installs them when the CLI exits,
    // but it exposes this official command for an explicit, immediate update too.
    updateCommand: onAllPlatforms('kiro-cli update'),
    versionCommand: onAllPlatforms('kiro-cli --version'),
  },
  {
    id: 'openclaw',
    label: 'OpenClaw CLI',
    command: onAllPlatforms('openclaw chat'),
    icon: 'comment-discussion',
    iconPath: {
      light: 'media/agents/openclaw-light.svg',
      dark: 'media/agents/openclaw-dark.svg',
    },
    installationDocumentationUrl: 'https://docs.openclaw.ai/install',
    updateCommand: onAllPlatforms('openclaw update'),
    versionCommand: onAllPlatforms('openclaw --version'),
  },
  {
    id: 'antigravity',
    label: 'Antigravity CLI',
    command: onAllPlatforms('agy'),
    icon: 'star-full',
    iconPath: {
      light: 'media/agents/antigravity-light.svg',
      dark: 'media/agents/antigravity-dark.svg',
    },
    installationDocumentationUrl: 'https://antigravity.google/docs/cli/install',
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    command: onAllPlatforms('opencode'),
    icon: 'code',
    iconPath: {
      light: 'media/agents/opencode-light.svg',
      dark: 'media/agents/opencode-dark.svg',
    },
    installationDocumentationUrl: 'https://opencode.ai/docs/',
    updateCommand: onAllPlatforms('opencode upgrade'),
    versionCommand: onAllPlatforms('opencode --version'),
  },
  {
    id: 'command-code',
    label: 'Command Code',
    // Use the `command-code` alias, not `cmd`: on Windows `cmd` is intercepted as the Command Prompt.
    // `command-code` works on Windows, macOS, Linux, and WSL without that conflict.
    command: onAllPlatforms('command-code'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/command-code-light.svg',
      dark: 'media/agents/command-code-dark.svg',
    },
    installationDocumentationUrl: 'https://commandcode.ai/docs',
    // The npm package registers `cmd`, `cmdc`, `command-code`, and `commandcode` as identical
    // aliases for the same script, so `command-code update`/`--version` work like the docs'
    // `cmd update`/`cmd --version` without risking the Windows `cmd.exe` collision above.
    updateCommand: onAllPlatforms('command-code update'),
    versionCommand: onAllPlatforms('command-code --version'),
  },
  {
    id: 'cursor',
    label: 'Cursor CLI',
    command: onAllPlatforms('cursor-agent'),
    icon: 'edit',
    iconPath: {
      light: 'media/agents/cursor-light.svg',
      dark: 'media/agents/cursor-dark.svg',
    },
    installationDocumentationUrl: 'https://cursor.com/docs/cli/overview',
    updateCommand: onAllPlatforms('cursor-agent update'),
    versionCommand: onAllPlatforms('cursor-agent --version'),
  },
  {
    id: 'droid',
    label: 'Droid CLI',
    command: onAllPlatforms('droid'),
    icon: 'circuit-board',
    iconPath: {
      light: 'media/agents/droid-light.svg',
      dark: 'media/agents/droid-dark.svg',
    },
    installationDocumentationUrl: 'https://docs.factory.ai/cli/getting-started',
    updateCommand: onAllPlatforms('droid update'),
    versionCommand: onAllPlatforms('droid --version'),
  },
  {
    id: 'crush',
    label: 'Crush',
    command: onAllPlatforms('crush'),
    icon: 'flame',
    iconPath: {
      light: 'media/agents/crush-light.svg',
      dark: 'media/agents/crush-dark.svg',
    },
    installationDocumentationUrl: 'https://github.com/charmbracelet/crush',
    versionCommand: onAllPlatforms('crush --version'),
  },
  {
    // No updateCommand on purpose: Devin's docs only document an update path for Homebrew
    // (`brew upgrade --cask devin-cli`), and the CLI also installs via a curl script or winget. The
    // right command depends on how it was installed, not on the platform, so an update button here
    // would fail — or do something unexpected — for anyone who installed it a different way. No
    // versionCommand either: the official docs don't document one, so Agent Doctor reports it as
    // unavailable rather than guessing at `--version`.
    id: 'devin',
    label: 'Devin CLI',
    command: onAllPlatforms('devin'),
    icon: 'rocket',
    iconPath: {
      light: 'media/agents/devin-light.svg',
      dark: 'media/agents/devin-dark.svg',
    },
    installationDocumentationUrl: 'https://docs.devin.ai/cli',
  },
  {
    id: 'hermes',
    label: 'Hermes',
    command: onAllPlatforms('hermes'),
    icon: 'send',
    iconPath: {
      light: 'media/agents/hermes-light.svg',
      dark: 'media/agents/hermes-dark.svg',
    },
    installationDocumentationUrl: 'https://hermes-agent.nousresearch.com/docs/getting-started/installation',
    updateCommand: onAllPlatforms('hermes update'),
    versionCommand: onAllPlatforms('hermes --version'),
  },
  {
    id: 'mimo',
    label: 'MiMo Code',
    command: onAllPlatforms('mimo'),
    icon: 'beaker',
    iconPath: {
      light: 'media/agents/mimo-light.svg',
      dark: 'media/agents/mimo-dark.svg',
    },
    installationDocumentationUrl: 'https://mimo.xiaomi.com/mimocode/install',
  },
  {
    id: 'pi',
    label: 'Pi',
    command: onAllPlatforms('pi'),
    icon: 'pulse',
    iconPath: {
      light: 'media/agents/pi-light.svg',
      dark: 'media/agents/pi-dark.svg',
    },
    installationDocumentationUrl: 'https://pi.dev/docs/latest',
    // Bare `pi update` targets package sources; `--self` is Pi's documented, unambiguous
    // form for updating the pi CLI binary itself.
    updateCommand: onAllPlatforms('pi update --self'),
    versionCommand: onAllPlatforms('pi --version'),
  },
  {
    id: 'kimi',
    label: 'Kimi Code CLI',
    command: onAllPlatforms('kimi'),
    icon: 'comment-discussion',
    iconPath: {
      light: 'media/agents/kimi-light.svg',
      dark: 'media/agents/kimi-dark.svg',
    },
    installationDocumentationUrl: 'https://www.kimi.com/code/docs/en/kimi-code-cli/guides/getting-started.html',
    updateCommand: onAllPlatforms('kimi upgrade'),
    versionCommand: onAllPlatforms('kimi --version'),
  },
  {
    id: 'qoder',
    label: 'Qoder CLI',
    command: onAllPlatforms('qodercli'),
    icon: 'lightbulb',
    iconPath: {
      light: 'media/agents/qoder-light.svg',
      dark: 'media/agents/qoder-dark.svg',
    },
    installationDocumentationUrl: 'https://docs.qoder.com/en/cli/',
    updateCommand: onAllPlatforms('qodercli update'),
    versionCommand: onAllPlatforms('qodercli --version'),
  },
  {
    id: 'qwen',
    label: 'Qwen Code CLI',
    command: onAllPlatforms('qwen'),
    icon: 'globe',
    iconPath: {
      light: 'media/agents/qwen-light.svg',
      dark: 'media/agents/qwen-dark.svg',
    },
    installationDocumentationUrl: 'https://qwenlm.github.io/qwen-code-docs/en/users/quickstart',
    versionCommand: onAllPlatforms('qwen --version'),
    // Qwen Code updates itself via its own interactive `/update` slash command, not an
    // external CLI subcommand, so there is no updateCommand to run from a fresh terminal.
  },
  {
    id: 'amp',
    label: 'Amp',
    command: onAllPlatforms('amp'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/amp-light.svg',
      dark: 'media/agents/amp-dark.svg',
    },
    installationDocumentationUrl: 'https://ampcode.com/manual',
    updateCommand: onAllPlatforms('amp update'),
    // Amp's manual documents launch and self-update commands, but not a version command.
  },
  {
    id: 'openclaude',
    label: 'OpenClaude',
    command: onAllPlatforms('openclaude'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/openclaude-light.svg',
      dark: 'media/agents/openclaude-dark.svg',
    },
    installationDocumentationUrl: 'https://openclaude.gitlawb.com/docs/installation/',
    versionCommand: onAllPlatforms('openclaude --version'),
    // OpenClaude installs through npm or AUR, so updating must stay with the user's package manager.
  },
  {
    id: 'omp',
    label: 'Oh My Pi',
    command: onAllPlatforms('omp'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/omp-light.svg',
      dark: 'media/agents/omp-dark.svg',
    },
    installationDocumentationUrl: 'https://github.com/can1357/oh-my-pi#install',
    updateCommand: onAllPlatforms('omp update'),
    versionCommand: onAllPlatforms('omp --version'),
  },
  {
    id: 'goose',
    label: 'goose',
    command: onAllPlatforms('goose session'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/goose-light.svg',
      dark: 'media/agents/goose-dark.svg',
    },
    installationDocumentationUrl: 'https://goose-docs.ai/docs/getting-started/installation/',
    updateCommand: onAllPlatforms('goose update'),
    versionCommand: onAllPlatforms('goose --version'),
  },
  {
    id: 'auggie',
    label: 'Auggie CLI',
    command: onAllPlatforms('auggie'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/auggie-light.svg',
      dark: 'media/agents/auggie-dark.svg',
    },
    installationDocumentationUrl: 'https://docs.augmentcode.com/cli/overview',
    updateCommand: onAllPlatforms('auggie upgrade'),
    versionCommand: onAllPlatforms('auggie --version'),
  },
  {
    id: 'cline',
    label: 'Cline CLI',
    command: onAllPlatforms('cline'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/cline-light.svg',
      dark: 'media/agents/cline-dark.svg',
    },
    installationDocumentationUrl: 'https://docs.cline.bot/usage/cli-overview',
    updateCommand: onAllPlatforms('cline update'),
    versionCommand: onAllPlatforms('cline --version'),
  },
  {
    id: 'codebuff',
    label: 'Codebuff',
    command: onAllPlatforms('codebuff'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/codebuff-light.svg',
      dark: 'media/agents/codebuff-dark.svg',
    },
    installationDocumentationUrl: 'https://www.codebuff.com/docs/help/quick-start',
    versionCommand: onAllPlatforms('codebuff --version'),
    // Codebuff updates itself, so it does not need a separate update terminal.
  },
  {
    id: 'continue',
    label: 'Continue CLI',
    command: onAllPlatforms('cn'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/continue-light.svg',
      dark: 'media/agents/continue-dark.svg',
    },
    installationDocumentationUrl: 'https://docs.continue.dev/cli/quickstart',
    versionCommand: onAllPlatforms('cn --version'),
    // Continue installs through npm or a shell installer and has no package-manager-neutral updater.
  },
  {
    id: 'mistral-vibe',
    label: 'Mistral Vibe',
    command: onAllPlatforms('vibe'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/mistral-vibe-light.svg',
      dark: 'media/agents/mistral-vibe-dark.svg',
    },
    installationDocumentationUrl: 'https://github.com/mistralai/mistral-vibe#installation',
    updateCommand: onAllPlatforms('vibe --check-upgrade'),
    versionCommand: onAllPlatforms('vibe --version'),
  },
  {
    id: 'rovo-cli',
    label: 'Rovo CLI',
    command: onAllPlatforms('rovo'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/rovo-cli-light.svg',
      dark: 'media/agents/rovo-cli-dark.svg',
    },
    installationDocumentationUrl: 'https://community.atlassian.com/forums/discussion/3315222/introducing-rovo-cli-beta',
    updateCommand: onAllPlatforms('rovo upgrade'),
    versionCommand: onAllPlatforms('rovo --version'),
  },
  {
    id: 'rovo',
    label: 'Rovo Dev CLI',
    command: onAllPlatforms('acli rovodev run'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/rovo-light.svg',
      dark: 'media/agents/rovo-dark.svg',
    },
    installationDocumentationUrl: 'https://support.atlassian.com/rovo/docs/install-and-run-rovo-dev-cli-on-your-device/',
    // Rovo Dev is delivered by ACLI, so Agent Doctor reports the version of that host CLI.
    versionCommand: onAllPlatforms('acli --version'),
    // ACLI updates through different OS package managers or manual binary replacement.
  },
  {
    id: 'codearts',
    label: 'CodeArts Agent CLI',
    command: onAllPlatforms('codearts'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/codearts-light.svg',
      dark: 'media/agents/codearts-dark.svg',
    },
    installationDocumentationUrl: 'https://support.huaweicloud.com/intl/en-us/qs-codeartsagent/codeartsagent_qs_0004.html',
    updateCommand: onAllPlatforms('codearts upgrade'),
    versionCommand: onAllPlatforms('codearts --version'),
  },
  {
    id: 'codebuddy',
    label: 'CodeBuddy Code CLI',
    command: onAllPlatforms('codebuddy'),
    icon: 'terminal',
    iconPath: {
      light: 'media/agents/codebuddy-light.svg',
      dark: 'media/agents/codebuddy-dark.svg',
    },
    installationDocumentationUrl: 'https://www.codebuddy.ai/docs/cli/installation',
    updateCommand: onAllPlatforms('codebuddy update'),
    versionCommand: onAllPlatforms('codebuddy --version'),
  },
];

function isValidPlatformCommand(value: unknown): value is PlatformCommand {
  if (typeof value === 'string') {
    return value.trim().length > 0;
  }

  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<Record<CommandPlatform, unknown>>;
  return (['windows', 'macos', 'linux'] as const).every(
    (platform) => typeof candidate[platform] === 'string' && candidate[platform].trim().length > 0,
  );
}

function isValidAgentIconPath(value: unknown): value is AgentIconPath {
  if (typeof value === 'string') {
    return value.trim().length > 0;
  }

  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<Record<'light' | 'dark', unknown>>;
  return typeof candidate.light === 'string'
    && candidate.light.trim().length > 0
    && typeof candidate.dark === 'string'
    && candidate.dark.trim().length > 0;
}

function normalizeAgentEnvironment(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }

  const entries = Object.entries(value).filter(
    ([name, environmentValue]) => name.length > 0 && typeof environmentValue === 'string',
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** Returns a documentation URL that is safe to hand to the external browser. */
export function normalizeInstallationDocumentationUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && !parsed.username && !parsed.password
      ? trimmed
      : undefined;
  } catch {
    return undefined;
  }
}

/** Maps Node's host platform and the WSL setting to the command variant that will actually run. */
export function resolveCommandPlatform(nodePlatform: NodeJS.Platform, useWsl: boolean): CommandPlatform {
  if (nodePlatform === 'win32') {
    return useWsl ? 'linux' : 'windows';
  }

  return nodePlatform === 'darwin' ? 'macos' : 'linux';
}

/** Resolves one shared or platform-specific command for the selected terminal environment. */
export function resolvePlatformCommand(command: PlatformCommand, platform: CommandPlatform): string {
  return (typeof command === 'string' ? command : command[platform]).trim();
}

/** Resolves an agent definition into commands safe to pass to the active terminal. */
export function resolveAgentCommands(agent: AgentDefinition, platform: CommandPlatform): Agent {
  const { command, updateCommand, versionCommand, ...metadata } = agent;
  const resolved: Agent = {
    ...metadata,
    command: resolvePlatformCommand(command, platform),
  };

  if (updateCommand) {
    resolved.updateCommand = resolvePlatformCommand(updateCommand, platform);
  }
  if (versionCommand) {
    resolved.versionCommand = resolvePlatformCommand(versionCommand, platform);
  }

  return resolved;
}

/** Returns true when a value is a usable agent definition (non-empty id and commands). */
function isValidAgent(value: unknown): value is AgentDefinition {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<AgentDefinition>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    isValidPlatformCommand(candidate.command)
  );
}

/** Describes the safe missing-command prompt and its optional verified documentation link. */
export function getMissingAgentGuidance(agent: Agent): { message: string; documentationUrl?: string } {
  const documentationUrl = normalizeInstallationDocumentationUrl(agent.installationDocumentationUrl);
  if (documentationUrl) {
    return {
      message: `${agent.label} was not found. Open its official installation documentation?`,
      documentationUrl,
    };
  }

  return { message: `${agent.label} was not found. Check its command in settings.` };
}

/**
 * Merges built-in presets with user-defined agents.
 * User entries with a matching id override the built-in; new ids are appended.
 */
export function resolveAgents(
  builtins: readonly AgentDefinition[],
  userAgents: readonly AgentDefinition[] | undefined,
  useBuiltins: boolean,
): AgentDefinition[] {
  const byId = new Map<string, AgentDefinition>();

  if (useBuiltins) {
    for (const agent of builtins) {
      byId.set(agent.id, agent);
    }
  }

  if (Array.isArray(userAgents)) {
    for (const candidate of userAgents) {
      if (!isValidAgent(candidate)) {
        continue;
      }

      const existing = byId.get(candidate.id);
      const merged: AgentDefinition = { ...existing, ...candidate };
      const label = typeof candidate.label === 'string' ? candidate.label.trim() : existing?.label.trim();
      merged.label = label || merged.id;
      if (typeof merged.icon !== 'string' || merged.icon.trim().length === 0) {
        delete merged.icon;
      }
      if (merged.iconPath !== undefined && !isValidAgentIconPath(merged.iconPath)) {
        delete merged.iconPath;
      }
      const documentationUrl = normalizeInstallationDocumentationUrl(merged.installationDocumentationUrl);
      if (documentationUrl) {
        merged.installationDocumentationUrl = documentationUrl;
      } else {
        delete merged.installationDocumentationUrl;
      }
      const environment = normalizeAgentEnvironment(merged.env);
      if (environment) {
        merged.env = environment;
      } else {
        delete merged.env;
      }
      if (merged.updateCommand !== undefined && !isValidPlatformCommand(merged.updateCommand)) {
        delete merged.updateCommand;
      }
      if (merged.versionCommand !== undefined && !isValidPlatformCommand(merged.versionCommand)) {
        delete merged.versionCommand;
      }
      byId.set(candidate.id, merged);
    }
  }

  return [...byId.values()];
}

/** Hides selected built-in definitions before user overrides are merged. */
export function filterHiddenBuiltins(
  builtins: readonly AgentDefinition[],
  hiddenIds: readonly string[],
): AgentDefinition[] {
  const hidden = new Set(hiddenIds);

  return builtins.filter((agent) => !hidden.has(agent.id));
}
