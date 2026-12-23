const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BUILTIN_AGENTS } = require('../out/agents.js');

const rootDir = path.resolve(__dirname, '..');
const PNG_SIGNATURE_SIZE = 8;

function readText(relativePath) {
  return fs.readFileSync(path.join(rootDir, relativePath), 'utf8');
}

function readPackageJson() {
  return JSON.parse(readText('package.json'));
}

function readPngSize(relativePath) {
  const fileBuffer = fs.readFileSync(path.join(rootDir, relativePath));
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  assert.deepEqual(fileBuffer.subarray(0, PNG_SIGNATURE_SIZE), pngSignature);

  return {
    width: fileBuffer.readUInt32BE(16),
    height: fileBuffer.readUInt32BE(20),
  };
}

// Block comments, then whole-line `//` comments. Anchoring to the start of a line keeps `https://`
// inside a string literal from truncating the code that follows it.
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
}

function listMarkdownFiles(relativeDirectory) {
  const absoluteDirectory = path.join(rootDir, relativeDirectory);
  return fs.readdirSync(absoluteDirectory, { withFileTypes: true }).flatMap((entry) => {
    const relativePath = path.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) {
      return listMarkdownFiles(relativePath);
    }
    return entry.isFile() && entry.name.endsWith('.md') ? [relativePath] : [];
  });
}

test('package metadata uses Super CLI branding', () => {
  const packageJson = readPackageJson();

  assert.equal(packageJson.name, 'vscode-super-cli');
  assert.match(packageJson.displayName, /^Super CLI/);
  assert.equal(packageJson.publisher, 'mikesoft');
  assert.equal(packageJson.icon, 'media/icon.png');
  assert.equal(packageJson.main, './out/extension.js');
  assert.deepEqual(packageJson.activationEvents, [
    'onView:superCli.agents',
    'onCommand:superCli.launch',
    'onCommand:superCli.launchFavorite',
    'onCommand:superCli.manageBuiltins',
    'onCommand:superCli.runDoctor',
    'onCommand:superCli.openSettings',
  ]);
  assert.equal(packageJson.contributes.configuration.title, 'Super CLI');
});

test('Marketplace discovery metadata stays concise, relevant, and non-duplicative', () => {
  const packageJson = readPackageJson();
  const requiredKeywords = [
    'ai coding agent',
    'claude code',
    'codex cli',
    'copilot cli',
    'google antigravity',
    'antigravity cli',
    'kiro cli',
    'openclaw cli',
    'vscode ai',
  ];

  assert.ok(packageJson.displayName.length <= 60);
  assert.match(packageJson.displayName, /Claude Code/);
  assert.match(packageJson.displayName, /Codex/);
  assert.ok(packageJson.description.length <= 160);
  assert.match(packageJson.description, /VS Code/);
  assert.ok(packageJson.keywords.length <= 30);
  assert.equal(new Set(packageJson.keywords).size, packageJson.keywords.length);
  for (const keyword of requiredKeywords) {
    assert.ok(packageJson.keywords.includes(keyword), keyword);
  }
  assert.equal(packageJson.repository, 'github:TheStreamCode/super-cli');
  assert.equal(packageJson.bugs.url, 'https://github.com/TheStreamCode/super-cli/issues');
  assert.equal(packageJson.homepage, 'https://marketplace.visualstudio.com/items?itemName=mikesoft.vscode-super-cli');
});

test('release metadata uses one consistent version', () => {
  const packageJson = readPackageJson();
  const packageLock = JSON.parse(readText('package-lock.json'));
  const citation = readText('CITATION.cff');
  const changelog = readText('CHANGELOG.md');

  assert.equal(packageLock.version, packageJson.version);
  assert.equal(packageLock.packages[''].version, packageJson.version);
  assert.ok(citation.includes(`version: "${packageJson.version}"`));
  assert.ok(changelog.includes(`## [${packageJson.version}]`));
});

test('package declares the launcher commands', () => {
  const packageJson = readPackageJson();
  const commands = packageJson.contributes.commands.map((command) => command.command);

  assert.deepEqual(commands, [
    'superCli.launch',
    'superCli.launchAgent',
    'superCli.launchFavorite',
    'superCli.setFavorite',
    'superCli.unsetFavorite',
    'superCli.updateAgent',
    'superCli.openAgentDocumentation',
    'superCli.revealSession',
    'superCli.stopSession',
    'superCli.restartSession',
    'superCli.stopAllSessions',
    'superCli.updateAllAgents',
    'superCli.enableBuiltins',
    'superCli.manageBuiltins',
    'superCli.runDoctor',
    'superCli.refresh',
    'superCli.openSettings',
  ]);
});

test('package binds Launch Favorite Agent to Ctrl+Alt+A', () => {
  const packageJson = readPackageJson();
  const binding = packageJson.contributes.keybindings.find(
    (entry) => entry.command === 'superCli.launchFavorite',
  );

  assert.ok(binding);
  assert.equal(binding.key, 'ctrl+alt+a');
  assert.equal(binding.mac, 'cmd+alt+a');
});

test('package contributes the sidebar view and agents tree', () => {
  const packageJson = readPackageJson();

  assert.equal(packageJson.contributes.viewsContainers.activitybar[0].id, 'superCli');
  assert.equal(packageJson.contributes.views.superCli[0].id, 'superCli.agents');
  assert.equal(packageJson.contributes.viewsWelcome[0].view, 'superCli.agents');
  assert.match(packageJson.contributes.viewsWelcome[0].contents, /superCli\.enableBuiltins/);
});

test('sidebar inline actions never target status group headers', () => {
  const packageJson = readPackageJson();
  const inlineItems = packageJson.contributes.menus['view/item/context'];

  for (const item of inlineItems) {
    const regexSource = item.when.match(/viewItem =~ \/(.+)\/$/)?.[1];
    assert.ok(regexSource, item.command);
    assert.equal(new RegExp(regexSource).test('super-cli-group'), false, item.command);
    assert.equal(new RegExp(regexSource).test('agent-group'), false, item.command);
  }
});

test('running-group bulk actions and session actions target the right context values', () => {
  const packageJson = readPackageJson();
  const inlineItems = packageJson.contributes.menus['view/item/context'];
  const byCommand = (command) => inlineItems.find((item) => item.command === command);
  const regexFor = (command) => new RegExp(byCommand(command).when.match(/viewItem =~ \/(.+)\/$/)[1]);

  assert.ok(regexFor('superCli.stopAllSessions').test('super-cli-running-group'));
  assert.ok(regexFor('superCli.restartSession').test('session-running'));
  assert.ok(regexFor('superCli.stopSession').test('session-running'));
  assert.equal(regexFor('superCli.stopAllSessions').test('session-running'), false);
  assert.equal(regexFor('superCli.restartSession').test('super-cli-running-group'), false);
});

test('agents setting is machine-scoped and security restricted', () => {
  const packageJson = readPackageJson();
  const properties = packageJson.contributes.configuration.properties;

  assert.equal(properties['superCli.agents'].type, 'array');
  assert.equal(properties['superCli.agents'].scope, 'machine');
  assert.equal(properties['superCli.agents'].items.additionalProperties, false);
  assert.equal(properties['superCli.useBuiltins'].default, true);
  assert.equal(properties['superCli.hiddenBuiltins'].scope, 'machine');
  assert.deepEqual(
    properties['superCli.hiddenBuiltins'].items.enum,
    BUILTIN_AGENTS.map((agent) => agent.id),
  );
  assert.equal(properties['superCli.favoriteAgents'].type, 'array');
  assert.equal(properties['superCli.favoriteAgents'].scope, 'machine');
  assert.equal(properties['superCli.favoriteAgent'].type, 'string');
  assert.equal(properties['superCli.favoriteAgent'].scope, 'machine');
  assert.ok(properties['superCli.favoriteAgent'].markdownDeprecationMessage.includes('favoriteAgents'));
  assert.deepEqual(properties['superCli.agents'].items.required, ['id', 'label', 'command']);
  assert.deepEqual(packageJson.capabilities.untrustedWorkspaces.restrictedConfigurations, ['superCli.agents']);
  const idDescription = properties['superCli.agents'].items.properties.id.description;
  const builtinsDescription = properties['superCli.useBuiltins'].description;
  for (const agent of BUILTIN_AGENTS) {
    assert.ok(idDescription.includes(agent.id), agent.id);
    assert.ok(builtinsDescription.includes(agent.label), agent.label);
  }
  assert.ok(packageJson.keywords.includes('kimi code'));
  assert.ok(packageJson.keywords.includes('kiro'));
  assert.ok(packageJson.keywords.includes('openclaw'));
});

test('agent settings do not permit automatic CLI installation', () => {
  const properties = readPackageJson().contributes.configuration.properties['superCli.agents'].items.properties;

  assert.equal(Object.hasOwn(properties, 'installCommand'), false);
  assert.equal(Object.hasOwn(properties, 'autoInstall'), false);
  assert.equal(properties.installationDocumentationUrl.type, 'string');
  assert.equal(properties.installationDocumentationUrl.format, 'uri');
  assert.equal(properties.installationDocumentationUrl.pattern, '^https://');
  assert.match(properties.installationDocumentationUrl.description, /official HTTPS installation documentation/i);
  for (const field of ['command', 'updateCommand', 'versionCommand']) {
    const platformVariant = properties[field].oneOf.find((schema) => schema.type === 'object');
    assert.ok(properties[field].oneOf.some((schema) => schema.type === 'string'), field);
    assert.deepEqual(platformVariant.required, ['windows', 'macos', 'linux'], field);
    assert.equal(platformVariant.additionalProperties, false, field);
  }
});

test('package scripts use deterministic local tooling entry points', () => {
  const packageJson = readPackageJson();

  assert.equal(packageJson.scripts.compile, 'node ./node_modules/typescript/bin/tsc -p . --pretty false');
  assert.match(packageJson.scripts.typecheck, /tsc -p \. --noEmit/);
  assert.equal(
    packageJson.scripts.package,
    'node ./node_modules/@vscode/vsce/vsce package && node ./scripts/verify-vsix.js',
  );
  assert.equal(packageJson.scripts.audit, 'npm audit --audit-level=moderate');
  assert.match(packageJson.scripts.check, /vsce ls$/);
  assert.equal(packageJson.devDependencies['@vscode/test-electron'], '^3.1.0');
  assert.deepEqual(packageJson.allowScripts, {
    '@vscode/vsce-sign@2.1.0': true,
  });
});

test('extension keeps Marketplace, sidebar, and toolbar artwork packaged', () => {
  const marketplaceIcon = readPngSize('media/icon.png');
  const sidebarScreenshot = readPngSize('media/screenshots/sidebar.png');
  const settingsScreenshot = readPngSize('media/screenshots/settings.png');
  const marketplaceSvg = readText('media/icon.svg');
  const sidebarIcon = readText('media/sidebar-mark.svg');
  const toolbarLightIcon = readText('media/toolbar-mark-light.svg');
  const toolbarDarkIcon = readText('media/toolbar-mark-dark.svg');

  assert.ok(marketplaceIcon.width >= 256);
  assert.ok(marketplaceIcon.height >= 256);
  assert.ok(sidebarScreenshot.width >= 1000);
  assert.ok(sidebarScreenshot.height >= 600);
  assert.ok(settingsScreenshot.width >= 1000);
  assert.ok(settingsScreenshot.height >= 600);
  assert.match(marketplaceSvg, /Super CLI Router S/);
  assert.match(marketplaceSvg, /scale\(1\.18\)/);
  for (const toolbarIcon of [toolbarLightIcon, toolbarDarkIcon]) {
    assert.match(toolbarIcon, /<svg/i);
    assert.match(toolbarIcon, /Super CLI Router S/);
    assert.match(toolbarIcon, /viewBox="72 72 368 368"/);
    assert.doesNotMatch(toolbarIcon, /<rect\b|currentColor/);
  }
  assert.match(toolbarLightIcon, /#5f8700/);
  assert.match(toolbarDarkIcon, /#c6ff4a/);
  // The sidebar (activity bar) icon is themed by VS Code, so it must be a currentColor mask.
  assert.match(sidebarIcon, /<svg/i);
  assert.match(sidebarIcon, /Super CLI Router S/);
  assert.match(sidebarIcon, /viewBox="72 72 368 368"/);
  assert.match(sidebarIcon, /currentColor/);
});

test('every built-in has a safe, compact, unique packaged icon', () => {
  const iconPaths = BUILTIN_AGENTS.flatMap((agent) => {
    assert.equal(typeof agent.iconPath, 'object', `${agent.id}: themed icon pair`);
    assert.match(agent.iconPath.light, /-light\.svg$/, `${agent.id}: light icon`);
    assert.match(agent.iconPath.dark, /-dark\.svg$/, `${agent.id}: dark icon`);
    return [agent.iconPath.light, agent.iconPath.dark];
  });

  assert.equal(new Set(iconPaths).size, iconPaths.length);
  for (const iconPath of iconPaths) {
    assert.match(iconPath, /^media\/agents\/[a-z0-9-]+\.svg$/);
    const svg = readText(iconPath);
    assert.ok(Buffer.byteLength(svg, 'utf8') < 12 * 1024, iconPath);
    assert.match(svg, /<svg\b/i, iconPath);
    assert.match(svg, /viewBox="[^"]+"/, iconPath);
    assert.doesNotMatch(svg, /<script\b|<foreignObject\b|\bhref=|data:image/i, iconPath);
  }

  const attribution = readText('media/agents/ATTRIBUTION.md');
  assert.match(attribution, /Vendor-sourced marks/);
  assert.match(attribution, /Project-drawn fallback/);
  for (const label of [
    'Amp', 'OpenClaude', 'Oh My Pi', 'goose', 'Auggie CLI', 'Cline CLI', 'Codebuff',
    'Continue CLI', 'Mistral Vibe', 'Rovo CLI', 'Rovo Dev CLI', 'CodeArts Agent CLI', 'CodeBuddy Code CLI',
  ]) {
    assert.ok(attribution.includes(label), label);
  }
});

test('brand icon theme treatments preserve contrast and the Mistral palette', () => {
  assert.match(readText('media/agents/goose-light.svg'), /fill="#000000"/);
  assert.match(readText('media/agents/goose-dark.svg'), /fill="#FFFFFF"/);
  assert.match(readText('media/agents/droid-light.svg'), /fill="#000000"/);
  assert.match(readText('media/agents/droid-dark.svg'), /fill="#FFFFFF"/);

  const mistralLight = readText('media/agents/mistral-vibe-light.svg');
  const mistralDark = readText('media/agents/mistral-vibe-dark.svg');
  assert.equal(mistralLight, mistralDark);
  for (const color of ['#FFAF01', '#FF8204', '#FA500F', '#E10500', '#C4001D']) {
    assert.ok(mistralLight.includes(color), color);
  }

  const rovoCliLight = readText('media/agents/rovo-cli-light.svg');
  const rovoCliDark = readText('media/agents/rovo-cli-dark.svg');
  assert.equal(rovoCliLight, rovoCliDark);
  for (const color of ['#1868db', '#6a9a23', '#af59e1', '#fca700']) {
    assert.ok(rovoCliLight.includes(color), color);
  }
});

test('documentation uses local images and VSIX packaging uses only .vscodeignore', () => {
  const packageJson = readPackageJson();
  const readme = readText('README.md');
  const usage = readText('docs/USAGE.md');
  const troubleshooting = readText('docs/TROUBLESHOOTING.md');
  const contributing = readText('CONTRIBUTING.md');
  const notices = readText('TRADEMARKS.md');
  const vscodeIgnore = readText('.vscodeignore');
  const nodeVersion = readText('.nvmrc').trim();
  const headings = [...readme.matchAll(/^## (.+)$/gm)].map((match) => match[1]);

  assert.equal(packageJson.files, undefined);
  assert.match(vscodeIgnore, /^\.vscode-test\/\*\*$/m);
  assert.match(vscodeIgnore, /^src\/\*\*$/m);
  assert.match(vscodeIgnore, /^\.env\.\*$/m);
  assert.match(vscodeIgnore, /^\*\.vsix$/m);
  const imageTargets = [...readme.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((match) => match[1]);
  for (const target of imageTargets) {
    if (target.startsWith('https://img.shields.io/') || target.includes('/actions/workflows/')) {
      continue;
    }
    assert.match(target, /^media\//, `README image must be packaged locally: ${target}`);
  }
  assert.match(readme, /!\[[^\]]*\]\(media\/social-preview\.png\)/);
  assert.match(readme, /!\[[^\]]*\]\(media\/screenshots\/sidebar\.png\)/);
  assert.doesNotMatch(readme, /!\[[^\]]*\]\(media\/screenshots\/settings\.png\)/);
  assert.match(readme, /^# Super CLI$/m);
  assert.deepEqual(headings, [
    'Install',
    'Quick start',
    'Features',
    'Requirements',
    'Configuration',
    'Privacy and security',
    'Troubleshooting',
    'Development',
    'Support',
    'Contributing',
    'License',
  ]);
  assert.match(readme, /actions\/workflows\/ci\.yml\/badge\.svg/);
  assert.match(readme, /License-MIT/);
  assert.match(readme, /Maintained by \[Michael Gasperini \(Mikesoft\)\]\(https:\/\/mikesoft\.it\)/);
  assert.match(readme, /One launcher\. Every coding agent\./);
  assert.match(readme, /Install Super CLI in VS Code/);
  assert.match(readme, /npm run package/);
  assert.match(readme, /docs\/USAGE\.md/);
  assert.match(readme, /docs\/TROUBLESHOOTING\.md/);
  for (const agent of BUILTIN_AGENTS) {
    assert.ok(readme.includes(agent.label), `README missing built-in label: ${agent.label}`);
  }
  assert.match(usage, /How do I launch Claude Code in VS Code\?/);
  assert.match(usage, /superCli\.agents/);
  assert.match(troubleshooting, /Update All Agents seems stuck/i);
  assert.match(troubleshooting, /Sessions in another window are not listed/);
  assert.match(contributing, /npm ci/);
  assert.match(contributing, /media\/agents\/ATTRIBUTION\.md/);
  assert.match(notices, /not affiliated with or endorsed\s+by \[Chutes\]\(https:\/\/chutes\.ai\/\)/i);
  assert.match(notices, /\[Terms of Service\]\(https:\/\/chutes\.ai\/terms\)/);
  assert.equal(nodeVersion, '22');
});

test('repository documentation contains no hidden control characters', () => {
  const rootMarkdown = fs.readdirSync(rootDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name);
  const markdownFiles = [
    ...rootMarkdown,
    ...listMarkdownFiles('.github'),
    ...listMarkdownFiles('docs'),
    ...listMarkdownFiles('media'),
  ];

  for (const markdownFile of markdownFiles) {
    assert.doesNotMatch(
      readText(markdownFile),
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/,
      markdownFile,
    );
  }
  assert.match(readText('CONTRIBUTING.md'), /```bash\n\s+npm ci\n\s+```/);
});

test('package contributes split sidebar and toolbar icons', () => {
  const packageJson = readPackageJson();

  assert.equal(packageJson.contributes.viewsContainers.activitybar[0].icon, 'media/sidebar-mark.svg');

  const launchCommand = packageJson.contributes.commands.find((command) => command.command === 'superCli.launch');
  assert.equal(launchCommand.icon.light, './media/toolbar-mark-light.svg');
  assert.equal(launchCommand.icon.dark, './media/toolbar-mark-dark.svg');
});

test('CI workflow validates the extension on Windows, macOS, and Linux', () => {
  const workflow = readText('.github/workflows/ci.yml');

  assert.match(workflow, /windows-latest/);
  assert.match(workflow, /macos-latest/);
  assert.match(workflow, /ubuntu-latest/);
  assert.match(workflow, /npm run check/);
  assert.match(workflow, /npm run audit/);
});

test('version tags publish an identity-verified VSIX and checksum to GitHub Releases', () => {
  const workflow = readText('.github/workflows/release.yml');

  assert.match(workflow, /tags:\s+- 'v\*'/);
  assert.match(workflow, /if \('v' \+ version !== process\.env\.GITHUB_REF_NAME\)/);
  assert.match(workflow, /npm run audit/);
  assert.match(workflow, /npm run package/);
  assert.match(workflow, /sha256sum/);
  assert.match(workflow, /gh release create/);
  assert.match(workflow, /--verify-tag/);
});

test('Dependabot monitors npm and GitHub Actions without drifting the VS Code or Node API floors', () => {
  const dependabot = readText('.github/dependabot.yml');

  assert.match(dependabot, /package-ecosystem: "npm"/);
  assert.match(dependabot, /package-ecosystem: "github-actions"/);
  assert.match(dependabot, /interval: "weekly"/);
  assert.match(
    dependabot,
    /security-fixes:\s+applies-to: security-updates\s+patterns:\s+- "\*"/,
  );
  assert.match(dependabot, /dependency-name: "@types\/vscode"/);
  assert.match(
    dependabot,
    /dependency-name: "@types\/node"\s+update-types:\s+- "version-update:semver-major"/,
  );
});

test('per-invocation disposables never accumulate in context.subscriptions', () => {
  const sourceFiles = fs.readdirSync(path.join(rootDir, 'src'))
    .filter((fileName) => fileName.endsWith('.ts'))
    .map((fileName) => path.posix.join('src', fileName));
  // Comments are stripped so that prose about this rule — including the comments explaining it at both
  // call sites — is never mistaken for a registration, and a commented-out push never counts as one.
  const registrations = sourceFiles.flatMap((sourceFile) =>
    [...stripComments(readText(sourceFile)).matchAll(/context\.subscriptions\.push\(/g)].map(() => sourceFile));

  // VS Code empties context.subscriptions only at deactivate, and disposing an entry does not remove
  // it from the array, so a push per launch or per update grows it for the whole session. activate()
  // owns the single aggregate registration; terminal.ts tracks its own in-flight commands and releases
  // each one when it settles or its terminal closes.
  assert.deepEqual(registrations, ['src/extension.ts']);
  assert.match(readText('src/extension.ts'), /createPendingCommandsDisposable\(\),/);
  assert.match(readText('src/terminal.ts'), /pendingCommandTeardowns\.delete\(release\);/);
  assert.match(readText('src/terminal.ts'), /onDidCloseTerminal\(\(closed\) => \{/);
});

test('bulk terminal commands stay behind the workspace trust gate', () => {
  const extensionSource = readText('src/extension.ts');
  const terminalSource = readText('src/terminal.ts');
  const commandStart = extensionSource.indexOf("registerCommand('superCli.updateAllAgents'");
  const commandEnd = extensionSource.indexOf("registerCommand('superCli.openAgentDocumentation'");
  const bulkCommandBody = extensionSource.slice(commandStart, commandEnd);

  // The trust check must run before the command reads agents or creates any terminal.
  const trustCheck = bulkCommandBody.indexOf('confirmWorkspaceTrust(');
  assert.ok(trustCheck >= 0, 'updateAllAgents must check workspace trust');
  assert.ok(
    trustCheck < bulkCommandBody.indexOf('getEffectiveAgents()'),
    'the trust check must run before the agent list is resolved',
  );
  assert.match(bulkCommandBody, /createWorkspaceTrustPrompt\(context\)/);
  assert.match(terminalSource, /isTrusted: \(\) => vscode\.workspace\.isTrusted/);
});

test('terminal output is captured only for the missing-command detector', () => {
  const terminalSource = readText('src/terminal.ts');

  // The no-telemetry stance in the README and AGENTS.md allows exactly one bounded terminal-output
  // read: the launch path, so a CLI that is not installed can be reported. Update commands and any
  // future caller must leave capture off rather than buffering output nothing consumes.
  assert.equal([...terminalSource.matchAll(/collectShellExecutionOutput\(/g)].length, 2);
  assert.match(terminalSource, /if \(captureOutput\) \{\n\s+outputPromise = collectShellExecutionOutput\(execution\);/);
  assert.equal([...terminalSource.matchAll(/^\s+captureOutput = false,$/gm)].length, 1);
});

test('GitHub workflows pin every action to an immutable commit', () => {
  const workflows = fs.readdirSync(path.join(rootDir, '.github', 'workflows'))
    .filter((fileName) => fileName.endsWith('.yml') || fileName.endsWith('.yaml'));

  for (const workflow of workflows) {
    const content = readText(path.join('.github', 'workflows', workflow));
    const actionReferences = [...content.matchAll(/^\s*-?\s*uses:\s*[^\s@]+@([^\s#]+)/gm)];
    for (const [, reference] of actionReferences) {
      assert.match(reference, /^[a-f0-9]{40}$/, `${workflow}: ${reference}`);
    }
  }
});
