const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

const ENV_CONFIG = path.join('.vscode', 'status-environments.json');
const ACTIVE_KEY = 'status.activeEnv';

function ensureConfigExists(workspaceFolder) {
  try {
    const cfgPath = path.join(workspaceFolder, ENV_CONFIG);
    const cfgDir = path.dirname(cfgPath);
    if (!fs.existsSync(cfgDir)) fs.mkdirSync(cfgDir, { recursive: true });
    if (!fs.existsSync(cfgPath)) {
      const sample = {
        environments: [
          { name: 'dev', baseUrl: 'https://dev.api.example.com' },
          { name: 'preprod', baseUrl: 'https://preprod.api.example.com' },
          { name: 'hotfix', baseUrl: 'https://hotfix.api.example.com' }
        ]
      };
      fs.writeFileSync(cfgPath, JSON.stringify(sample, null, 2));
    }
    return cfgPath;
  } catch (e) {
    return null;
  }
}

function loadEnvironments(workspaceFolder) {
  try {
    const cfgPath = path.join(workspaceFolder, ENV_CONFIG);
    if (!fs.existsSync(cfgPath)) return [];
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const obj = JSON.parse(raw);
    return Array.isArray(obj.environments) ? obj.environments : [];
  } catch (e) {
    return [];
  }
}

function activate(context) {
  const wf = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
  if (!wf) {
    vscode.window.showInformationMessage('Open the workspace folder for the status-activity-icon extension to work.');
    return;
  }

  const workspacePath = wf.uri.fsPath;
  const cfgPath = ensureConfigExists(workspacePath);

  const controller = vscode.tests.createTestController('statusActivity', 'status-activity-log');
  context.subscriptions.push(controller);

  // top-level root item
  const root = controller.createTestItem('status-environments-root', 'Environments');
  controller.items.add(root);

  let envItems = new Map();

  function refreshItems() {
    // clear existing children
    for (const [id, item] of envItems) {
      try { root.children.delete(id); } catch (e) {}
    }
    envItems.clear();

    const envs = loadEnvironments(workspacePath);
    const active = context.workspaceState.get(ACTIVE_KEY);

    // update top-level root label to reflect the latest active environment
    root.label = `Environments (CURRENT: ${active || '<none>'})`;

    envs.forEach((env) => {
      const id = `env:${env.name}`;
      const label = env.name;
      const item = controller.createTestItem(id, label);
      item.description = env.baseUrl + (active === env.name ? ' (active)' : '');
      // attach env data for quick access
      item.metadata = { env };
      root.children.add(item);
      envItems.set(id, item);
    });
  }

  refreshItems();

  // helper - set environment variable for tools and create a terminal with it
  function setEnvironmentVariable(name) {
    try {
      const envVarName = 'API_TESTS_ENV';
      // update extension process env (affects only extension's process)
      process.env[envVarName] = name;

      // write a simple .env file in the workspace root for other tools to pick up
      const envFile = path.join(workspacePath, '.env');
      const content = `${envVarName}=${name}\n`;
      fs.writeFileSync(envFile, content, 'utf8');
    } catch (e) {
      // ignore errors silently
    }
  }

  // Watch the config for changes and refresh
  if (cfgPath) {
    try {
      const watcher = fs.watch(cfgPath, { persistent: false }, () => {
        refreshItems();
      });
      context.subscriptions.push({ dispose: () => watcher.close() });
    } catch (e) {
      // ignore
    }
  }

  // Run profile that selects an environment as active when the user runs it
  controller.createRunProfile('Select Environment', vscode.TestRunProfileKind.Run, (request, token) => {
    const run = controller.createTestRun(request);

    const included = request.include ? Array.from(request.include) : Array.from(envItems.values());

    for (const item of included) {
      run.enqueued(item);
      // Only process items that we created (have id prefix)
      if (!item.id || !item.id.startsWith('env:')) {
        run.skipped(item);
        continue;
      }
      const name = item.id.substring(4);
      // persist active env
      context.workspaceState.update(ACTIVE_KEY, name);
      // set env var for tools and terminals
      setEnvironmentVariable(name);
      // update descriptions
      refreshItems();

      const msg = new vscode.TestMessage(`Selected environment: ${name}`);
      run.appendOutput(`Selected environment: ${name}\n`);
      run.passed(item);
    }

    run.end();
  }, true);

  // Small run profile to show the currently active environment in the Test Output
  controller.createRunProfile('Show Active', vscode.TestRunProfileKind.Run, (request) => {
    const run = controller.createTestRun(request);
    const active = context.workspaceState.get(ACTIVE_KEY);
    run.appendOutput(`Active environment: ${active || '<none>'}\n`);
    run.end();
  }, true);

  // Commands to open or reload the config
  context.subscriptions.push(vscode.commands.registerCommand('statusActivity.openEnvironmentsConfig', async () => {
    const cfg = vscode.Uri.file(path.join(workspacePath, ENV_CONFIG));
    const doc = await vscode.workspace.openTextDocument(cfg);
    await vscode.window.showTextDocument(doc);
  }));

  context.subscriptions.push(vscode.commands.registerCommand('statusActivity.reloadEnvironments', () => {
    refreshItems();
    vscode.window.showInformationMessage('Environments reloaded');
  }));

  // command to explicitly set the environment variable (uses active if no arg)
  context.subscriptions.push(vscode.commands.registerCommand('statusActivity.setEnvironmentVariable', (name) => {
    const envName = name || context.workspaceState.get(ACTIVE_KEY);
    if (!envName) {
      vscode.window.showInformationMessage('No environment selected to set as environment variable.');
      return;
    }
    setEnvironmentVariable(envName);
    vscode.window.showInformationMessage(`Environment variable set: STATUS_ENV=${envName}`);
  }));
}

function deactivate() { }

module.exports = { activate, deactivate };
