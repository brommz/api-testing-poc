# Status Activity Icon

Simple VS Code extension that shows a status icon (read from `.vscode/status-config.json`) inside an Activity Bar view.

Usage
- Open the `status-activity-icon` folder in VS Code.
- Press F5 to launch the Extension Development Host.
- The Activity Bar will show a "Status" container; open it to see the current status icon.
- Edit `.vscode/status-config.json` in your workspace; changes are watched and applied.

Config format (`.vscode/status-config.json`):

```
{
  "icon": "media/green.svg",
  "label": "OK"
}
```

`icon` may be a workspace-relative path or a path inside the extension `media` folder.
