import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'

import { fileURLToPath } from 'node:url'
import net from 'node:net'

const require = createRequire(import.meta.url)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const releaseDir = join(root, 'release', 'win-unpacked')
const exePath = join(releaseDir, 'ArbiterDesk.exe')
const Database = require('better-sqlite3')

if (!existsSync(exePath)) {
  console.error(
    `[smoke:packaged] Missing ${exePath}; run "npm run dist" (or electron-builder --dir) first`
  )
  process.exit(1)
}

const tempRoot = mkdtempSync(join(tmpdir(), 'arbiterdesk-packaged-'))
const userData = join(tempRoot, 'userData')
const dataDir = join(tempRoot, 'data')
const importDir = join(tempRoot, 'import')
const exportDir = join(tempRoot, 'exports')
mkdirSync(userData, { recursive: true })
mkdirSync(dataDir, { recursive: true })
mkdirSync(importDir, { recursive: true })
mkdirSync(exportDir, { recursive: true })
writeFileSync(
  join(userData, 'preferences.json'),
  JSON.stringify(
    {
      recentTournaments: [],
      lastOpenDirectory: dataDir,
      lastExportDirectory: dataDir,
      lastImportDirectory: importDir
    },
    null,
    2
  ),
  'utf8'
)

const dialogScript = join(tempRoot, 'fill-dialog.ps1')
writeFileSync(
  dialogScript,
  `param(
  [Parameter(Mandatory = $true)][int]$TargetPid,
  [Parameter(Mandatory = $true)][string]$Path
)
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class ArbiterDialogFinder {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
}
"@
$script:dialogHandle = [IntPtr]::Zero
$deadline = (Get-Date).AddSeconds(20)
while ($script:dialogHandle -eq [IntPtr]::Zero -and (Get-Date) -lt $deadline) {
  [ArbiterDialogFinder]::EnumWindows({
    param($h, $l)
    $ownerId = [uint32]0
    [void][ArbiterDialogFinder]::GetWindowThreadProcessId($h, [ref]$ownerId)
    if ($ownerId -eq [uint32]$TargetPid -and [ArbiterDialogFinder]::IsWindowVisible($h)) {
      $sb = New-Object System.Text.StringBuilder 256
      [void][ArbiterDialogFinder]::GetClassName($h, $sb, 256)
      if ($sb.ToString() -eq '#32770') {
        $script:dialogHandle = $h
        return $false
      }
    }
    return $true
  }, [IntPtr]::Zero) | Out-Null
  if ($script:dialogHandle -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 150 }
}
if ($script:dialogHandle -eq [IntPtr]::Zero) {
  Write-Error 'Native dialog window was not found'
  exit 2
}
# Wait for the Common Item Dialog to finish laying out its controls before typing.
Start-Sleep -Milliseconds 1300
$fg = [ArbiterDialogFinder]::GetForegroundWindow()
$fgOwner = [uint32]0
$dialogOwner = [uint32]0
$fgThread = [ArbiterDialogFinder]::GetWindowThreadProcessId($fg, [ref]$fgOwner)
$dialogThread = [ArbiterDialogFinder]::GetWindowThreadProcessId($script:dialogHandle, [ref]$dialogOwner)
$attached = $false
if ($fgThread -ne 0 -and $dialogThread -ne 0 -and $fgThread -ne $dialogThread) {
  $attached = [ArbiterDialogFinder]::AttachThreadInput($fgThread, $dialogThread, $true)
}
[void][ArbiterDialogFinder]::ShowWindow($script:dialogHandle, 5)
[void][ArbiterDialogFinder]::BringWindowToTop($script:dialogHandle)
[ArbiterDialogFinder]::SwitchToThisWindow($script:dialogHandle, $true)
[void][ArbiterDialogFinder]::SetForegroundWindow($script:dialogHandle)
if ($attached) {
  [void][ArbiterDialogFinder]::AttachThreadInput($fgThread, $dialogThread, $false)
}
$fgDeadline = (Get-Date).AddSeconds(4)
while ((Get-Date) -lt $fgDeadline -and [ArbiterDialogFinder]::GetForegroundWindow() -ne $script:dialogHandle) {
  Start-Sleep -Milliseconds 120
  [ArbiterDialogFinder]::SwitchToThisWindow($script:dialogHandle, $true)
  [void][ArbiterDialogFinder]::SetForegroundWindow($script:dialogHandle)
}
if ([ArbiterDialogFinder]::GetForegroundWindow() -ne $script:dialogHandle) {
  Write-Error 'Native dialog could not be activated'
  exit 3
}
Start-Sleep -Milliseconds 250
Add-Type -AssemblyName System.Windows.Forms
Set-Clipboard -Value $Path
[System.Windows.Forms.SendKeys]::SendWait('^a')
Start-Sleep -Milliseconds 120
[System.Windows.Forms.SendKeys]::SendWait('^v')
Start-Sleep -Milliseconds 450
[System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
$closeDeadline = (Get-Date).AddSeconds(6)
while ((Get-Date) -lt $closeDeadline -and [ArbiterDialogFinder]::IsWindowVisible($script:dialogHandle)) {
  Start-Sleep -Milliseconds 120
}
if ([ArbiterDialogFinder]::IsWindowVisible($script:dialogHandle)) {
  Write-Error 'Native dialog did not close after confirmation'
  exit 5
}
`,
  'utf8'
)

let child = null
let childLogs = ''
let activePort = 0
let failures = 0
const pdfChecks = []

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms))
}

function assert(condition, message) {
  if (!condition) {
    failures += 1
    console.error(`[smoke:packaged] FAIL: ${message}`)
    throw new Error(message)
  }
  console.log(`[smoke:packaged] ok: ${message}`)
}

function sanitize(text) {
  return text.replace(/\s+/g, ' ').trim()
}

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const server = net.createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address !== null ? address.port : 0
      server.close(() => resolvePort(port))
    })
  })
}

async function listTargets(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/json/list`)
    if (!response.ok) return []
    return await response.json()
  } catch {
    return []
  }
}

async function waitForTarget(port, predicate, timeoutMs = 25_000) {
  const start = Date.now()
  for (;;) {
    const targets = await listTargets(port)
    const found = targets.find((target) => target.type === 'page' && predicate(target))
    if (found !== undefined) return found
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Timed out waiting for CDP target on port ${port}`)
    }
    await sleep(200)
  }
}

async function connectCdp(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  let nextId = 1
  const pending = new Map()
  const errors = []
  const requests = []
  const dialogs = []

  ws.onmessage = (message) => {
    const payload = JSON.parse(message.data)
    if (payload.id && pending.has(payload.id)) {
      const { resolve: resolveCall, reject } = pending.get(payload.id)
      pending.delete(payload.id)
      if (payload.error) reject(new Error(JSON.stringify(payload.error)))
      else resolveCall(payload.result)
    } else if (payload.method) {
      if (payload.method === 'Page.javascriptDialogOpening') {
        dialogs.push({
          type: payload.params?.type ?? '',
          message: payload.params?.message ?? ''
        })
        const dialogId = nextId++
        ws.send(
          JSON.stringify({
            id: dialogId,
            method: 'Page.handleJavaScriptDialog',
            params: { accept: true }
          })
        )
      } else if (payload.method === 'Runtime.exceptionThrown') {
        errors.push(payload)
      } else if (
        payload.method === 'Runtime.consoleAPICalled' &&
        payload.params?.type === 'error'
      ) {
        errors.push(payload)
      } else if (payload.method === 'Log.entryAdded') {
        const entry = payload.params?.entry
        if (
          entry?.level === 'error' ||
          (entry?.level === 'warning' && !String(entry.text).includes('Electron Security Warning'))
        ) {
          errors.push(payload)
        }
      } else if (payload.method === 'Network.requestWillBeSent') {
        requests.push(payload.params?.request?.url ?? '')
      }
    }
  }

  await new Promise((resolveOpen, reject) => {
    ws.onopen = resolveOpen
    ws.onerror = reject
  })

  const send = (method, params = {}) => {
    const id = nextId++
    ws.send(JSON.stringify({ id, method, params }))
    return new Promise((resolveCall, reject) => {
      pending.set(id, { resolve: resolveCall, reject })
    })
  }

  await send('Runtime.enable')
  await send('Log.enable')
  await send('Network.enable')
  await send('Page.enable')

  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })
    if (result.exceptionDetails) {
      throw new Error(
        `CDP evaluate failed: ${result.exceptionDetails.text ?? JSON.stringify(result.exceptionDetails)}`
      )
    }
    return result.result?.value
  }

  const close = () => {
    try {
      ws.close()
    } catch {
      // ignore
    }
  }

  return { send, evaluate, close, errors, requests, dialogs }
}

async function waitForValue(cdp, expression, predicate, timeoutMs = 20_000) {
  const start = Date.now()
  let last
  for (;;) {
    last = await cdp.evaluate(expression)
    if (predicate(last)) return last
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Timed out waiting for value: ${JSON.stringify(last)}`)
    }
    await sleep(150)
  }
}

async function installApiHelper(cdp) {
  await waitForValue(
    cdp,
    `({
      ready: document.readyState,
      hasBridge: typeof window.arbiterDesk === 'object' && window.arbiterDesk !== null
    })`,
    (value) => value.ready === 'complete' && value.hasBridge,
    25_000
  )
  await cdp.evaluate(`(() => {
    window.__api = async (path, ...args) => {
      const parts = path.split('.');
      let target = window.arbiterDesk;
      for (let index = 0; index < parts.length - 1; index += 1) {
        target = target[parts[index]];
      }
      return await target[parts[parts.length - 1]](...args);
    };
    return true;
  })()`)
}

async function callApi(cdp, path, args = []) {
  const serialized = args.map((arg) => JSON.stringify(arg)).join(', ')
  return await cdp.evaluate(
    `window.__api(${JSON.stringify(path)}${args.length > 0 ? `, ${serialized}` : ''})`
  )
}

function fillNativeDialog(targetPid, path) {
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-STA',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      dialogScript,
      '-TargetPid',
      String(targetPid),
      '-Path',
      path
    ],
    {
      encoding: 'utf8',
      timeout: 30_000
    }
  )

  if (result.status !== 0) {
    throw new Error(
      `Dialog automation failed (${String(result.status)}): ${sanitize(
        `${result.stdout ?? ''} ${result.stderr ?? ''}`
      )}`
    )
  }
}

async function callApiWithDialog(cdp, path, args, dialogPath, label) {
  const serialized = args.map((arg) => JSON.stringify(arg)).join(', ')
  await cdp.evaluate(`(() => {
    window.__pending = window.__api(${JSON.stringify(path)}${args.length > 0 ? `, ${serialized}` : ''});
    return true;
  })()`)
  await sleep(350)
  fillNativeDialog(child.pid, dialogPath)
  const response = await cdp.evaluate(`(async () => {
    const promise = window.__pending;
    window.__pending = null;
    const timeout = new Promise((resolveTimeout) => setTimeout(() => resolveTimeout({ __timeout: true }), 60000));
    return await Promise.race([promise, timeout]);
  })()`)
  if (response?.__timeout) {
    throw new Error(`Timed out waiting for IPC response after dialog (${label})`)
  }
  return response
}

async function clickUiButton(
  cdp,
  text,
  { exact = false, scopeSelector = null, timeoutMs = 15_000 } = {}
) {
  const start = Date.now()
  for (;;) {
    const state = await cdp.evaluate(`(() => {
      const scope = ${scopeSelector === null ? 'document' : `document.querySelector(${JSON.stringify(scopeSelector)})`};
      if (!scope) return { found: false };
      const wanted = ${JSON.stringify(text)};
      const buttons = Array.from(scope.querySelectorAll('button')).filter((button) => {
        const label = (button.textContent ?? '').replace(/\\s+/g, ' ').trim();
        const rect = button.getBoundingClientRect();
        return (${exact ? 'label === wanted' : 'label.includes(wanted)'}) && rect.width > 0 && rect.height > 0;
      });
      if (buttons.length === 0) return { found: false };
      const button = buttons[0];
      if (button.disabled) return { found: true, disabled: true };
      button.click();
      return { found: true, clicked: true };
    })()`)
    if (state.clicked) return
    if (Date.now() - start > timeoutMs) {
      throw new Error(`UI button not clickable: ${text} (${JSON.stringify(state)})`)
    }
    await sleep(150)
  }
}

async function setEditorSelect(cdp, tableNumber, side, value) {
  const result = await cdp.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return { ok: false, reason: 'no-dialog' };
    const header = 'Tavolo ' + ${JSON.stringify(tableNumber)};
    const spans = Array.from(dialog.querySelectorAll('span')).filter(
      (span) => (span.textContent ?? '').trim() === header
    );
    if (spans.length !== 1) return { ok: false, reason: 'row', count: spans.length };
    const row = spans[0].closest('div.rounded-2xl');
    if (!row) return { ok: false, reason: 'row-container' };
    const selects = Array.from(row.querySelectorAll('select'));
    const index = selects.length === 1 ? 0 : (${JSON.stringify(side)} === 'white' ? 0 : 1);
    const select = selects[index];
    if (!select) return { ok: false, reason: 'select' };
    const option = Array.from(select.options).find(
      (candidate) => candidate.value === ${JSON.stringify(value)} && !candidate.disabled
    );
    if (!option) {
      return {
        ok: false,
        reason: 'option',
        options: Array.from(select.options).map((candidate) => ({ value: candidate.value, disabled: candidate.disabled }))
      };
    }
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(select, ${JSON.stringify(value)});
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, value: select.value };
  })()`)
  if (!result?.ok) {
    throw new Error(
      `Could not set editor select table ${tableNumber} ${side}: ${JSON.stringify(result)}`
    )
  }
  await sleep(100)
}

async function readEditorDialog(cdp) {
  return await cdp.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return null;
    return {
      title: dialog.querySelector('h2')?.textContent?.trim() ?? '',
      text: dialog.innerText,
      selects: Array.from(dialog.querySelectorAll('select')).map((select) => select.value),
      options: Array.from(dialog.querySelectorAll('select')).map((select) =>
        Array.from(select.options)
          .filter((option) => !option.disabled && option.value !== '')
          .map((option) => (option.textContent ?? '').trim())
      ),
      alerts: Array.from(dialog.querySelectorAll('[role="alert"]')).map((node) =>
        (node.textContent ?? '').replace(/\\s+/g, ' ').trim()
      )
    };
  })()`)
}

async function waitForEditorDialog(cdp, predicate, timeoutMs = 15_000) {
  return await waitForValue(
    cdp,
    `(() => {
      const dialog = document.querySelector('[role="dialog"]');
      if (!dialog) return null;
      return {
        title: dialog.querySelector('h2')?.textContent?.trim() ?? '',
        text: dialog.innerText,
        selects: Array.from(dialog.querySelectorAll('select')).map((select) => select.value),
        options: Array.from(dialog.querySelectorAll('select')).map((select) =>
          Array.from(select.options)
            .filter((option) => !option.disabled && option.value !== '')
            .map((option) => (option.textContent ?? '').trim())
        ),
        alerts: Array.from(dialog.querySelectorAll('[role="alert"]')).map((node) =>
          (node.textContent ?? '').replace(/\\s+/g, ' ').trim()
        )
      };
    })()`,
    (value) => value !== null && predicate(value),
    timeoutMs
  )
}

async function waitForDialogClosed(cdp, timeoutMs = 15_000) {
  await waitForValue(
    cdp,
    `Boolean(document.querySelector('[role="dialog"]'))`,
    (value) => value === false,
    timeoutMs
  )
}

async function readAuditPanel(cdp) {
  return await cdp.evaluate(`(() => {
    const heading = Array.from(document.querySelectorAll('h2')).find(
      (node) => (node.textContent ?? '').trim() === 'Attività'
    );
    if (!heading) return null;
    const panel = heading.closest('section');
    if (!panel) return null;
    const details = Array.from(panel.querySelectorAll('details'));
    const footer = Array.from(panel.querySelectorAll('p'))
      .map((node) => (node.textContent ?? '').replace(/\\s+/g, ' ').trim())
      .find((text) => /\\d+–\\d+ di \\d+/.test(text)) ?? '';
    const range = /(\\d+)–(\\d+) di (\\d+)/.exec(footer);
    const buttons = Array.from(panel.querySelectorAll('button')).map((button) => ({
      label: (button.textContent ?? '').replace(/\\s+/g, ' ').trim(),
      disabled: button.disabled
    }));
    return {
      text: panel.innerText,
      detailsCount: details.length,
      openDetails: details.filter((node) => node.open).length,
      range: range === null ? null : { from: Number(range[1]), to: Number(range[2]), total: Number(range[3]) },
      buttons
    };
  })()`)
}

async function waitForAuditPanel(cdp, predicate, timeoutMs = 15_000) {
  return await waitForValue(
    cdp,
    `(() => {
      const heading = Array.from(document.querySelectorAll('h2')).find(
        (node) => (node.textContent ?? '').trim() === 'Attività'
      );
      if (!heading) return null;
      const panel = heading.closest('section');
      if (!panel) return null;
      const details = Array.from(panel.querySelectorAll('details'));
      const footer = Array.from(panel.querySelectorAll('p'))
        .map((node) => (node.textContent ?? '').replace(/\\s+/g, ' ').trim())
        .find((text) => /\\d+–\\d+ di \\d+/.test(text)) ?? '';
      const range = /(\\d+)–(\\d+) di (\\d+)/.exec(footer);
      const buttons = Array.from(panel.querySelectorAll('button')).map((button) => ({
        label: (button.textContent ?? '').replace(/\\s+/g, ' ').trim(),
        disabled: button.disabled
      }));
      return {
        text: panel.innerText,
        detailsCount: details.length,
        openDetails: details.filter((node) => node.open).length,
        range: range === null ? null : { from: Number(range[1]), to: Number(range[2]), total: Number(range[3]) },
        buttons
      };
    })()`,
    (value) => value !== null && predicate(value),
    timeoutMs
  )
}

async function readBackupRows(cdp) {
  return await cdp.evaluate(`(() => ({
    heading: Array.from(document.querySelectorAll('h2')).some(
      (node) => (node.textContent ?? '').trim() === 'Copie di sicurezza'
    ),
    names: Array.from(document.querySelectorAll('span.numeric'))
      .map((span) => (span.textContent ?? '').trim())
      .filter((text) => /^arbiterdesk-.+\\.db$/i.test(text))
  }))()`)
}

async function waitForBackupRows(cdp, predicate, timeoutMs = 15_000) {
  return await waitForValue(
    cdp,
    `(() => ({
      heading: Array.from(document.querySelectorAll('h2')).some(
        (node) => (node.textContent ?? '').trim() === 'Copie di sicurezza'
      ),
      names: Array.from(document.querySelectorAll('span.numeric'))
        .map((span) => (span.textContent ?? '').trim())
        .filter((text) => /^arbiterdesk-.+\\.db$/i.test(text))
    }))()`,
    (value) => value.heading && predicate(value),
    timeoutMs
  )
}

async function clickBackupRowButton(cdp, fileName, label, timeoutMs = 15_000) {
  const start = Date.now()
  for (;;) {
    const state = await cdp.evaluate(`(() => {
      const target = ${JSON.stringify(fileName)};
      const wanted = ${JSON.stringify(label)};
      const spans = Array.from(document.querySelectorAll('span.numeric')).filter(
        (span) => (span.textContent ?? '').trim() === target
      );
      if (spans.length !== 1) return { found: false, count: spans.length };
      const row = spans[0].closest('div.rounded-2xl');
      if (!row) return { found: false, reason: 'row' };
      const button = Array.from(row.querySelectorAll('button')).find((candidate) =>
        (candidate.textContent ?? '').includes(wanted)
      );
      if (!button) return { found: false, reason: 'button' };
      if (button.disabled) return { found: true, disabled: true };
      button.click();
      return { found: true, clicked: true };
    })()`)
    if (state.clicked) return
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Backup row button not clickable: ${fileName} ${label} (${JSON.stringify(state)})`)
    }
    await sleep(150)
  }
}

async function clickRecentRowButton(cdp, tournamentName, label, timeoutMs = 15_000) {
  const start = Date.now()
  for (;;) {
    const state = await cdp.evaluate(`(() => {
      const target = ${JSON.stringify(tournamentName)};
      const wanted = ${JSON.stringify(label)};
      const titles = Array.from(document.querySelectorAll('p')).filter(
        (node) => (node.textContent ?? '').trim() === target
      );
      if (titles.length !== 1) return { found: false, count: titles.length };
      const row = titles[0].closest('div.rounded-2xl');
      if (!row) return { found: false, reason: 'row' };
      const button = Array.from(row.querySelectorAll('button')).find((candidate) =>
        (candidate.textContent ?? '').includes(wanted)
      );
      if (!button) return { found: false, reason: 'button' };
      if (button.disabled) return { found: true, disabled: true };
      button.click();
      return { found: true, clicked: true };
    })()`)
    if (state.clicked) return
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Recent row button not clickable: ${tournamentName} ${label} (${JSON.stringify(state)})`)
    }
    await sleep(150)
  }
}

const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i
const RAW_AUDIT_CODE_PATTERN =
  /\b(?:TOURNAMENT|DATABASE|JSON|MASS|PLAYER|TEAM|ROUND|PAIRING_WARNING|AVAILABILITY)_[A-Z_]+\b/

function assertNoTechnicalLeak(text, label) {
  assert(!UUID_PATTERN.test(text), `${label} main view shows no raw UUIDs`)
  assert(
    !RAW_AUDIT_CODE_PATTERN.test(text),
    `${label} main view shows no raw audit action codes`
  )
  assert(
    !/\{"|"roundNumber"|"pairings"|payload/i.test(text),
    `${label} main view shows no raw JSON payload`
  )
}

async function guideDialogState(cdp) {
  return await cdp.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return null;
    const title = dialog.querySelector('h2')?.textContent?.trim() ?? '';
    const nav = dialog.querySelector('nav[aria-label="Indice del manuale"]');
    const navButtons = nav ? Array.from(nav.querySelectorAll('button')) : [];
    const search = dialog.querySelector('input[type="search"]');
    const contentRoot = Array.from(dialog.querySelectorAll('section')).find((node) =>
      node.querySelector('h2')
    );
    const contentButtons = contentRoot
      ? Array.from(contentRoot.querySelectorAll('button'))
      : [];
    const backButton = Array.from(dialog.querySelectorAll('button')).find(
      (candidate) =>
        (candidate.textContent ?? '').replace(/\\s+/g, ' ').trim() ===
        'Torna all’indice completo'
    );
    return {
      title,
      text: dialog.innerText,
      navCount: navButtons.length,
      navTitles: navButtons.map((button) =>
        (button.textContent ?? '').replace(/\\s+/g, ' ').trim().replace(/^\\d{2}/, '')
      ),
      navActive: navButtons
        .filter((button) => button.getAttribute('aria-current') === 'page')
        .map((button) =>
          (button.textContent ?? '').replace(/\\s+/g, ' ').trim().replace(/^\\d{2}/, '')
        ),
      searchValue: search ? search.value : null,
      contentButtons: contentButtons.map((button) =>
        (button.textContent ?? '').replace(/\\s+/g, ' ').trim()
      ),
      keys: Array.from(dialog.querySelectorAll('kbd')).map((node) =>
        (node.textContent ?? '').trim()
      ),
      backDisabled: backButton ? backButton.disabled : null
    };
  })()`)
}

async function waitForGuideDialog(cdp, predicate, timeoutMs = 15_000) {
  const start = Date.now()
  for (;;) {
    const state = await guideDialogState(cdp)
    if (state !== null && predicate(state)) return state
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Timed out waiting for guide dialog: ${JSON.stringify(state)}`)
    }
    await sleep(120)
  }
}

async function clickGuideNav(cdp, title) {
  const clicked = await cdp.evaluate(`(() => {
    const nav = document.querySelector('[role="dialog"] nav[aria-label="Indice del manuale"]');
    if (!nav) return false;
    const button = Array.from(nav.querySelectorAll('button')).find((candidate) =>
      (candidate.textContent ?? '').includes(${JSON.stringify(title)})
    );
    if (!button) return false;
    button.click();
    return true;
  })()`)
  assert(clicked === true, `guide sidebar opens "${title}"`)
}

async function clickGuideContentButton(cdp, text) {
  const clicked = await cdp.evaluate(`(() => {
    const contentRoot = Array.from(
      document.querySelectorAll('[role="dialog"] section')
    ).find((node) => node.querySelector('h2'));
    if (!contentRoot) return false;
    const button = Array.from(contentRoot.querySelectorAll('button')).find((candidate) =>
      (candidate.textContent ?? '').includes(${JSON.stringify(text)})
    );
    if (!button) return false;
    button.click();
    return true;
  })()`)
  assert(clicked === true, `guide result opens "${text}"`)
}

async function setGuideSearch(cdp, value) {
  const result = await cdp.evaluate(`(() => {
    const input = document.querySelector('[role="dialog"] input[type="search"]');
    if (!input) return { ok: false, reason: 'missing input' };
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    input.focus();
    setter.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return { ok: true, value: input.value };
  })()`)
  assert(result?.ok === true, `guide search accepts "${value}"`)
  await sleep(120)
}

async function pressF1(cdp, target) {
  const dispatched = await cdp.evaluate(`(() => {
    const target = ${
      target === 'input'
        ? `document.querySelector('[role="dialog"] input[type="search"]')`
        : 'document.body'
    };
    if (!target) return false;
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'F1',
        code: 'F1',
        bubbles: true,
        cancelable: true
      })
    );
    return true;
  })()`)
  assert(dispatched === true, `F1 dispatched on ${target}`)
  await sleep(180)
}

async function verifyGuideUi(admin) {
  const header = await waitForValue(
    admin,
    `(() => {
      const button = document.querySelector('button[aria-label="Manuale utente"]');
      if (!button) return null;
      const rect = button.getBoundingClientRect();
      return {
        label: (button.textContent ?? '').replace(/\\s+/g, ' ').trim(),
        title: button.getAttribute('title') ?? '',
        visible: rect.width > 0 && rect.height > 0
      };
    })()`,
    (value) => value !== null && value.visible,
    15_000
  )
  assert(header.label === 'Manuale utente', 'header shows the Manuale utente button')
  assert(header.title === 'Manuale utente (F1)', 'header manual button tooltip documents F1')

  const errorsBefore = admin.errors.length

  await clickUiButton(admin, 'Manuale utente', { exact: true })
  const index = await waitForGuideDialog(
    admin,
    (state) => state.title === 'Manuale utente' && state.navCount === 13
  )
  const expectedTitles = [
    'Benvenuto in ArbiterDesk',
    'Primo avvio e nuovo torneo',
    'Impostazioni del torneo',
    'Iscritti, squadre e importazione',
    'Generare e pubblicare i turni',
    'Controllare e correggere gli abbinamenti',
    'Inserire i risultati da tastiera',
    'Riaprire e correggere i risultati',
    'Classifiche e spareggi',
    'Proiettore per il pubblico',
    'Stampe e PDF',
    'Sicurezza, offline e copie di sicurezza',
    'Domande frequenti (FAQ)'
  ]
  assert(
    JSON.stringify(index.navTitles) === JSON.stringify(expectedTitles),
    `guide sidebar lists the 13 ordered topics (${JSON.stringify(index.navTitles)})`
  )
  assert(
    index.contentButtons.length === 13,
    `guide opens on the 13-card index (found ${index.contentButtons.length}: ${JSON.stringify(index.contentButtons.slice(0, 3))})`
  )
  assert(
    /13\s+sezioni/i.test(index.text),
    `guide index shows the section count (text starts: ${JSON.stringify(index.text.slice(0, 220))})`
  )
  assert(index.searchValue === '', 'guide search starts empty')
  assert(index.backDisabled === true, 'guide back-to-index control is disabled on the index')
  assert(index.text.includes('Indice completo'), 'guide index heading is visible')

  await clickGuideNav(admin, 'Inserire i risultati da tastiera')
  const resultsSection = await waitForGuideDialog(
    admin,
    (state) =>
      state.navActive.length === 1 &&
      state.navActive[0] === 'Inserire i risultati da tastiera'
  )
  assert(
    /Sezione 7 di 13/i.test(resultsSection.text),
    'guide shows the section position badge'
  )
  assert(
    resultsSection.text.includes('Quando usarlo') && resultsSection.text.includes('Attenzione'),
    'guide section shows both callout tones'
  )
  assert(/esempio/i.test(resultsSection.text), 'guide section shows a concrete example')
  for (const key of ['1', '2', '=', '0', 'F', '↑', '↓']) {
    assert(resultsSection.keys.includes(key), `guide renders keyboard badge "${key}"`)
  }
  assert(
    resultsSection.backDisabled === false,
    'guide back-to-index control is enabled inside a section'
  )
  assert(
    !/[0-9a-f]{8}-[0-9a-f]{4}/i.test(resultsSection.text),
    'guide section text exposes no raw identifiers'
  )

  await setGuideSearch(admin, 'Buchholz')
  const searchState = await waitForGuideDialog(
    admin,
    (state) => state.searchValue === 'Buchholz' && state.text.includes('Risultati della ricerca')
  )
  assert(
    searchState.contentButtons.some((label) => label.includes('Classifiche e spareggi')),
    'guide live search finds Classifiche e spareggi for Buchholz'
  )
  await clickGuideContentButton(admin, 'Classifiche e spareggi')
  const openedStandings = await waitForGuideDialog(
    admin,
    (state) =>
      state.navActive.length === 1 &&
      state.navActive[0] === 'Classifiche e spareggi' &&
      state.searchValue === ''
  )
  assert(
    /Sezione 9 di 13/i.test(openedStandings.text) &&
      openedStandings.text.includes('Buchholz Cut 1'),
    'guide search result opens the standings section and clears the query'
  )

  await clickUiButton(admin, 'Torna all’indice completo', { exact: true })
  const fullIndex = await waitForGuideDialog(
    admin,
    (state) =>
      state.searchValue === '' && state.contentButtons.length === 13 && state.navActive.length === 0
  )
  assert(fullIndex.backDisabled === true, 'Torna all’indice completo restores the 13-card index')

  await setGuideSearch(admin, 'parola-inventata-xyz')
  const emptySearch = await waitForGuideDialog(
    admin,
    (state) =>
      state.searchValue === 'parola-inventata-xyz' && state.text.includes('Nessun risultato')
  )
  assert(
    emptySearch.contentButtons.length === 0,
    'guide search shows Nessun risultato for an unknown term'
  )
  await setGuideSearch(admin, '')
  await waitForGuideDialog(
    admin,
    (state) => state.searchValue === '' && state.contentButtons.length === 13
  )

  await pressF1(admin, 'input')
  const afterInputF1 = await guideDialogState(admin)
  assert(afterInputF1 !== null, 'F1 is ignored while typing in the guide search field')

  await pressF1(admin, 'body')
  await waitForDialogClosed(admin)
  await pressF1(admin, 'body')
  const reopenedByF1 = await waitForGuideDialog(admin, (state) => state.title === 'Manuale utente')
  assert(reopenedByF1.navCount === 13, 'F1 opens the guide from the page')

  await admin.evaluate(`(() => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
    );
    return true;
  })()`)
  await waitForDialogClosed(admin)

  assert(
    admin.errors.length === errorsBefore,
    'guide modal interaction produced zero console/runtime errors'
  )
}

async function verifyIndividualAuditUi(admin) {
  await clickUiButton(admin, 'Attività', { exact: true })
  const before = await callApi(admin, 'audit.list', [{ offset: 0, limit: 50 }])
  const view = await waitForAuditPanel(
    admin,
    (panel) =>
      panel.detailsCount > 0 &&
      panel.range !== null &&
      panel.range.from === 1 &&
      panel.openDetails === 0
  )
  assert(
    before?.ok === true && view.range !== null && view.range.total === before.data.total,
    `individual Attività shows all ${before?.data?.total} recorded operations`
  )
  assert(
    view.detailsCount === before.data.total && view.range.to === before.data.total,
    'individual Attività renders one entry per recorded operation on a single page'
  )

  const expectedLabels = [
    'Torneo creato',
    'Giocatore aggiunto',
    'Importazione degli iscritti completata',
    'Stato del torneo aggiornato',
    'Turno generato',
    'Turno pubblicato',
    'Risultato inserito',
    'Turno concluso',
    'Torneo ripristinato da una copia'
  ]
  for (const label of expectedLabels) {
    assert(view.text.includes(label), `individual Attività shows Italian label "${label}"`)
  }
  assert(
    view.text.indexOf('Torneo ripristinato da una copia') <
      view.text.indexOf('Turno concluso'),
    'individual Attività lists the newest restored operation first'
  )
  assert(
    view.text.includes('Giocatore · ') || view.text.includes('Giocatore'),
    'individual Attività resolves participant entity labels'
  )
  assert(
    /Revisione\s+\d+/i.test(view.text),
    'individual Attività shows Italian revision badges'
  )
  assertNoTechnicalLeak(view.text, 'individual Attività')

  const detailsProbe = await admin.evaluate(`(() => {
    const heading = Array.from(document.querySelectorAll('h2')).find(
      (node) => (node.textContent ?? '').trim() === 'Attività'
    );
    const panel = heading?.closest('section');
    const details = panel?.querySelector('details');
    const summary = details?.querySelector('summary');
    if (!details || !summary) return null;
    summary.click();
    return true;
  })()`)
  assert(detailsProbe === true, 'individual Attività technical details can be expanded')
  await sleep(120)
  const expanded = await admin.evaluate(`(() => {
    const heading = Array.from(document.querySelectorAll('h2')).find(
      (node) => (node.textContent ?? '').trim() === 'Attività'
    );
    const panel = heading?.closest('section');
    const details = panel?.querySelector('details');
    return {
      open: Boolean(details?.open),
      text: details?.innerText ?? ''
    };
  })()`)
  assert(
    expanded.open === true &&
      expanded.text.includes('Azione') &&
      expanded.text.includes('Payload') &&
      UUID_PATTERN.test(expanded.text) &&
      RAW_AUDIT_CODE_PATTERN.test(expanded.text),
    'individual Attività raw IDs/codes/payload appear only inside technical details'
  )
  await admin.evaluate(`(() => {
    const heading = Array.from(document.querySelectorAll('h2')).find(
      (node) => (node.textContent ?? '').trim() === 'Attività'
    );
    const details = heading?.closest('section')?.querySelector('details');
    if (details) details.open = false;
    return true;
  })()`)

  const after = await callApi(admin, 'audit.list', [{ offset: 0, limit: 50 }])
  assert(
    after?.ok === true &&
      after.data.total === before.data.total &&
      after.data.revision === before.data.revision,
    'individual Attività read-only view does not change audit total or revision'
  )
}

async function verifyTeamAuditUi(admin) {
  await clickUiButton(admin, 'Attività', { exact: true })
  const api = await callApi(admin, 'audit.list', [{ offset: 0, limit: 50 }])
  assert(
    api?.ok === true && api.data.total > 50,
    `team tournament recorded ${api?.data?.total} audit entries (> 50)`
  )
  const total = api.data.total
  const first = await waitForAuditPanel(
    admin,
    (panel) =>
      panel.range !== null &&
      panel.range.from === 1 &&
      panel.range.to === 50 &&
      panel.range.total === total &&
      panel.detailsCount === 50 &&
      panel.openDetails === 0
  )
  assert(
    first.detailsCount === 50 && first.range.total === total,
    'team Attività renders the first page of 50 entries'
  )
  const expectedLabels = [
    'Turno generato',
    'Abbinamenti aggiornati',
    'Formazione salvata',
    'Colori dell’incontro invertiti',
    'Turno pubblicato',
    'Risultato di scacchiera inserito',
    'Turno concluso'
  ]
  for (const label of expectedLabels) {
    assert(first.text.includes(label), `team Attività page 1 shows Italian label "${label}"`)
  }
  assert(
    !first.text.includes('Torneo creato'),
    'team Attività page 1 does not include the oldest creation entry'
  )
  assertNoTechnicalLeak(first.text, 'team Attività page 1')
  assert(
    first.buttons.some((button) => button.label === 'Precedente' && button.disabled) &&
      first.buttons.some((button) => button.label === 'Successiva' && !button.disabled),
    'team Attività pagination buttons reflect first-page state'
  )

  await clickUiButton(admin, 'Successiva', { exact: true })
  const second = await waitForAuditPanel(
    admin,
    (panel) =>
      panel.range !== null &&
      panel.range.from === 51 &&
      panel.range.to === total &&
      panel.range.total === total &&
      panel.detailsCount === total - 50
  )
  assert(
    second.text.includes('Torneo creato') &&
      !second.text.includes('Abbinamenti aggiornati') &&
      second.detailsCount === total - 50,
    'team Attività Successiva shows the remaining oldest records'
  )
  assertNoTechnicalLeak(second.text, 'team Attività page 2')
  assert(
    second.buttons.some((button) => button.label === 'Precedente' && !button.disabled) &&
      second.buttons.some((button) => button.label === 'Successiva' && button.disabled),
    'team Attività pagination buttons reflect last-page state'
  )

  await clickUiButton(admin, 'Precedente', { exact: true })
  const back = await waitForAuditPanel(
    admin,
    (panel) =>
      panel.range !== null &&
      panel.range.from === 1 &&
      panel.range.to === 50 &&
      panel.range.total === total &&
      panel.detailsCount === 50
  )
  assert(
    back.range.from === 1 && back.range.to === 50,
    'team Attività Precedente returns to the first page'
  )

  const auditAfter = await callApi(admin, 'audit.list', [{ offset: 0, limit: 50 }])
  assert(
    auditAfter?.ok === true &&
      auditAfter.data.total === total &&
      auditAfter.data.revision === api.data.revision,
    'team Attività paging is read-only (audit total and revision unchanged)'
  )
  assert(
    admin.errors.length === 0,
    'packaged team workspace has zero console/runtime errors after CRUD UI checks'
  )
}

async function verifyBackupDeleteUi(admin) {
  await clickUiButton(admin, 'Copie di sicurezza', { exact: true })
  const beforeApi = await callApi(admin, 'backups.list')
  assert(
    beforeApi?.ok === true && beforeApi.data.length >= 1,
    `backup list is available before UI deletion (${beforeApi?.data?.length})`
  )
  const beforeNames = beforeApi.data.map((entry) => entry.fileName)
  const beforeView = await waitForBackupRows(
    admin,
    (rows) =>
      rows.names.length === beforeNames.length &&
      beforeNames.every((name) => rows.names.includes(name))
  )
  assert(
    beforeView.names.length === beforeNames.length,
    'Copie di sicurezza tab lists existing backups'
  )

  await clickUiButton(admin, 'Crea copia di sicurezza', { exact: true })
  const createdView = await waitForBackupRows(
    admin,
    (rows) => rows.names.length === beforeNames.length + 1
  )
  const newNames = createdView.names.filter((name) => !beforeNames.includes(name))
  assert(
    newNames.length === 1,
    `Crea copia di sicurezza created exactly one new backup (${newNames.join(', ')})`
  )
  const deletedName = newNames[0]
  const deletedPath = join(dataDir, 'backups', deletedName)
  assert(
    existsSync(deletedPath) && statSync(deletedPath).size > 0,
    `new backup file exists on disk before deletion (${deletedName})`
  )

  await clickBackupRowButton(admin, deletedName, 'Elimina')
  const afterView = await waitForBackupRows(
    admin,
    (rows) =>
      !rows.names.includes(deletedName) &&
      rows.names.length === beforeNames.length &&
      beforeNames.every((name) => rows.names.includes(name))
  )
  assert(
    afterView.names.length === beforeNames.length,
    'Elimina removed only the selected backup from the UI list'
  )
  assert(
    admin.dialogs.some(
      (dialog) => dialog.message === 'Eliminare questa copia? Il torneo attuale non cambia.'
    ),
    'backup deletion showed the Italian confirmation message'
  )
  assert(
    !existsSync(deletedPath) &&
      !existsSync(`${deletedPath}-wal`) &&
      !existsSync(`${deletedPath}-shm`),
    'deleted backup and its sidecars are gone from disk'
  )
  for (const name of beforeNames) {
    assert(
      existsSync(join(dataDir, 'backups', name)),
      `existing backup preserved after UI deletion: ${name}`
    )
  }
  const afterApi = await callApi(admin, 'backups.list')
  assert(
    afterApi?.ok === true &&
      afterApi.data.length === beforeNames.length &&
      beforeNames.every((name) => afterApi.data.some((entry) => entry.fileName === name)),
    'backups IPC list matches preserved copies after UI deletion'
  )
  const stateAfterDelete = await callApi(admin, 'rounds.getState', [{ roundNumber: 2 }])
  assert(
    stateAfterDelete?.ok === true &&
      stateAfterDelete.data.detail.status === 'COMPLETED' &&
      stateAfterDelete.data.standings.rows.reduce((sum, row) => sum + row.scoreX2, 0) === 16,
    'open tournament remains intact after deleting another backup'
  )
}

async function verifyTeamDraftPairingEditorUi(admin, originalMatches, expectedTeamNames) {
  await waitForValue(
    admin,
    `(() => {
      const heading = Array.from(document.querySelectorAll('h2')).find(
        (node) => (node.textContent ?? '').trim() === 'Turno 1 · Bozza'
      );
      const button = Array.from(document.querySelectorAll('button')).find(
        (candidate) => (candidate.textContent ?? '').replace(/\\s+/g, ' ').trim() === 'Modifica abbinamenti'
      );
      return Boolean(heading && button && !button.disabled);
    })()`,
    (value) => value === true,
    20_000
  )
  assert(
    true,
    'packaged UI shows Turno 1 · Bozza with enabled Modifica abbinamenti'
  )

  const originalByTable = originalMatches
    .slice()
    .sort((left, right) => left.tableNumber - right.tableNumber)
    .map((match) => ({
      tableNumber: match.tableNumber,
      whiteEntityId: match.whiteEntityId,
      blackEntityId: match.blackEntityId
    }))
  const tableOne = originalByTable[0]
  const tableTwo = originalByTable[1]
  assert(
    originalByTable.length === 2 &&
      tableOne !== undefined &&
      tableTwo !== undefined &&
      tableOne.blackEntityId !== null &&
      tableTwo.blackEntityId !== null,
    'team draft fixture has two complete matches'
  )

  const openEditor = async () => {
    await clickUiButton(admin, 'Modifica abbinamenti', { exact: true })
    return await waitForEditorDialog(
      admin,
      (dialog) => dialog.title.includes('Modifica abbinamenti · Turno 1') && dialog.selects.length === 4
    )
  }
  const readPairings = async () => {
    const state = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
    if (state?.ok !== true) throw new Error('rounds.getState failed')
    return {
      revision: state.data.revision,
      matches: state.data.detail.matches
        .slice()
        .sort((left, right) => left.tableNumber - right.tableNumber)
        .map((match) => ({
          tableNumber: match.tableNumber,
          whiteEntityId: match.whiteEntityId,
          blackEntityId: match.blackEntityId,
          byeType: match.byeType,
          origin: match.origin,
          isManual: match.isManual
        }))
    }
  }

  let dialog = await openEditor()
  assert(
    dialog.title === 'Modifica abbinamenti · Turno 1' &&
      dialog.selects.includes(tableOne.whiteEntityId) &&
      dialog.selects.includes(tableTwo.whiteEntityId),
    'Modifica abbinamenti modal opens with TPN-prefixed participant options'
  )
  assert(
    dialog.selects.length === 4 &&
      dialog.options.every(
        (labels) =>
          labels.length === 4 &&
          labels.every((label) => /^\d+ · Squadra /.test(label))
      ) &&
      expectedTeamNames.every((name) => dialog.options[0].some((label) => label.includes(name))),
    'draft editor options use TPN · name labels for eligible teams'
  )
  assert(
    !UUID_PATTERN.test(dialog.text),
    'draft editor modal text contains no UUIDs'
  )

  await setEditorSelect(admin, tableOne.tableNumber, 'white', tableTwo.whiteEntityId)
  await setEditorSelect(admin, tableTwo.tableNumber, 'white', tableOne.whiteEntityId)
  const swappedView = await readEditorDialog(admin)
  assert(
    swappedView !== null &&
      swappedView.selects[0] === tableTwo.whiteEntityId &&
      swappedView.selects[2] === tableOne.whiteEntityId,
    'UI selects accept a valid swap between the two tables'
  )
  await clickUiButton(admin, 'Salva abbinamenti', { exact: true })
  await waitForDialogClosed(admin)
  const saved = await waitForValue(
    admin,
    `(async () => {
      const response = await window.__api('rounds.getState', { roundNumber: 1 });
      if (!response?.ok) return { ok: false };
      const matches = response.data.detail.matches
        .slice()
        .sort((left, right) => left.tableNumber - right.tableNumber)
        .map((match) => ({
          tableNumber: match.tableNumber,
          whiteEntityId: match.whiteEntityId,
          blackEntityId: match.blackEntityId,
          origin: match.origin,
          isManual: match.isManual
        }));
      return { ok: true, matches };
    })()`,
    (value) =>
      value?.ok === true &&
      value.matches[0].tableNumber === 1 &&
      value.matches[0].whiteEntityId === tableTwo.whiteEntityId &&
      value.matches[0].blackEntityId === tableOne.blackEntityId &&
      value.matches[1].whiteEntityId === tableOne.whiteEntityId &&
      value.matches[1].blackEntityId === tableTwo.blackEntityId,
    15_000
  )
  assert(
    saved.matches.every((match) => match.origin === 'MANUAL' && match.isManual === true),
    'saved draft swap persisted with manual origin and isManual flags'
  )

  const auditBeforeInvalid = await callApi(admin, 'audit.list', [{ offset: 0, limit: 5 }])
  const stateBeforeInvalid = await readPairings()

  dialog = await openEditor()
  assert(
    dialog.selects[0] === tableTwo.whiteEntityId &&
      dialog.selects[2] === tableOne.whiteEntityId,
    'reopened editor starts from the persisted manual draft'
  )
  await setEditorSelect(admin, tableTwo.tableNumber, 'white', tableOne.blackEntityId)
  await clickUiButton(admin, 'Salva abbinamenti', { exact: true })
  await sleep(300)
  const invalidDialog = await readEditorDialog(admin)
  assert(
    invalidDialog !== null,
    'invalid duplicate draft keeps the editor modal open without saving'
  )
  assert(
    invalidDialog.title === 'Modifica abbinamenti · Turno 1' &&
      invalidDialog.alerts.some((alert) =>
        alert.includes('Tavolo 2: il partecipante compare già al tavolo 1.')
      ),
    'invalid duplicate shows the Italian local validation message'
  )
  const stateAfterInvalid = await readPairings()
  const auditAfterInvalid = await callApi(admin, 'audit.list', [{ offset: 0, limit: 5 }])
  assert(
    stateAfterInvalid.revision === stateBeforeInvalid.revision &&
      JSON.stringify(stateAfterInvalid.matches) === JSON.stringify(stateBeforeInvalid.matches) &&
      auditAfterInvalid?.ok === true &&
      auditAfterInvalid.data.total === auditBeforeInvalid.data.total,
    'invalid duplicate draft is not saved (revision, matches and audit unchanged)'
  )
  await clickUiButton(admin, 'Annulla', { exact: true })
  await waitForDialogClosed(admin)

  dialog = await openEditor()
  assert(
    dialog.selects[0] === tableTwo.whiteEntityId &&
      dialog.selects[2] === tableOne.whiteEntityId,
    'editor still shows the saved manual state after cancelling the invalid edit'
  )
  await setEditorSelect(admin, tableOne.tableNumber, 'white', tableOne.whiteEntityId)
  await setEditorSelect(admin, tableTwo.tableNumber, 'white', tableTwo.whiteEntityId)
  await clickUiButton(admin, 'Salva abbinamenti', { exact: true })
  await waitForDialogClosed(admin)
  const restoredDraft = await waitForValue(
    admin,
    `(async () => {
      const response = await window.__api('rounds.getState', { roundNumber: 1 });
      if (!response?.ok) return { ok: false };
      return {
        ok: true,
        matches: response.data.detail.matches
          .slice()
          .sort((left, right) => left.tableNumber - right.tableNumber)
          .map((match) => ({
            tableNumber: match.tableNumber,
            whiteEntityId: match.whiteEntityId,
            blackEntityId: match.blackEntityId,
            origin: match.origin,
            isManual: match.isManual
          }))
      };
    })()`,
    (value) =>
      value?.ok === true &&
      value.matches[0].tableNumber === 1 &&
      value.matches[0].whiteEntityId === tableOne.whiteEntityId &&
      value.matches[0].blackEntityId === tableOne.blackEntityId &&
      value.matches[1].whiteEntityId === tableTwo.whiteEntityId &&
      value.matches[1].blackEntityId === tableTwo.blackEntityId,
    15_000
  )
  assert(
    restoredDraft.matches.every((match) => match.origin === 'MANUAL' && match.isManual === true),
    'original draft pairings restored through UI while manual origin remains recorded'
  )
}

async function verifyRemoveRecentUi(admin) {
  const closed = await callApi(admin, 'tournament.close')
  assert(
    closed?.ok === true && closed.data.closed === true,
    'team tournament closed through IPC before recent removal UI check'
  )
  await waitForValue(
    admin,
    `(() => {
      const heading = Array.from(document.querySelectorAll('h2')).some(
        (node) => (node.textContent ?? '').trim() === 'Tornei recenti'
      );
      const names = Array.from(document.querySelectorAll('p')).map((node) =>
        (node.textContent ?? '').trim()
      );
      return heading && names.includes('Smoke Individuale Offline') && names.includes('Smoke Squadre Offline');
    })()`,
    (value) => value === true,
    15_000
  )
  const before = await callApi(admin, 'preferences.get')
  assert(
    before?.ok === true &&
      before.data.recentTournaments.some((entry) => entry.name === 'Smoke Squadre Offline'),
    'recent list contains the team tournament before UI removal'
  )
  const removedId = before.data.recentTournaments.find(
    (entry) => entry.name === 'Smoke Squadre Offline'
  ).id

  await clickRecentRowButton(admin, 'Smoke Squadre Offline', 'Rimuovi dai recenti')
  await waitForValue(
    admin,
    `(() => {
      const names = Array.from(document.querySelectorAll('p')).map((node) =>
        (node.textContent ?? '').trim()
      );
      return names.includes('Smoke Individuale Offline') && !names.includes('Smoke Squadre Offline');
    })()`,
    (value) => value === true,
    15_000
  )
  assert(
    admin.dialogs.some(
      (dialog) => dialog.message === 'Rimuovere il torneo dai recenti? Il file non viene eliminato.'
    ),
    'removing a recent tournament showed the Italian confirmation message'
  )
  const after = await callApi(admin, 'preferences.get')
  assert(
    after?.ok === true &&
      !after.data.recentTournaments.some((entry) => entry.id === removedId) &&
      after.data.recentTournaments.some((entry) => entry.name === 'Smoke Individuale Offline'),
    'recent removal updates preferences while preserving other recent entries'
  )
  const teamDbPath = join(dataDir, 'squadre.db')
  assert(
    existsSync(teamDbPath) && statSync(teamDbPath).size > 0,
    'removing the recent entry leaves its .db file on disk'
  )
  const database = new Database(teamDbPath, { readonly: true })
  try {
    assert(
      String(database.pragma('quick_check', { simple: true })).toLowerCase() === 'ok' &&
        Number(database.prepare('SELECT COUNT(*) AS count FROM players').get().count) === 28,
      'removed-from-recent tournament database remains readable and intact'
    )
  } finally {
    database.close()
  }
  const storedPreferences = JSON.parse(
    readFileSync(join(userData, 'preferences.json'), 'utf8')
  )
  assert(
    !storedPreferences.recentTournaments.some((entry) => entry.id === removedId),
    'preferences.json is rewritten on disk without the removed recent entry'
  )
}

async function launchPackaged() {
  activePort = await getFreePort()
  childLogs = ''
  child = spawn(
    exePath,
    [
      `--remote-debugging-port=${activePort}`,
      `--user-data-dir=${userData}`,
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--disable-background-networking',
      '--disable-component-update',
      '--enable-logging=stderr'
    ],
    {
      cwd: tempRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        ELECTRON_ENABLE_LOGGING: 'true',
        HTTP_PROXY: 'http://127.0.0.1:9',
        HTTPS_PROXY: 'http://127.0.0.1:9',
        ALL_PROXY: 'http://127.0.0.1:9',
        NO_PROXY: ''
      }
    }
  )
  child.stdout.on('data', (chunk) => {
    childLogs += chunk.toString()
  })
  child.stderr.on('data', (chunk) => {
    childLogs += chunk.toString()
  })

  const adminTarget = await waitForTarget(activePort, (target) =>
    target.url.includes('index.html')
  )
  const admin = await connectCdp(adminTarget)
  await installApiHelper(admin)
  return admin
}

async function stopChild() {
  if (child === null) return
  const current = child
  child = null
  try {
    const exited = new Promise((resolveExit) => current.once('exit', resolveExit))
    const killResult = spawnSync('taskkill', ['/PID', String(current.pid), '/T', '/F'], {
      stdio: 'ignore'
    })
    if (killResult.status !== 0) {
      current.kill()
    }
    await Promise.race([exited, sleep(5000)])
  } catch {
    // ignore
  }
}

async function closeAppGracefully(admin) {
  try {
    await admin.evaluate(`(() => { setTimeout(() => window.close(), 50); return true; })()`)
  } catch {
    // window may close before the CDP reply is sent
  }
  const current = child
  if (current !== null) {
    await Promise.race([
      new Promise((resolveExit) => current.once('exit', resolveExit)),
      sleep(8000)
    ])
  }
  if (child !== null) {
    await stopChild()
  }
}

function findFilesWithExtension(directory, extensions) {
  const found = []
  const visit = (current) => {
    let entries
    try {
      entries = readdirSync(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules') continue
        visit(full)
      } else if (extensions.some((extension) => entry.name.toLowerCase().endsWith(extension))) {
        found.push(full)
      }
    }
  }
  visit(directory)
  return found
}

async function assertPageOffline(cdp, label) {
  const info = await cdp.evaluate(`(() => ({
    resources: performance.getEntriesByType('resource').map((entry) => entry.name),
    location: window.location.href,
    csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? ''
  }))()`)
  const remoteResources = info.resources.filter((url) => /^https?:|^wss?:/i.test(url))
  const remoteRequests = cdp.requests.filter((url) => /^https?:|^wss?:/i.test(url))
  assert(remoteResources.length === 0, `${label} loaded zero remote resources`)
  assert(remoteRequests.length === 0, `${label} made zero HTTP(S)/WebSocket requests`)
  assert(
    info.csp.includes("connect-src 'none'"),
    `${label} CSP keeps connect-src 'none'`
  )
  assert(
    info.resources.every((url) => url.startsWith('file://')),
    `${label} loaded only local file:// resources`
  )
}

function inspectIndividualState(state) {
  return {
    revision: state.revision,
    status: state.tournamentStatus,
    rounds: (state.rounds ?? []).map((round) => ({
      roundNumber: round.roundNumber,
      status: round.status
    })),
    detail: state.detail
      ? {
          roundNumber: state.detail.roundNumber,
          status: state.detail.status,
          pendingCount: state.detail.pendingCount,
          matches: state.detail.matches.map((match) => ({
            tableNumber: match.tableNumber,
            whiteEntityId: match.whiteEntityId,
            blackEntityId: match.blackEntityId,
            whiteName: match.whiteName,
            blackName: match.blackName,
            result: match.result,
            games: match.games
          }))
        }
      : null,
    standings: state.standings
      ? {
          throughRound: state.standings.throughRound,
          rows: state.standings.rows.map((row) => ({
            entityId: row.entityId,
            displayName: row.displayName,
            rank: row.rank,
            position: row.position,
            scoreX2: row.scoreX2,
            tieBreaks: row.tieBreaks
          }))
        }
      : null
  }
}

function writeIndividualCsv(path) {
  const rows = [
    ['nome', 'cognome', 'sesso', 'anno', 'elo fide', 'federazione'],
    ['Elisa', 'Bianchi', 'F', '1988', '2050', 'ITA'],
    ['Paolo', 'Conti', 'M', '1979', '1980', 'ITA'],
    ['Sara', 'Fabbri', 'F', '1996', '1920', 'ITA'],
    ['Marco', 'Galli', 'M', '1970', '1870', 'ITA'],
    ['Laura', 'Moretti', 'F', '2001', '1790', 'ITA'],
    ['Davide', 'Romano', 'M', '1993', '1750', 'ITA']
  ]
  writeFileSync(
    path,
    rows.map((row) => row.map((value) => `"${value}"`).join(',')).join('\r\n'),
    'utf8'
  )
}

async function createIndividualTournament(admin) {
  const settings = {
    name: 'Smoke Individuale Offline',
    mode: 'INDIVIDUAL',
    pairingSystem: 'SWISS',
    roundRobinCycles: 1,
    totalRounds: 5,
    boardsPerTeam: 4,
    enforceBoardOrder: true,
    scoringGame: '1-0.5-0',
    scoringMatch: '2-1-0',
    initialRankingRule: 'FIDE_FSI',
    initialSeed: null,
    initialColor: 'W',
    tieBreaks: ['BH-C1', 'BH', 'SB', 'DE', 'WIN', 'BWG'],
    byePointsMode: 0,
    categoryReferenceYear: 2026
  }
  const dbPath = join(dataDir, 'individuale.db')
  const created = await callApiWithDialog(admin, 'tournament.create', [settings], dbPath, 'create individual')
  assert(
    created?.ok === true &&
      created.data !== null &&
      resolve(created.data.filePath).toLowerCase() === resolve(dbPath).toLowerCase(),
    `packaged app created an individual Swiss tournament (${JSON.stringify(created)})`
  )
  assert(
    existsSync(dbPath) && statSync(dbPath).size > 0,
    `individual tournament .db persisted in user data folder (expected ${dbPath}, got ${JSON.stringify(created.data?.filePath)})`
  )
  return { tournamentId: created.data.tournament.id, dbPath }
}

async function runIndividualFlow(admin) {
  await assertPageOffline(admin, 'admin renderer')

  const tournament = await createIndividualTournament(admin)

  const createdPlayers = await callApi(admin, 'players.create', [
    {
      firstName: 'Giulia',
      lastName: 'Neri',
      gender: 'F',
      birthYear: 1992,
      titleCategory: 'NC',
      eloFide: 2100,
      eloFsi: 0,
      federation: 'ITA',
      fideId: null,
      isActive: true,
      pausedRounds: [],
      tpn: 1
    }
  ])
  assert(createdPlayers.ok === true, 'individual player created through IPC')

  const createdPlayerTwo = await callApi(admin, 'players.create', [
    {
      firstName: 'Stefano',
      lastName: 'Rossetti',
      gender: 'M',
      birthYear: 1985,
      titleCategory: 'FM',
      eloFide: 2150,
      eloFsi: 0,
      federation: 'ITA',
      fideId: null,
      isActive: true,
      pausedRounds: [],
      tpn: 2
    }
  ])
  assert(createdPlayerTwo.ok === true, 'second individual player created through IPC')

  const csvPath = join(importDir, 'individuale.csv')
  writeIndividualCsv(csvPath)
  const analysis = await callApiWithDialog(admin, 'imports.analyze', [], csvPath, 'import CSV')
  assert(
    analysis?.ok === true && analysis.data.totalRows === 6 && analysis.data.fileType === 'CSV',
    'native open dialog imported a local CSV preview'
  )

  const imported = await callApi(admin, 'imports.commit', [
    {
      token: analysis.data.token,
      mapping: analysis.data.suggestedMapping,
      strategy: 'SKIP'
    }
  ])
  assert(
    imported?.ok === true &&
      imported.data.imported === 6 &&
      imported.data.errors.length === 0,
    'CSV import committed six fictional players'
  )

  const snapshotAfterImport = await callApi(admin, 'tournament.getSnapshot')
  assert(
    snapshotAfterImport?.ok === true && snapshotAfterImport.data.players.length === 8,
    'individual roster contains 8 players after insert + import'
  )

  const activated = await callApi(admin, 'tournament.setStatus', ['ACTIVE'])
  assert(activated?.ok === true, 'individual tournament activated')

  const generatedOne = await callApi(admin, 'rounds.generate', [{ roundNumber: 1 }])
  assert(generatedOne?.ok === true, 'packaged Swiss worker generated round 1')
  const publishedOne = await callApi(admin, 'rounds.publish', [1])
  assert(publishedOne?.ok === true, 'round 1 published')

  const resultsOne = ['1-0', '0-1', '1/2-1/2', '1-0']
  for (let index = 0; index < resultsOne.length; index += 1) {
    const entered = await callApi(admin, 'rounds.enterResult', [
      { roundNumber: 1, tableNumber: index + 1, result: resultsOne[index] }
    ])
    assert(entered?.ok === true, `round 1 table ${index + 1} result entered`)
  }
  const completedOne = await callApi(admin, 'rounds.complete', [1])
  assert(completedOne?.ok === true, 'round 1 completed')
  const stateOne = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
  const roundOnePairs = new Set(
    stateOne.data.detail.matches.map((match) =>
      [match.whiteEntityId, match.blackEntityId].sort().join('|')
    )
  )

  const generatedTwo = await callApi(admin, 'rounds.generate', [{ roundNumber: 2 }])
  assert(generatedTwo?.ok === true, 'round 2 generated by packaged Swiss worker')
  const publishedTwo = await callApi(admin, 'rounds.publish', [2])
  assert(publishedTwo?.ok === true, 'round 2 published')

  const stateBeforeResultsTwo = await callApi(admin, 'rounds.getState', [{ roundNumber: 2 }])
  assert(
    stateBeforeResultsTwo?.ok === true &&
      stateBeforeResultsTwo.data.detail.matches.length === 4,
    'round 2 has four pairings'
  )
  const roundTwoMatches = stateBeforeResultsTwo.data.detail.matches
  assert(
    roundTwoMatches.every(
      (match) =>
        !roundOnePairs.has([match.whiteEntityId, match.blackEntityId].sort().join('|'))
    ),
    'round 2 contains no rematch from round 1'
  )
  const resultsTwo = ['0-1', '1-0', '1/2-1/2', '0-1']
  for (let index = 0; index < resultsTwo.length; index += 1) {
    const entered = await callApi(admin, 'rounds.enterResult', [
      { roundNumber: 2, tableNumber: roundTwoMatches[index].tableNumber, result: resultsTwo[index] }
    ])
    assert(entered?.ok === true, `round 2 table ${index + 1} result entered`)
  }
  const completedTwo = await callApi(admin, 'rounds.complete', [2])
  assert(completedTwo?.ok === true, 'round 2 completed')

  const stateTwo = await callApi(admin, 'rounds.getState', [{ roundNumber: 2 }])
  assert(stateTwo?.ok === true, 'standings read after round 2')
  const standings = stateTwo.data.standings
  assert(
    standings !== null &&
      standings.rows.length === 8 &&
      standings.rows.every(
        (row) =>
          row.tieBreaks.length === 6 &&
          row.tieBreaks.some((tb) => tb.code === 'BH-C1' && tb.value !== null) &&
          row.tieBreaks.some((tb) => tb.code === 'BH' && tb.value !== null) &&
          row.tieBreaks.some((tb) => tb.code === 'SB' && tb.value !== null)
      ),
    'individual standings computed with all six configured tie-breaks'
  )
  const totalScoreX2 = standings.rows.reduce((sum, row) => sum + row.scoreX2, 0)
  assert(totalScoreX2 === 16, `individual half-points sum exactly (${totalScoreX2} half-points)`)
  const roundOneTableOneBefore = stateOne.data.detail.matches.find(
    (match) => match.tableNumber === 1
  ).result
  assert(roundOneTableOneBefore === '1-0', 'round 1 table 1 result is 1-0')

  const manualBackup = await callApi(admin, 'backups.create', [{ reason: 'MANUAL' }])
  assert(manualBackup?.ok === true && manualBackup.data.sizeBytes > 0, 'manual verified backup created')
  const manualBackupPath = join(dataDir, 'backups', manualBackup.data.fileName)
  assert(existsSync(manualBackupPath), 'manual backup .db exists beside the tournament file')
  const backupCheck = new Database(manualBackupPath, { readonly: true })
  try {
    assert(
      String(backupCheck.pragma('quick_check', { simple: true })).toLowerCase() === 'ok',
      'manual backup passes SQLite quick_check'
    )
  } finally {
    backupCheck.close()
  }

  await verifyBackupDeleteUi(admin)

  // Projector window in packaged mode: loads projector.html/preload from the asar.
  const projectorUpdate = await callApi(admin, 'projector.update', [
    {
      view: 'STANDINGS',
      roundNumber: 2,
      theme: 'light',
      filter: { kind: 'FEMALE' },
      autoScroll: false,
      autoScrollSpeed: 30
    }
  ])
  assert(projectorUpdate?.ok === true, 'projector preferences updated from admin')
  const projectorOpen = await callApi(admin, 'projector.open')
  assert(projectorOpen?.ok === true && projectorOpen.data.open === true, 'packaged projector window opened')

  const projectorTarget = await waitForTarget(activePort, (target) =>
    target.url.includes('projector.html')
  )
  const projector = await connectCdp(projectorTarget)
  const projectorState = await waitForValue(
    projector,
    `(() => {
      const root = document.querySelector('.projector-root');
      return {
        view: root?.getAttribute('data-view') ?? null,
        theme: root?.getAttribute('data-theme') ?? null,
        revision: Number(root?.getAttribute('data-revision') ?? 0),
        apiKeys: Object.keys(window.arbiterProjector ?? {}).sort(),
        hasDesk: typeof window.arbiterDesk,
        hasRequire: typeof window.require,
        hasProcess: typeof process,
        text: document.body.innerText,
        fonts: Array.from(document.fonts).map((face) => face.family + ':' + face.status),
        stylesheets: Array.from(document.styleSheets).map((sheet) => sheet.href).filter(Boolean),
        resources: performance.getEntriesByType('resource').map((entry) => entry.name),
        csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? ''
      };
    })()`,
    (value) =>
      value.view === 'STANDINGS' &&
      value.theme === 'light' &&
      value.revision > 0 &&
      value.text.toUpperCase().includes('POS. ASS.') &&
      value.fonts.some((font) => font.startsWith('Inter:loaded'))
  )
  assert(
    projectorState.apiKeys.join(',') === 'getSnapshot,onProjectorUpdated,onTournamentUpdated',
    'packaged projector preload exposes only read-only methods'
  )
  assert(
    projectorState.hasDesk === 'undefined' &&
      projectorState.hasRequire === 'undefined' &&
      projectorState.hasProcess === 'undefined',
    'packaged projector has no admin bridge or Node globals'
  )
  assert(
    projectorState.csp.includes("connect-src 'none'") &&
      projectorState.resources.every((url) => url.startsWith('file://')) &&
      projector.requests.every((url) => !/^https?:|^wss?:/i.test(url)),
    'packaged projector is offline with local file:// assets only'
  )
  assert(
    projectorState.stylesheets.length > 0 &&
      projectorState.stylesheets.every((url) => url.startsWith('file://')),
    'packaged projector loaded local stylesheets/fonts'
  )
  assert(projector.errors.length === 0, 'packaged projector has zero console/runtime errors')

  const projectorClosed = await callApi(admin, 'projector.close')
  assert(projectorClosed?.ok === true, 'packaged projector closed')
  await sleep(500)
  const storedProjector = JSON.parse(readFileSync(join(userData, 'projector.json'), 'utf8'))
  assert(
    storedProjector.theme === 'light' &&
      storedProjector.view === 'STANDINGS' &&
      storedProjector.filter?.kind === 'FEMALE',
    'projector preferences persisted in writable userData'
  )
  projector.close()

  // PDF exports through the hidden PRINT window and native save dialogs.
  const pdfRequests = [
    { name: 'roster', request: { kind: 'ROSTER' } },
    { name: 'pairings', request: { kind: 'PAIRINGS', roundNumber: 2 } },
    { name: 'scoresheets', request: { kind: 'SCORESHEETS', roundNumber: 1 } },
    { name: 'standings', request: { kind: 'STANDINGS', filter: { kind: 'FEMALE' } } },
    { name: 'crosstable', request: { kind: 'CROSSTABLE' } }
  ]
  for (const entry of pdfRequests) {
    const destination = join(exportDir, `individuale-${entry.name}.pdf`)
    const exported = await callApiWithDialog(
      admin,
      'print.exportPdf',
      [entry.request],
      destination,
      `PDF ${entry.name}`
    )
    assert(
      exported?.ok === true && exported.data !== null,
      `packaged PDF export succeeded: ${entry.name}`
    )
    assert(existsSync(destination), `PDF ${entry.name} written to chosen destination`)
    const bytes = readFileSync(destination)
    assert(
      bytes.length > 1000 && bytes.subarray(0, 5).toString('ascii') === '%PDF-',
      `PDF ${entry.name} is non-empty with %PDF- signature (${bytes.length} bytes)`
    )
    if (entry.request.kind === 'CROSSTABLE') {
      const content = bytes.toString('latin1')
      const mediaBox = content.match(
        /\/MediaBox\s*\[\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s*\]/
      )
      const box = mediaBox === null ? null : mediaBox.slice(1).map(Number)
      assert(
        box !== null &&
          Math.abs(box[2] - box[0] - 841.89) < 4 &&
          Math.abs(box[3] - box[1] - 595.28) < 4,
        'crosstable PDF is A4 landscape (842 x 595 pt)'
      )
    }
    pdfChecks.push({ name: entry.name, bytes: bytes.length })
  }

  const jsonPath = join(exportDir, 'individuale.json')
  const jsonExport = await callApiWithDialog(admin, 'files.exportJson', [], jsonPath, 'JSON export')
  assert(jsonExport?.ok === true && jsonExport.data !== null, 'packaged JSON export succeeded')
  const exportedJson = JSON.parse(readFileSync(jsonExport.data.filePath, 'utf8'))
  assert(
    exportedJson.format === 'arbiterdesk-tournament' &&
      exportedJson.schemaVersion === 1 &&
      exportedJson.tables.players.length === 8 &&
      exportedJson.tables.rounds.length === 2,
    'exported JSON contains the expected fictional tournament tables'
  )

  // Reopen a past result, correct it, then restore the verified snapshot.
  const reopened = await callApi(admin, 'rounds.reopen', [1])
  assert(reopened?.ok === true, 'past round 1 reopened with snapshot')
  const stateReopened = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
  assert(
    stateReopened?.ok === true && stateReopened.data.detail.status === 'PUBLISHED',
    'reopened round 1 returns to PUBLISHED'
  )
  const corrected = await callApi(admin, 'rounds.enterResult', [
    { roundNumber: 1, tableNumber: 1, result: '0-1' }
  ])
  assert(corrected?.ok === true, 'historical result corrected with retroactive snapshot')
  const stateCorrected = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
  assert(
    stateCorrected.data.detail.matches.find((match) => match.tableNumber === 1).result === '0-1',
    'historical result change is visible before restore'
  )

  const restored = await callApi(admin, 'backups.restore', [manualBackup.data.fileName])
  assert(restored?.ok === true, 'manual snapshot restored through the app')
  const stateRestored = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
  const restoredMatch = stateRestored.data.detail.matches.find(
    (match) => match.tableNumber === 1
  )
  assert(
    stateRestored.data.detail.status === 'COMPLETED' && restoredMatch.result === '1-0',
    'restored snapshot brings back completed round 1 and original result'
  )
  assert(
    stateRestored.data.standings.rows.reduce((sum, row) => sum + row.scoreX2, 0) === 16,
    'standings recomputed from restored source results'
  )

  await verifyIndividualAuditUi(admin)

  assert(admin.errors.length === 0, `packaged admin renderer has zero console/runtime errors (${admin.errors.length})`)

  const closed = await callApi(admin, 'tournament.close')
  assert(closed?.ok === true && closed.data.closed === true, 'individual tournament closed')

  return {
    tournamentId: tournament.tournamentId,
    manualBackupFileName: manualBackup.data.fileName,
    standingsTop: stateRestored.data.standings.rows[0]
  }
}

async function runTeamFlow(admin) {
  const settings = {
    name: 'Smoke Squadre Offline',
    mode: 'TEAM',
    pairingSystem: 'SWISS',
    roundRobinCycles: 1,
    totalRounds: 3,
    boardsPerTeam: 6,
    enforceBoardOrder: true,
    scoringGame: '1-0.5-0',
    scoringMatch: '2-1-0',
    initialRankingRule: 'FIDE_FSI',
    initialSeed: null,
    initialColor: 'W',
    tieBreaks: ['BH-C1', 'BH', 'SB', 'DE', 'WIN', 'BWG'],
    byePointsMode: 0,
    categoryReferenceYear: 2026
  }
  const dbPath = join(dataDir, 'squadre.db')
  const created = await callApiWithDialog(admin, 'tournament.create', [settings], dbPath, 'create team')
  assert(
    created?.ok === true &&
      created.data !== null &&
      resolve(created.data.filePath).toLowerCase() === resolve(dbPath).toLowerCase(),
    `packaged app created a team Swiss tournament (${JSON.stringify(created)})`
  )
  assert(created.data.tournament.boardsPerTeam === 6, 'team tournament configured with B=6 (>4)')

  const teamNames = ['Squadra Alfa', 'Squadra Beta', 'Squadra Gamma', 'Squadra Delta']
  for (const name of teamNames) {
    const createdTeam = await callApi(admin, 'teams.create', [
      { name, club: 'Circolo Fittizio', tpn: null, isWithdrawn: false, pausedRounds: [] }
    ])
    assert(createdTeam?.ok === true, `team created: ${name}`)
  }

  const snapshotTeams = await callApi(admin, 'tournament.getSnapshot')
  const teams = snapshotTeams.data.teams.slice().sort((left, right) => left.tpn - right.tpn)
  assert(teams.length === 4, 'team tournament has four teams')
  for (let teamIndex = 0; teamIndex < teams.length; teamIndex += 1) {
    for (let rosterIndex = 1; rosterIndex <= 7; rosterIndex += 1) {
      const createdPlayer = await callApi(admin, 'players.create', [
        {
          firstName: `Atleta${teamIndex + 1}`,
          lastName: `Riserva${rosterIndex}`,
          gender: rosterIndex % 2 === 0 ? 'F' : 'M',
          birthYear: 1990 + rosterIndex,
          titleCategory: 'NC',
          eloFide: 2200 - teamIndex * 30 - rosterIndex,
          eloFsi: 0,
          federation: 'ITA',
          fideId: null,
          isActive: true,
          pausedRounds: [],
          teamId: teams[teamIndex].id,
          rosterOrder: rosterIndex
        }
      ])
      assert(
        createdPlayer?.ok === true,
        `team ${teamIndex + 1} roster player ${rosterIndex} created`
      )
    }
  }

  const snapshotRosters = await callApi(admin, 'tournament.getSnapshot')
  assert(snapshotRosters.data.players.length === 28, 'four teams have 7 players each (B=6 plus reserve)')

  const activated = await callApi(admin, 'tournament.setStatus', ['ACTIVE'])
  assert(activated?.ok === true, 'team tournament activated')

  const generated = await callApi(admin, 'rounds.generate', [{ roundNumber: 1 }])
  assert(generated?.ok === true, 'team round 1 generated')

  const stateGenerated = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
  assert(
    stateGenerated?.ok === true && stateGenerated.data.detail.matches.length === 2,
    'team round 1 has two matches'
  )

  await verifyTeamDraftPairingEditorUi(
    admin,
    stateGenerated.data.detail.matches,
    teamNames
  )

  const firstMatch = stateGenerated.data.detail.matches[0]
  assert(firstMatch.games.length === 6, 'team match contains all 6 board games')

  const homeRoster = snapshotRosters.data.players
    .filter((player) => player.teamId === firstMatch.whiteEntityId)
    .sort((left, right) => left.rosterOrder - right.rosterOrder)
  const awayRoster = snapshotRosters.data.players
    .filter((player) => player.teamId === firstMatch.blackEntityId)
    .sort((left, right) => left.rosterOrder - right.rosterOrder)
  assert(homeRoster.length === 7 && awayRoster.length === 7, 'both teams expose a reserve player')

  const selectedHome = homeRoster
    .filter((player) => player.rosterOrder !== 6)
    .map((player) => player.id)
  const selectedAway = awayRoster.slice(0, 6).map((player) => player.id)
  const lineups = await callApi(admin, 'rounds.saveLineups', [
    {
      roundNumber: 1,
      tableNumber: firstMatch.tableNumber,
      homePlayerIds: selectedHome,
      awayPlayerIds: selectedAway
    }
  ])
  assert(lineups?.ok === true, 'team lineups saved with the reserve included')

  const stateLineups = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
  const lineupMatch = stateLineups.data.detail.matches[0]
  const reserve = homeRoster.find((player) => player.rosterOrder === 7)
  const homeIdSet = new Set(selectedHome)
  const awayIdSet = new Set(selectedAway)
  const boardSix = lineupMatch.games.find((game) => game.boardNumber === 6)
  assert(
    boardSix.whitePlayerId === awayRoster[5].id &&
      boardSix.blackPlayerId === reserve.id &&
      lineupMatch.games.every((game) =>
        game.boardNumber % 2 === 1
          ? homeIdSet.has(game.whitePlayerId) && awayIdSet.has(game.blackPlayerId)
          : awayIdSet.has(game.whitePlayerId) && homeIdSet.has(game.blackPlayerId)
      ),
    'reserve appears on board 6 in enforced roster order with home/away colour parity'
  )
  const reserveInverted = lineupMatch.games.some(
    (game) => game.whitePlayerId === reserve.id || game.blackPlayerId === reserve.id
  )
  assert(reserveInverted === true, 'reserve is part of the active team lineup')

  const beforeInvert = JSON.parse(JSON.stringify(lineupMatch.games))
  const inverted = await callApi(admin, 'rounds.invertMatch', [
    { roundNumber: 1, tableNumber: firstMatch.tableNumber }
  ])
  assert(inverted?.ok === true, 'team match colour inversion accepted')
  const stateInverted = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
  const invertedMatch = stateInverted.data.detail.matches[0]
  assert(
    invertedMatch.whiteEntityId === firstMatch.blackEntityId &&
      invertedMatch.blackEntityId === firstMatch.whiteEntityId,
    'team match home/away sides swapped by inversion'
  )
  assert(
    invertedMatch.games.length === 6 &&
      invertedMatch.games.every(
        (game, index) =>
          game.whitePlayerId === beforeInvert[index].blackPlayerId &&
          game.blackPlayerId === beforeInvert[index].whitePlayerId
      ),
    'all six board colours swapped by team inversion'
  )

  const published = await callApi(admin, 'rounds.publish', [1])
  assert(published?.ok === true, 'team round 1 published')
  for (const tableNumber of [1, 2]) {
    for (let boardNumber = 1; boardNumber <= 6; boardNumber += 1) {
      const result = tableNumber === 1
        ? '1-0'
        : boardNumber % 2 === 1
          ? '0-1'
          : '1/2-1/2'
      const entered = await callApi(admin, 'rounds.enterBoardResult', [
        { roundNumber: 1, tableNumber, boardNumber, result }
      ])
      assert(
        entered?.ok === true,
        `team table ${tableNumber} board ${boardNumber} result entered`
      )
    }
  }
  const completed = await callApi(admin, 'rounds.complete', [1])
  assert(completed?.ok === true, 'team round 1 completed')

  const stateTeamStandings = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
  const teamStandings = stateTeamStandings.data.standings
  assert(
    teamStandings !== null &&
      teamStandings.rows.length === 4 &&
      teamStandings.rows.every(
        (row) =>
          row.tieBreaks.length === 6 &&
          row.matchPointsX2 !== null &&
          row.tieBreaks.some((tb) => tb.code === 'SB' && tb.value !== null)
      ),
    'team standings computed with match points and tie-breaks'
  )
  assert(
    teamStandings.rows[0].scoreX2 === 4,
    'team match winner has 2 match points (4 half-points)'
  )

  await verifyTeamAuditUi(admin)

  const teamPdf = join(exportDir, 'squadre-pairings.pdf')
  const exportedTeamPdf = await callApiWithDialog(
    admin,
    'print.exportPdf',
    [{ kind: 'PAIRINGS', roundNumber: 1 }],
    teamPdf,
    'PDF team pairings'
  )
  assert(exportedTeamPdf?.ok === true, 'packaged team PDF export succeeded')
  assert(
    existsSync(teamPdf) &&
      readFileSync(teamPdf).subarray(0, 5).toString('ascii') === '%PDF-',
    'team PDF is non-empty with %PDF- signature'
  )
  pdfChecks.push({ name: 'team-pairings', bytes: statSync(teamPdf).size })

  return {
    tournamentId: created.data.tournament.id,
    roundOneStatus: stateTeamStandings.data.detail.status,
    boardsPerTeam: created.data.tournament.boardsPerTeam
  }
}

async function runRestartPersistence(admin, individual, team) {
  const health = await callApi(admin, 'getHealth')
  assert(health?.packaged === true, 'packaged app restarted cleanly')

  const preferences = await callApi(admin, 'preferences.get')
  assert(
    preferences?.ok === true &&
      preferences.data.recentTournaments.some((entry) => entry.name === 'Smoke Individuale Offline') &&
      preferences.data.recentTournaments.some((entry) => entry.name === 'Smoke Squadre Offline'),
    'recent tournaments persisted across restart'
  )
  const recentIndividual = preferences.data.recentTournaments.find(
    (entry) => entry.name === 'Smoke Individuale Offline'
  )
  const recentTeam = preferences.data.recentTournaments.find(
    (entry) => entry.name === 'Smoke Squadre Offline'
  )
  assert(
    recentIndividual.filePath.toLowerCase().startsWith(dataDir.toLowerCase()) &&
      recentTeam.filePath.toLowerCase().startsWith(dataDir.toLowerCase()),
    'tournament files stay in the writable user-chosen directory after restart'
  )

  const openedIndividual = await callApi(admin, 'tournament.openRecent', [recentIndividual.id])
  assert(
    openedIndividual?.ok === true &&
      openedIndividual.data.tournament.id === individual.tournamentId &&
      openedIndividual.data.tournament.revision > 0,
    'individual tournament reopened from recent list after restart'
  )
  const stateOne = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
  const persistedMatch = stateOne.data.detail.matches.find(
    (match) => match.tableNumber === 1
  )
  assert(
    stateOne.data.detail.status === 'COMPLETED' &&
      persistedMatch.result === '1-0' &&
      stateOne.data.standings.rows.reduce((sum, row) => sum + row.scoreX2, 0) === 16,
    'restored round/results/standings persisted across restart'
  )
  const closedIndividual = await callApi(admin, 'tournament.close')
  assert(closedIndividual?.ok === true, 'individual tournament closed after restart check')

  const openedTeam = await callApi(admin, 'tournament.openRecent', [recentTeam.id])
  assert(
    openedTeam?.ok === true &&
      openedTeam.data.tournament.id === team.tournamentId &&
      openedTeam.data.tournament.boardsPerTeam === 6 &&
      openedTeam.data.players.length === 28,
    'team tournament (B=6, 28 players including reserves) reopened after restart'
  )
  const teamState = await callApi(admin, 'rounds.getState', [{ roundNumber: 1 }])
  assert(
    teamState?.ok === true &&
      teamState.data.detail.status === 'COMPLETED' &&
      teamState.data.detail.matches[0].games.length === 6 &&
      teamState.data.standings.rows.length === 4,
    'team round 1 results and standings persisted across restart'
  )

  const storedProjector = JSON.parse(readFileSync(join(userData, 'projector.json'), 'utf8'))
  assert(
    storedProjector.view === 'STANDINGS' && storedProjector.theme === 'light',
    'projector.json persisted in userData across restart'
  )
}

function verifyLogsAndFiles() {
  const logs = childLogs
  assert(!/ERR_FILE_NOT_FOUND/i.test(logs), 'logs contain no ERR_FILE_NOT_FOUND')
  assert(
    !/NODE_MODULE_VERSION|was compiled against a different Node\.js version|ABI mismatch/i.test(logs),
    'logs contain no native ABI mismatch'
  )
  const remoteLines = logs
    .split(/\r?\n/)
    .filter((line) => /https?:\/\//i.test(line) && !/127\.0\.0\.1|localhost/i.test(line))
  assert(remoteLines.length === 0, `logs contain no remote HTTP(S) requests (${remoteLines.length})`)
  assert(!/Failed to load|Cannot find module|pairingWorker.*not found/i.test(logs), 'logs contain no load/module failures')

  const strayRepoFiles = findFilesWithExtension(releaseDir, ['.db', '.db-wal', '.db-shm'])
  assert(strayRepoFiles.length === 0, 'packaged installation folder contains no databases or WAL files')
}

async function main() {
  let admin = await launchPackaged()
  const health = await callApi(admin, 'getHealth')
  assert(health?.packaged === true && health?.offline === true, 'packaged app health IPC responds offline')
  assert(
    health.electronVersion === '45.7.0',
    `packaged Electron version is pinned 45.7.0 (${health.electronVersion})`
  )

  const nativePath = health.nativeModulePath
  const unpackedRoot = join(releaseDir, 'resources', 'app.asar.unpacked')
  assert(
    typeof nativePath === 'string' &&
      nativePath.toLowerCase().startsWith(unpackedRoot.toLowerCase()) &&
      nativePath.includes(`${sep}app.asar.unpacked${sep}`) &&
      nativePath.endsWith('win32-x64.node') &&
      existsSync(nativePath),
    `packaged app loads better-sqlite3 from app.asar.unpacked (${nativePath})`
  )
  const workerPath = health.pairingWorkerPath
  assert(
    typeof workerPath === 'string' &&
      workerPath.toLowerCase().startsWith(unpackedRoot.toLowerCase()) &&
      workerPath.includes(`${sep}app.asar.unpacked${sep}`) &&
      workerPath.endsWith(join('out', 'main', 'workers', 'pairingWorker.js')) &&
      existsSync(workerPath),
    `packaged app resolves the pairing worker outside app.asar (${workerPath})`
  )
  assert(
    existsSync(join(releaseDir, 'resources', 'app.asar')),
    'packaged app.asar archive exists'
  )

  await verifyGuideUi(admin)

  const individual = await runIndividualFlow(admin)
  const team = await runTeamFlow(admin)

  await closeAppGracefully(admin)
  await stopChild()
  admin = null
  await sleep(800)

  const restartedAdmin = await launchPackaged()
  await runRestartPersistence(restartedAdmin, individual, team)
  await verifyRemoveRecentUi(restartedAdmin)
  assert(
    restartedAdmin.errors.length === 0,
    'packaged renderer after restart has zero console/runtime errors'
  )
  await closeAppGracefully(restartedAdmin)
  await stopChild()

  verifyLogsAndFiles()

  const backupThenRestore = [
    join(dataDir, 'individuale.db'),
    join(dataDir, 'squadre.db'),
    join(userData, 'preferences.json'),
    join(userData, 'projector.json')
  ]
  for (const file of backupThenRestore) {
    assert(existsSync(file), `expected user-data file exists: ${basename(file)}`)
  }
  assert(
    readdirSync(join(dataDir, 'backups')).some((name) => name.endsWith('.db')),
    'backup files persisted in the tournament backups directory'
  )
  console.log(
    `[smoke:packaged] PDF exports: ${pdfChecks.map((entry) => `${entry.name} ${entry.bytes}B`).join(', ')}`
  )
  console.log(
    `[smoke:packaged] artifacts kept out of repository; temp smoke root cleaned`
  )
}

try {
  await main()
  if (failures > 0) {
    process.exitCode = 1
  } else {
    console.log('[smoke:packaged] All packaged offline smoke checks passed.')
  }
} catch (error) {
  failures += 1
  console.error('[smoke:packaged] aborted:', error)
  if (childLogs.trim() !== '') {
    console.error('[smoke:packaged] app logs tail:', childLogs.slice(-4000))
  }
  process.exitCode = 1
} finally {
  await stopChild()
  try {
    rmSync(tempRoot, { recursive: true, force: true })
  } catch {
    // ignore cleanup errors
  }
}
