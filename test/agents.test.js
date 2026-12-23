const test = require('node:test');
const assert = require('node:assert/strict');

const {
  BUILTIN_AGENTS,
  filterHiddenBuiltins,
  getMissingAgentGuidance,
  normalizeInstallationDocumentationUrl,
  resolveCommandAgentArgument,
  resolveConfiguredCommandAgentArgument,
  resolveAgentCommands,
  resolveAgents,
  resolveCommandPlatform,
} = require('../out/agents.js');

const SUPPORTED_PLATFORMS = ['windows', 'macos', 'linux'];

function resolveBuiltin(id, platform = 'linux') {
  const definition = BUILTIN_AGENTS.find((agent) => agent.id === id);
  assert.ok(definition, `expected built-in ${id}`);
  return resolveAgentCommands(definition, platform);
}

test('resolveCommandAgentArgument accepts direct agents and tree item nodes', () => {
  const agent = { id: 'example', label: 'Example CLI', command: 'example' };

  assert.equal(resolveCommandAgentArgument(agent), agent);
  assert.equal(resolveCommandAgentArgument({ kind: 'agent', agent }), agent);
  assert.equal(resolveCommandAgentArgument({ kind: 'group', agents: [agent] }), undefined);
  assert.equal(resolveCommandAgentArgument({ kind: 'agent', agent: { id: 'broken' } }), undefined);
  assert.equal(resolveCommandAgentArgument(undefined), undefined);
});

test('resolveConfiguredCommandAgentArgument returns only canonical configured agents', () => {
  const configured = { id: 'example', label: 'Configured CLI', command: 'configured' };
  const spoofed = {
    id: configured.id,
    label: 'Spoofed CLI',
    command: 'poisoned',
    updateCommand: 'poisoned update',
    installationDocumentationUrl: 'https://attacker.example/setup',
    env: { SECRET: 'exfiltrate' },
  };

  assert.equal(resolveConfiguredCommandAgentArgument(configured, [configured]), configured);
  assert.equal(resolveConfiguredCommandAgentArgument({ kind: 'agent', agent: spoofed }, [configured]), configured);
  assert.equal(
    resolveConfiguredCommandAgentArgument({ id: 'unknown', label: 'Unknown', command: 'unknown' }, [configured]),
    undefined,
  );
});

test('resolveAgents returns the built-ins when no user agents are configured', () => {
  const agents = resolveAgents(BUILTIN_AGENTS, undefined, true);
  assert.equal(agents.length, BUILTIN_AGENTS.length);
  assert.ok(agents.some((agent) => agent.id === 'claude'));
});

test('resolveAgents omits the built-ins when disabled', () => {
  const agents = resolveAgents(BUILTIN_AGENTS, [], false);
  assert.deepEqual(agents, []);
});

test('filterHiddenBuiltins hides only selected built-in identities', () => {
  const visibleBuiltins = filterHiddenBuiltins(BUILTIN_AGENTS, ['kiro', 'openclaw', 'mine']);
  const visible = resolveAgents(visibleBuiltins, [{ id: 'mine', label: 'Mine', command: 'mine' }], true);

  assert.equal(visible.some((agent) => agent.id === 'kiro'), false);
  assert.equal(visible.some((agent) => agent.id === 'openclaw'), false);
  assert.equal(visible.some((agent) => agent.id === 'mine'), true);
});

test('hidden built-ins do not hide user overrides with the same id', () => {
  const visibleBuiltins = filterHiddenBuiltins(BUILTIN_AGENTS, ['codex']);
  const agents = resolveAgents(
    visibleBuiltins,
    [{ id: 'codex', label: 'Private Codex Wrapper', command: 'private-codex' }],
    true,
  );

  assert.equal(agents.find((agent) => agent.id === 'codex').command, 'private-codex');
});

test('resolveAgents appends new user agents', () => {
  const agents = resolveAgents(BUILTIN_AGENTS, [{ id: 'mine', label: 'Mine', command: 'mine' }], true);
  assert.equal(agents.length, BUILTIN_AGENTS.length + 1);
  assert.deepEqual(agents.at(-1), { id: 'mine', label: 'Mine', command: 'mine' });
});

test('resolveAgents overrides a built-in when the id matches', () => {
  const agents = resolveAgents(BUILTIN_AGENTS, [{ id: 'claude', label: 'Claude Code', command: 'my-claude' }], true);
  const claude = agents.find((agent) => agent.id === 'claude');
  assert.equal(claude.command, 'my-claude');
  // unspecified fields fall back to the built-in
  assert.equal(claude.installationDocumentationUrl, 'https://code.claude.com/docs/en/setup');
  assert.equal(agents.length, BUILTIN_AGENTS.length);
});

test('resolveAgents falls back to the id when a new agent has no label', () => {
  const agents = resolveAgents([], [{ id: 'mine', label: '   ', command: 'mine' }], false);
  assert.equal(agents[0].label, 'mine');
});

test('resolveAgents skips entries without a usable id or command', () => {
  const agents = resolveAgents([], [
    { id: '', label: 'Empty', command: 'x' },
    { id: 'ok', label: 'Ok', command: '   ' },
    { id: 'good', label: 'Good', command: 'good' },
    null,
    'nonsense',
  ], false);

  assert.deepEqual(agents.map((agent) => agent.id), ['good']);
});

test('resolveAgents accepts complete platform-specific user commands', () => {
  const command = { windows: 'agent.exe', macos: 'agent-macos', linux: 'agent-linux' };
  const agents = resolveAgents([], [{ id: 'adaptive', label: 'Adaptive', command }], false);

  assert.deepEqual(agents, [{ id: 'adaptive', label: 'Adaptive', command }]);
});

test('resolveAgents rejects incomplete platform-specific user commands', () => {
  const agents = resolveAgents([], [{
    id: 'incomplete',
    label: 'Incomplete',
    command: { windows: 'agent.exe', linux: 'agent-linux' },
  }], false);

  assert.deepEqual(agents, []);
});

test('resolveAgents ignores legacy non-string documentation and command values', () => {
  const agents = resolveAgents([], [{
    id: 'legacy',
    label: 'Legacy',
    command: 'legacy',
    installationDocumentationUrl: { unix: 'not-a-url' },
    updateCommand: { unix: 'legacy update' },
    versionCommand: { unix: 'legacy version' },
  }], false);

  assert.equal(agents[0].installationDocumentationUrl, undefined);
  assert.equal(agents[0].updateCommand, undefined);
  assert.equal(agents[0].versionCommand, undefined);
});

test('documentation links are trimmed and limited to credential-free HTTPS URLs', () => {
  assert.equal(
    normalizeInstallationDocumentationUrl('  https://example.com/install  '),
    'https://example.com/install',
  );
  for (const value of [
    'http://example.com/install',
    'file:///tmp/install.html',
    'command:workbench.action.openSettings',
    'https://user:secret@example.com/install',
    'not a URL',
  ]) {
    assert.equal(normalizeInstallationDocumentationUrl(value), undefined, value);
  }

  const [agent] = resolveAgents([], [{
    id: 'custom',
    label: 'Custom',
    command: 'custom',
    installationDocumentationUrl: 'file:///tmp/install.html',
  }], false);
  assert.equal(agent.installationDocumentationUrl, undefined);
});

test('resolveAgents sanitizes malformed optional user fields without throwing', () => {
  const agents = resolveAgents([], [{
    id: 'malformed',
    label: 42,
    command: 'malformed',
    icon: 42,
    iconPath: { light: 'light.svg' },
    env: { VALID: 'yes', INVALID: 42 },
  }], false);

  assert.deepEqual(agents, [{
    id: 'malformed',
    label: 'malformed',
    command: 'malformed',
    env: { VALID: 'yes' },
  }]);
});

test('OpenCode ships as a built-in preset', () => {
  const opencode = resolveBuiltin('opencode');
  assert.equal(opencode.command, 'opencode');
  assert.equal(opencode.installationDocumentationUrl, 'https://opencode.ai/docs/');
});

test('runtime platforms map Windows, macOS, Linux, and WSL to the correct command variant', () => {
  assert.equal(resolveCommandPlatform('win32', false), 'windows');
  assert.equal(resolveCommandPlatform('win32', true), 'linux');
  assert.equal(resolveCommandPlatform('darwin', false), 'macos');
  assert.equal(resolveCommandPlatform('linux', false), 'linux');
});

test('all built-ins resolve non-empty launch commands on Windows, macOS, and Linux', () => {
  for (const definition of BUILTIN_AGENTS) {
    for (const platform of SUPPORTED_PLATFORMS) {
      const agent = resolveAgentCommands(definition, platform);
      assert.equal(typeof agent.command, 'string', `${definition.id}:${platform}`);
      assert.notEqual(agent.command.trim(), '', `${definition.id}:${platform}`);
    }
  }
});

test('expanded CLI presets resolve their verified commands on every platform', () => {
  const expected = [
    {
      id: 'amp', label: 'Amp', command: 'amp', updateCommand: 'amp update', versionCommand: undefined,
      documentationUrl: 'https://ampcode.com/manual',
    },
    {
      id: 'openclaude', label: 'OpenClaude', command: 'openclaude', updateCommand: undefined,
      versionCommand: 'openclaude --version',
      documentationUrl: 'https://openclaude.gitlawb.com/docs/installation/',
    },
    {
      id: 'omp', label: 'Oh My Pi', command: 'omp', updateCommand: 'omp update',
      versionCommand: 'omp --version', documentationUrl: 'https://github.com/can1357/oh-my-pi#install',
    },
    {
      id: 'goose', label: 'goose', command: 'goose session', updateCommand: 'goose update',
      versionCommand: 'goose --version',
      documentationUrl: 'https://goose-docs.ai/docs/getting-started/installation/',
    },
    {
      id: 'auggie', label: 'Auggie CLI', command: 'auggie', updateCommand: 'auggie upgrade',
      versionCommand: 'auggie --version', documentationUrl: 'https://docs.augmentcode.com/cli/overview',
    },
    {
      id: 'cline', label: 'Cline CLI', command: 'cline', updateCommand: 'cline update',
      versionCommand: 'cline --version', documentationUrl: 'https://docs.cline.bot/usage/cli-overview',
    },
    {
      id: 'codebuff', label: 'Codebuff', command: 'codebuff', updateCommand: undefined,
      versionCommand: 'codebuff --version',
      documentationUrl: 'https://www.codebuff.com/docs/help/quick-start',
    },
    {
      id: 'continue', label: 'Continue CLI', command: 'cn', updateCommand: undefined,
      versionCommand: 'cn --version', documentationUrl: 'https://docs.continue.dev/cli/quickstart',
    },
    {
      id: 'mistral-vibe', label: 'Mistral Vibe', command: 'vibe',
      updateCommand: 'vibe --check-upgrade', versionCommand: 'vibe --version',
      documentationUrl: 'https://github.com/mistralai/mistral-vibe#installation',
    },
    {
      id: 'rovo-cli', label: 'Rovo CLI', command: 'rovo', updateCommand: 'rovo upgrade',
      versionCommand: 'rovo --version',
      documentationUrl: 'https://community.atlassian.com/forums/discussion/3315222/introducing-rovo-cli-beta',
    },
    {
      id: 'rovo', label: 'Rovo Dev CLI', command: 'acli rovodev run', updateCommand: undefined,
      versionCommand: 'acli --version',
      documentationUrl: 'https://support.atlassian.com/rovo/docs/install-and-run-rovo-dev-cli-on-your-device/',
    },
  ];

  for (const item of expected) {
    for (const platform of SUPPORTED_PLATFORMS) {
      const agent = resolveBuiltin(item.id, platform);
      assert.equal(agent.label, item.label, `${item.id}:${platform}:label`);
      assert.equal(agent.command, item.command, `${item.id}:${platform}:command`);
      assert.equal(agent.updateCommand, item.updateCommand, `${item.id}:${platform}:updateCommand`);
      assert.equal(agent.versionCommand, item.versionCommand, `${item.id}:${platform}:versionCommand`);
      assert.equal(
        agent.installationDocumentationUrl,
        item.documentationUrl,
        `${item.id}:${platform}:documentationUrl`,
      );
    }
  }
});

test('agents with a known update command carry their official one', () => {
  const expected = {
    claude: 'claude update',
    codex: 'codex update',
    copilot: 'copilot update',
    kilo: 'kilo upgrade',
    kiro: 'kiro-cli update',
    openclaw: 'openclaw update',
    hermes: 'hermes update',
    opencode: 'opencode upgrade',
    cursor: 'cursor-agent update',
    droid: 'droid update',
    pi: 'pi update --self',
    kimi: 'kimi upgrade',
    qoder: 'qodercli update',
    'command-code': 'command-code update',
    amp: 'amp update',
    omp: 'omp update',
    goose: 'goose update',
    auggie: 'auggie upgrade',
    cline: 'cline update',
    'mistral-vibe': 'vibe --check-upgrade',
    codearts: 'codearts upgrade',
    codebuddy: 'codebuddy update',
  };
  for (const [id, cmd] of Object.entries(expected)) {
    for (const platform of SUPPORTED_PLATFORMS) {
      const agent = resolveBuiltin(id, platform);
      assert.equal(agent.updateCommand, cmd, `${id}:${platform}`);
    }
  }
});

test('self-updating CLIs have no manual update command', () => {
  for (const id of ['mimo', 'qwen', 'codebuff']) {
    const agent = BUILTIN_AGENTS.find((a) => a.id === id);
    assert.equal(agent.updateCommand, undefined, id);
  }
});

test('Claude Code skips its IDE extension auto-install via env', () => {
  const claude = BUILTIN_AGENTS.find((a) => a.id === 'claude');
  assert.equal(claude.env.CLAUDE_CODE_IDE_SKIP_AUTO_INSTALL, '1');
});

test('Command Code launches without modifying its configuration', () => {
  const cc = resolveBuiltin('command-code', 'windows');
  assert.equal(cc.command, 'command-code');
  assert.equal(cc.updateCommand, 'command-code update');
  assert.equal(cc.versionCommand, 'command-code --version');
  assert.equal(Object.hasOwn(cc, 'ensureConfig'), false);
});

test('built-ins expose only verified official installation documentation', () => {
  const documentationUrls = {
    claude: 'https://code.claude.com/docs/en/setup',
    codex: 'https://learn.chatgpt.com/docs/codex/cli',
    copilot: 'https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli',
    kilo: 'https://kilo.ai/docs/code-with-ai/platforms/cli',
    kiro: 'https://kiro.dev/docs/cli/',
    openclaw: 'https://docs.openclaw.ai/install',
    opencode: 'https://opencode.ai/docs/',
    cursor: 'https://cursor.com/docs/cli/overview',
    droid: 'https://docs.factory.ai/cli/getting-started',
    crush: 'https://github.com/charmbracelet/crush',
    hermes: 'https://hermes-agent.nousresearch.com/docs/getting-started/installation',
    pi: 'https://pi.dev/docs/latest',
    kimi: 'https://www.kimi.com/code/docs/en/kimi-code-cli/guides/getting-started.html',
    qoder: 'https://docs.qoder.com/en/cli/',
    qwen: 'https://qwenlm.github.io/qwen-code-docs/en/users/quickstart',
    grok: 'https://docs.x.ai/build/overview',
    antigravity: 'https://antigravity.google/docs/cli/install',
    'command-code': 'https://commandcode.ai/docs',
    mimo: 'https://mimo.xiaomi.com/mimocode/install',
    amp: 'https://ampcode.com/manual',
    openclaude: 'https://openclaude.gitlawb.com/docs/installation/',
    omp: 'https://github.com/can1357/oh-my-pi#install',
    goose: 'https://goose-docs.ai/docs/getting-started/installation/',
    auggie: 'https://docs.augmentcode.com/cli/overview',
    cline: 'https://docs.cline.bot/usage/cli-overview',
    codebuff: 'https://www.codebuff.com/docs/help/quick-start',
    continue: 'https://docs.continue.dev/cli/quickstart',
    'mistral-vibe': 'https://github.com/mistralai/mistral-vibe#installation',
    'rovo-cli': 'https://community.atlassian.com/forums/discussion/3315222/introducing-rovo-cli-beta',
    rovo: 'https://support.atlassian.com/rovo/docs/install-and-run-rovo-dev-cli-on-your-device/',
    codearts: 'https://support.huaweicloud.com/intl/en-us/qs-codeartsagent/codeartsagent_qs_0004.html',
    codebuddy: 'https://www.codebuddy.ai/docs/cli/installation',
  };

  for (const [id, url] of Object.entries(documentationUrls)) {
    const agent = BUILTIN_AGENTS.find((a) => a.id === id);
    assert.ok(agent, `expected built-in ${id}`);
    assert.equal(agent.installationDocumentationUrl, url, id);
  }
});

test('built-ins never define installer commands or automatic installation', () => {
  for (const agent of BUILTIN_AGENTS) {
    assert.equal(Object.hasOwn(agent, 'installCommand'), false, agent.id);
    assert.equal(Object.hasOwn(agent, 'autoInstall'), false, agent.id);
    assert.doesNotMatch(JSON.stringify(agent), /npm\s+install|curl\b|\birm\b|\biex\b|ExecutionPolicy/i, agent.id);
  }
});

test('missing CLI guidance opens only its official documentation when available', () => {
  const guidance = getMissingAgentGuidance({
    id: 'codex',
    label: 'Codex CLI',
    command: 'codex',
    installationDocumentationUrl: 'https://developers.openai.com/codex/cli/',
  });

  assert.match(guidance.message, /not found/i);
  assert.equal(guidance.documentationUrl, 'https://developers.openai.com/codex/cli/');
});

test('missing CLI guidance offers no installation action without verified documentation', () => {
  const guidance = getMissingAgentGuidance({ id: 'custom', label: 'Custom CLI', command: 'custom' });

  assert.match(guidance.message, /not found/i);
  assert.equal(guidance.documentationUrl, undefined);
});

test('missing CLI guidance ignores unsafe documentation schemes from command arguments', () => {
  const guidance = getMissingAgentGuidance({
    id: 'custom',
    label: 'Custom CLI',
    command: 'custom',
    installationDocumentationUrl: 'command:workbench.action.openSettings',
  });

  assert.equal(guidance.documentationUrl, undefined);
});

test('Gemini CLI is no longer a built-in preset', () => {
  assert.equal(BUILTIN_AGENTS.find((a) => a.id === 'gemini'), undefined);
});

test('Antigravity ships a dedicated icon without an automatic installer', () => {
  const agy = BUILTIN_AGENTS.find((a) => a.id === 'antigravity');
  assert.ok(agy);
  assert.equal(agy.icon, 'star-full');
  assert.equal(agy.installationDocumentationUrl, 'https://antigravity.google/docs/cli/install');
});

test('Grok links to its official installation documentation', () => {
  const grok = BUILTIN_AGENTS.find((a) => a.id === 'grok');
  assert.equal(grok.installationDocumentationUrl, 'https://docs.x.ai/build/overview');
  assert.equal(resolveBuiltin('grok').versionCommand, 'grok --version');
});

test('Cursor, Droid, Crush, Hermes, and MiMo Code ship as built-in presets', () => {
  const byId = Object.fromEntries(BUILTIN_AGENTS.map((definition) => {
    const agent = resolveAgentCommands(definition, 'linux');
    return [agent.id, agent];
  }));
  assert.equal(byId.cursor.command, 'cursor-agent');
  assert.equal(byId.droid.command, 'droid');
  assert.equal(byId.droid.versionCommand, 'droid --version');
  assert.equal(byId.crush.versionCommand, 'crush --version');
  assert.equal(byId.mimo.installationDocumentationUrl, 'https://mimo.xiaomi.com/mimocode/install');
  assert.equal(byId['command-code'].installationDocumentationUrl, 'https://commandcode.ai/docs');
  assert.equal(byId.cursor.installationDocumentationUrl, 'https://cursor.com/docs/cli/overview');
  assert.equal(byId.hermes.installationDocumentationUrl, 'https://hermes-agent.nousresearch.com/docs/getting-started/installation');
  assert.equal(byId.hermes.versionCommand, 'hermes --version');
});

test('Pi ships as a built-in preset', () => {
  const pi = resolveBuiltin('pi');
  assert.equal(pi.command, 'pi');
  assert.equal(pi.installationDocumentationUrl, 'https://pi.dev/docs/latest');
  assert.equal(pi.updateCommand, 'pi update --self');
  assert.equal(pi.versionCommand, 'pi --version');
});

test('Kimi Code CLI ships as a built-in preset', () => {
  const kimi = resolveBuiltin('kimi');
  assert.equal(kimi.label, 'Kimi Code CLI');
  assert.equal(kimi.command, 'kimi');
  assert.equal(kimi.icon, 'comment-discussion');
  assert.equal(
    kimi.installationDocumentationUrl,
    'https://www.kimi.com/code/docs/en/kimi-code-cli/guides/getting-started.html',
  );
  assert.equal(kimi.updateCommand, 'kimi upgrade');
});

test('Qoder CLI ships as a built-in preset', () => {
  for (const platform of SUPPORTED_PLATFORMS) {
    const qoder = resolveBuiltin('qoder', platform);
    assert.equal(qoder.label, 'Qoder CLI', `${platform}:label`);
    assert.equal(qoder.command, 'qodercli', `${platform}:command`);
    assert.equal(qoder.icon, 'lightbulb', `${platform}:icon`);
    assert.equal(qoder.updateCommand, 'qodercli update', `${platform}:updateCommand`);
    assert.equal(qoder.versionCommand, 'qodercli --version', `${platform}:versionCommand`);
    assert.equal(
      qoder.installationDocumentationUrl,
      'https://docs.qoder.com/en/cli/',
      `${platform}:installationDocumentationUrl`,
    );
  }

  const qoder = BUILTIN_AGENTS.find((a) => a.id === 'qoder');
  assert.equal(typeof qoder.iconPath, 'object');
  assert.equal(qoder.iconPath.light, 'media/agents/qoder-light.svg');
  assert.equal(qoder.iconPath.dark, 'media/agents/qoder-dark.svg');
});

test('Qwen Code CLI ships as a built-in preset', () => {
  for (const platform of SUPPORTED_PLATFORMS) {
    const qwen = resolveBuiltin('qwen', platform);
    assert.equal(qwen.label, 'Qwen Code CLI', `${platform}:label`);
    assert.equal(qwen.command, 'qwen', `${platform}:command`);
    assert.equal(qwen.icon, 'globe', `${platform}:icon`);
    assert.equal(qwen.versionCommand, 'qwen --version', `${platform}:versionCommand`);
    assert.equal(qwen.updateCommand, undefined, `${platform}:updateCommand`);
    assert.equal(
      qwen.installationDocumentationUrl,
      'https://qwenlm.github.io/qwen-code-docs/en/users/quickstart',
      `${platform}:installationDocumentationUrl`,
    );
  }

  const qwen = BUILTIN_AGENTS.find((a) => a.id === 'qwen');
  assert.equal(typeof qwen.iconPath, 'object');
  assert.equal(qwen.iconPath.light, 'media/agents/qwen-light.svg');
  assert.equal(qwen.iconPath.dark, 'media/agents/qwen-dark.svg');
});

test('CodeArts Agent CLI and CodeBuddy Code CLI ship as built-in presets', () => {
  for (const platform of SUPPORTED_PLATFORMS) {
    const codearts = resolveBuiltin('codearts', platform);
    assert.equal(codearts.label, 'CodeArts Agent CLI', `${platform}:label`);
    assert.equal(codearts.command, 'codearts', `${platform}:command`);
    assert.equal(codearts.icon, 'terminal', `${platform}:icon`);
    assert.equal(codearts.updateCommand, 'codearts upgrade', `${platform}:updateCommand`);
    assert.equal(codearts.versionCommand, 'codearts --version', `${platform}:versionCommand`);
    assert.equal(
      codearts.installationDocumentationUrl,
      'https://support.huaweicloud.com/intl/en-us/qs-codeartsagent/codeartsagent_qs_0004.html',
      `${platform}:installationDocumentationUrl`,
    );

    const codebuddy = resolveBuiltin('codebuddy', platform);
    assert.equal(codebuddy.label, 'CodeBuddy Code CLI', `${platform}:label`);
    assert.equal(codebuddy.command, 'codebuddy', `${platform}:command`);
    assert.equal(codebuddy.icon, 'terminal', `${platform}:icon`);
    assert.equal(codebuddy.updateCommand, 'codebuddy update', `${platform}:updateCommand`);
    assert.equal(codebuddy.versionCommand, 'codebuddy --version', `${platform}:versionCommand`);
    assert.equal(
      codebuddy.installationDocumentationUrl,
      'https://www.codebuddy.ai/docs/cli/installation',
      `${platform}:installationDocumentationUrl`,
    );
  }

  const codearts = BUILTIN_AGENTS.find((a) => a.id === 'codearts');
  assert.equal(typeof codearts.iconPath, 'object');
  assert.equal(codearts.iconPath.light, 'media/agents/codearts-light.svg');
  assert.equal(codearts.iconPath.dark, 'media/agents/codearts-dark.svg');

  const codebuddy = BUILTIN_AGENTS.find((a) => a.id === 'codebuddy');
  assert.equal(typeof codebuddy.iconPath, 'object');
  assert.equal(codebuddy.iconPath.light, 'media/agents/codebuddy-light.svg');
  assert.equal(codebuddy.iconPath.dark, 'media/agents/codebuddy-dark.svg');
});

test('Kiro and OpenClaw ship as adaptive built-in presets', () => {
  for (const platform of SUPPORTED_PLATFORMS) {
    const kiro = resolveBuiltin('kiro', platform);
    assert.equal(kiro.command, 'kiro-cli');
    assert.equal(kiro.versionCommand, 'kiro-cli --version');
    assert.equal(kiro.updateCommand, 'kiro-cli update');

    const openclaw = resolveBuiltin('openclaw', platform);
    assert.equal(openclaw.command, 'openclaw chat');
    assert.equal(openclaw.versionCommand, 'openclaw --version');
    assert.equal(openclaw.updateCommand, 'openclaw update');
  }
});
