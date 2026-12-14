import { build } from 'esbuild'
import { spawn, spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import net from 'node:net'

const require = createRequire(import.meta.url)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const electronBinary = require('electron')

if (typeof electronBinary !== 'string') {
  console.error('[smoke:step6] Electron binary path is unavailable')
  process.exit(1)
}

const requiredBuildOutputs = [
  'out/main/index.js',
  'out/preload/index.js',
  'out/preload/projector.js',
  'out/preload/print.js',
  'out/renderer/index.html',
  'out/renderer/projector.html',
  'out/renderer/print.html'
]

for (const relative of requiredBuildOutputs) {
  if (!existsSync(join(root, relative))) {
    console.error(`[smoke:step6] Missing build output ${relative}; run npm run build first`)
    process.exit(1)
  }
}

const tempRoot = mkdtempSync(join(tmpdir(), 'arbiterdesk-step6-'))
const pdfDirectory = join(tempRoot, 'pdf')
const userData = join(tempRoot, 'userData')
const databasePath = join(tempRoot, 'runtime.db')
mkdirSync(pdfDirectory, { recursive: true })
mkdirSync(userData, { recursive: true })

const printHarness = join(root, 'out/main/.step6-print-harness.cjs')
const seedBundle = join(root, 'out/.step6-seed.cjs')
let child = null
let failures = 0

function assert(condition, message) {
  if (!condition) {
    failures += 1
    console.error(`[smoke:step6] FAIL: ${message}`)
    throw new Error(message)
  }
  console.log(`[smoke:step6] ok: ${message}`)
}

async function bundle(entry, outfile) {
  await build({
    entryPoints: [join(root, entry)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    packages: 'external',
    outfile,
    sourcemap: false,
    logLevel: 'warning'
  })
}

function runPrintHarness() {
  const result = spawnSync(electronBinary, [printHarness], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      STEP6_PDF_DIR: pdfDirectory
    },
    timeout: 240_000
  })

  if (result.status !== 0) {
    console.error(result.stdout)
    console.error(result.stderr)
    throw new Error(`Print harness exited with ${String(result.status)}`)
  }

  const summaryPath = join(pdfDirectory, 'summary.json')
  assert(existsSync(summaryPath), 'print harness produced summary.json')
  const inspections = JSON.parse(readFileSync(summaryPath, 'utf8'))
  assert(inspections.length >= 16, `generated ${inspections.length} PDF documents`)

  const required = {
    INDIVIDUAL: ['ROSTER', 'PAIRINGS', 'SCORESHEETS', 'STANDINGS', 'CROSSTABLE'],
    TEAM: ['ROSTER', 'PAIRINGS', 'SCORESHEETS', 'STANDINGS', 'CROSSTABLE']
  }

  for (const [mode, kinds] of Object.entries(required)) {
    for (const kind of kinds) {
      assert(
        inspections.some((entry) => entry.mode === mode && entry.kind === kind),
        `${mode} ${kind} PDF generated`
      )
    }
  }

  let totalBytes = 0
  for (const entry of inspections) {
    const path = join(pdfDirectory, entry.fileName)
    const exists = existsSync(path)
    const size = exists ? statSync(path).size : 0
    totalBytes += size
    assert(exists && size > 1000, `${entry.fileName} is non-empty (${size} bytes)`)
    assert(entry.signature === '%PDF-', `${entry.fileName} has %PDF- signature`)
    assert(
      entry.pageCount === entry.expectedPages,
      `${entry.fileName} page count ${entry.pageCount} matches model ${entry.expectedPages}`
    )
    assert(entry.mediaBoxOk, `${entry.fileName} MediaBox is A4 ${entry.landscape ? 'landscape' : 'portrait'}`)
    assert(entry.fonts > 0, `${entry.fileName} embeds font resources`)
    assert(entry.textOps > 0, `${entry.fileName} contains selectable text operations`)
    if (entry.kind === 'CROSSTABLE') {
      assert(entry.landscape === true, `${entry.fileName} is landscape`)
    }
  }
  console.log(`[smoke:step6] PDFs: ${inspections.length} files, ${totalBytes} bytes total`)
  return inspections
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

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms))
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

async function waitForTarget(port, predicate, timeoutMs = 20_000) {
  const start = Date.now()
  for (;;) {
    const targets = await listTargets(port)
    const found = targets.find(
      (target) => target.type === 'page' && predicate(target)
    )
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
  const events = []

  ws.onmessage = (message) => {
    const payload = JSON.parse(message.data)
    if (payload.id && pending.has(payload.id)) {
      const { resolve: resolveCall, reject } = pending.get(payload.id)
      pending.delete(payload.id)
      if (payload.error) reject(new Error(JSON.stringify(payload.error)))
      else resolveCall(payload.result)
    } else if (payload.method) {
      events.push(payload)
      if (payload.method === 'Runtime.exceptionThrown') {
        errors.push(payload)
      } else if (
        payload.method === 'Runtime.consoleAPICalled' &&
        payload.params?.type === 'error'
      ) {
        errors.push(payload)
      } else if (
        payload.method === 'Log.entryAdded' &&
        (payload.params?.entry?.level === 'error' || payload.params?.entry?.level === 'warning')
      ) {
        const entry = payload.params.entry
        if (
          entry.level === 'error' ||
          (entry.level === 'warning' && !entry.text.includes('Electron Security Warning'))
        ) {
          errors.push(payload)
        }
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

  return { send, evaluate, close, errors }
}

async function waitForValue(cdp, expression, predicate, timeoutMs = 12_000) {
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

async function runProjectorRuntime(seed) {
  const port = await getFreePort()
  child = spawn(
    electronBinary,
    [
      root,
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userData}`
    ],
    {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        ELECTRON_DISABLE_SECURITY_WARNINGS: 'true'
      }
    }
  )
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', (chunk) => {
    stdout += chunk.toString()
  })
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString()
  })

  const adminTarget = await waitForTarget(port, (target) =>
    target.url.includes('index.html')
  )
  const admin = await connectCdp(adminTarget)

  const opened = await admin.evaluate(`(async () => {
    const opened = await window.arbiterDesk.tournament.openRecent(${JSON.stringify(seed.recentId)});
    const update = await window.arbiterDesk.projector.update({
      view: 'PAIRINGS',
      roundNumber: 1,
      theme: 'light',
      autoScroll: false,
      autoScrollSpeed: 30
    });
    const openedProjector = await window.arbiterDesk.projector.open();
    const state = await window.arbiterDesk.rounds.getState({ roundNumber: 1 });
    return {
      opened,
      update,
      openedProjector,
      state: state.ok ? {
        revision: state.data.revision,
        status: state.data.detail?.status,
        matches: state.data.detail?.matches.length ?? null,
        pending: state.data.detail?.pendingCount ?? null
      } : state,
      adminApi: Object.keys(window.arbiterDesk.projector),
      adminRequire: typeof window.require,
      adminProcess: typeof process,
      adminResources: performance.getEntriesByType('resource').map((entry) => entry.name).filter((url) => /^https?:/i.test(url))
    };
  })()`)

  assert(opened.opened.ok === true, 'admin opened seeded tournament')
  assert(opened.update.ok === true, 'admin updated projector preferences')
  assert(opened.openedProjector.ok === true, 'admin opened projector window')
  assert(opened.state?.status === 'PUBLISHED', 'round 1 is published')
  assert(opened.adminRequire === 'undefined' && opened.adminProcess === 'undefined', 'admin renderer has no Node globals')
  assert(opened.adminResources.length === 0, 'admin renderer made zero remote requests')

  const projectorTarget = await waitForTarget(port, (target) =>
    target.url.includes('projector.html')
  )
  const projector = await connectCdp(projectorTarget)

  const initial = await waitForValue(
    projector,
    `(() => {
      const root = document.querySelector('.projector-root');
      return {
        ready: document.readyState,
        view: root?.getAttribute('data-view') ?? null,
        theme: root?.getAttribute('data-theme') ?? null,
        revision: Number(root?.getAttribute('data-revision') ?? 0),
        text: document.body.innerText,
        apiKeys: Object.keys(window.arbiterProjector ?? {}),
        hasDesk: typeof window.arbiterDesk,
        hasRequire: typeof window.require,
        hasProcess: typeof process,
        csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '',
        fontsReady: document.fonts.status,
        fontInter: document.fonts.check('600 24px Inter'),
        fontFaces: Array.from(document.fonts).map((face) => face.family + ':' + face.status),
        stylesheets: Array.from(document.styleSheets).map((sheet) => sheet.href).filter(Boolean),
        resources: performance.getEntriesByType('resource').map((entry) => entry.name),
        paths: {
          scrollHeight: document.querySelector('.virtual-scroll')?.scrollHeight ?? 0,
          clientHeight: document.querySelector('.virtual-scroll')?.clientHeight ?? 0
        },
        virtualRows: document.querySelectorAll('.virtual-row').length,
        firstResult: document.querySelector('.virtual-row .result-box')?.textContent?.trim() ?? null,
        firstRowText: document.querySelector('.virtual-row')?.textContent ?? ''
      };
    })()`,
    (value) => value.view === 'PAIRINGS' && value.revision > 0 && value.text.includes('Turno 1')
  )

  assert(initial.theme === 'light', 'projector applies the admin-selected light theme')
  assert(initial.apiKeys.sort().join(',') === 'getSnapshot,onProjectorUpdated,onTournamentUpdated', 'projector preload exposes only read-only methods')
  assert(initial.hasDesk === 'undefined', 'projector has no admin bridge')
  assert(initial.hasRequire === 'undefined' && initial.hasProcess === 'undefined', 'projector has no Node globals')
  assert(
    initial.csp.includes("connect-src 'none'") && !initial.csp.includes('http://'),
    'projector production CSP blocks remote connections'
  )
  assert(initial.fontsReady === 'loaded' && initial.fontInter === true, 'projector loaded local Inter font')
  assert(
    initial.resources.every((url) => url.startsWith('file://')) &&
      initial.stylesheets.length > 0 &&
      initial.stylesheets.every((url) => url.startsWith('file://')) &&
      initial.fontFaces.length > 0 &&
      initial.fontFaces.some((entry) => entry.startsWith('Inter:loaded')),
    `projector loaded only local file:// assets and bundled fonts (${JSON.stringify({ resources: initial.resources, stylesheets: initial.stylesheets, fontFaces: initial.fontFaces.slice(0, 4) })})`
  )
  assert(initial.virtualRows > 0 && initial.virtualRows < 24, `projector virtualized pairings (${initial.virtualRows} of 24 DOM rows)`)
  assert(initial.paths.scrollHeight > initial.paths.clientHeight, 'projector pairings list is scrollable')
  assert(initial.firstResult === '1–0', 'projector displays table 1 result 1–0')

  // Change the result from Admin and verify the projector updates after commit.
  const updateResult = await admin.evaluate(`(async () => {
    const before = await window.arbiterDesk.rounds.getState({ roundNumber: 1 });
    const entered = await window.arbiterDesk.rounds.enterResult({
      roundNumber: 1,
      tableNumber: 1,
      result: '0-1'
    });
    return {
      beforeRevision: before.ok ? before.data.revision : null,
      entered
    };
  })()`)
  assert(updateResult.entered.ok === true, 'admin changed table 1 result to 0–1')

  const afterUpdate = await waitForValue(
    projector,
    `(() => {
      const root = document.querySelector('.projector-root');
      return {
        revision: Number(root?.getAttribute('data-revision') ?? 0),
        firstResult: document.querySelector('.virtual-row .result-box')?.textContent?.trim() ?? null,
        firstRowText: document.querySelector('.virtual-row')?.textContent ?? ''
      };
    })()`,
    (value) =>
      value.revision > updateResult.beforeRevision &&
      value.firstResult === '0–1'
  )
  assert(afterUpdate.firstResult === '0–1', 'projector refreshed the result after commit')

  // Switch to standings with the quick filter; absolute rank remains visible.
  const standingsUpdate = await admin.evaluate(`(async () => {
    const response = await window.arbiterDesk.projector.update({
      view: 'STANDINGS',
      filter: { kind: 'FEMALE' }
    });
    return response;
  })()`)
  assert(standingsUpdate.ok === true, 'admin switched projector to filtered standings')

  const standingsView = await waitForValue(
    projector,
    `(() => {
      const root = document.querySelector('.projector-root');
      return {
        view: root?.getAttribute('data-view') ?? null,
        text: document.body.innerText,
        head: document.querySelector('.standings-head')?.innerText ?? '',
        virtualRows: document.querySelectorAll('.virtual-row').length,
        firstRow: document.querySelector('.virtual-row')?.innerText ?? '',
        hasFilterTag: Boolean(document.querySelector('.standings-filter-tag'))
      };
    })()`,
    (value) =>
      value.view === 'STANDINGS' &&
      value.text.includes('Femminile') &&
      value.text.toUpperCase().includes('POS. ASS.') &&
      value.virtualRows > 0 &&
      value.hasFilterTag
  )
  assert(
    standingsView.head.toUpperCase().includes('PUNTI') &&
      standingsView.head.toUpperCase().includes('POS. ASS.'),
    'projector standings header is rendered with absolute position column'
  )
  assert(standingsView.hasFilterTag, 'filtered projector standings show filter position while keeping absolute rank')
  assert(standingsView.virtualRows < 48, `projector virtualized standings (${standingsView.virtualRows} of 48 DOM rows)`)

  // Close the projector, change a result while closed, reopen: full snapshot reloads.
  const closed = await admin.evaluate(`(async () => {
    const closed = await window.arbiterDesk.projector.close();
    return { closed };
  })()`)
  assert(closed.closed.ok === true, 'admin closed projector')

  const closedStart = Date.now()
  for (;;) {
    const remaining = (await listTargets(port)).filter(
      (target) => target.type === 'page' && target.url.includes('projector.html')
    )
    if (remaining.length === 0) break
    if (Date.now() - closedStart > 5000) {
      throw new Error('Projector CDP target did not close')
    }
    await sleep(100)
  }

  const closedChange = await admin.evaluate(`(async () => {
    const entered = await window.arbiterDesk.rounds.enterResult({
      roundNumber: 1,
      tableNumber: 1,
      result: '1-0'
    });
    const reopened = await window.arbiterDesk.projector.open();
    const backToPairings = await window.arbiterDesk.projector.update({
      view: 'PAIRINGS'
    });
    return { entered, reopened, backToPairings };
  })()`)
  assert(closedChange.entered.ok === true, 'admin changed result while projector closed')
  assert(closedChange.reopened.ok === true, 'admin reopened projector')

  const targetsAfterReopen = (await listTargets(port)).filter(
    (target) => target.type === 'page' && target.url.includes('projector.html')
  )
  assert(targetsAfterReopen.length === 1, 'exactly one projector window exists after reopen')
  const reopenedProjector = await connectCdp(targetsAfterReopen[0])

  const reopenedState = await waitForValue(
    reopenedProjector,
    `(() => {
      const root = document.querySelector('.projector-root');
      return {
        view: root?.getAttribute('data-view') ?? null,
        revision: Number(root?.getAttribute('data-revision') ?? 0),
        firstResult: document.querySelector('.virtual-row .result-box')?.textContent?.trim() ?? null,
        text: document.body.innerText
      };
    })()`,
    (value) =>
      value.view === 'PAIRINGS' &&
      value.revision > updateResult.beforeRevision &&
      value.firstResult === '1–0'
  )
  assert(reopenedState.firstResult === '1–0', 'reopened projector loaded a complete fresh snapshot')

  // Close projector once more so bounds are flushed to userData/projector.json.
  await admin.evaluate(`window.arbiterDesk.projector.close()`)
  await sleep(400)

  const persisted = JSON.parse(
    readFileSync(join(userData, 'projector.json'), 'utf8')
  )
  assert(persisted.theme === 'light' && persisted.view === 'PAIRINGS' && persisted.roundNumber === 1, 'projector preferences persisted in userData')
  assert(typeof persisted.displayId === 'number', 'projector display id persisted in userData')
  assert(
    persisted.bounds !== null &&
      persisted.bounds.width > 100 &&
      persisted.bounds.height > 100,
    'projector window bounds persisted in userData'
  )

  const projectorErrors = projector.errors.concat(reopenedProjector.errors)
  assert(projectorErrors.length === 0, `projector has zero console/runtime errors (${projectorErrors.length})`)
  assert(admin.errors.length === 0, `admin has zero console/runtime errors (${admin.errors.length})`)

  projector.close()
  reopenedProjector.close()
  admin.close()

  if (failures === 0) {
    const logLines = `${stdout}\n${stderr}`
      .split(/\r?\n/)
      .filter((line) => /error|exception|failed/i.test(line) && !/DevTools/i.test(line))
      .slice(0, 10)
    if (logLines.length > 0) {
      console.log('[smoke:step6] app log diagnostics:', logLines.join(' | '))
    }
  }
}

function stopChild() {
  if (child === null || child.killed) return
  const pid = child.pid
  child = null
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      stdio: 'ignore'
    })
  } else {
    try {
      process.kill(-pid, 'SIGTERM')
    } catch {
      // ignore
    }
  }
}

try {
  console.log('[smoke:step6] Building harness bundles...')
  await bundle('scripts/step6-print-harness.ts', printHarness)
  await bundle('scripts/step6-seed.ts', seedBundle)

  const seedResult = spawnSync(
    process.execPath,
    [seedBundle, userData, databasePath],
    {
      cwd: root,
      encoding: 'utf8',
      timeout: 120_000
    }
  )
  if (seedResult.status !== 0) {
    console.error(seedResult.stdout)
    console.error(seedResult.stderr)
    throw new Error(`Seed failed with ${String(seedResult.status)}`)
  }
  const seedLine = (seedResult.stdout ?? '')
    .split(/\r?\n/)
    .find((line) => line.startsWith('SEED_JSON:'))
  if (seedLine === undefined) {
    throw new Error('Seed did not print SEED_JSON')
  }
  const seed = JSON.parse(seedLine.slice('SEED_JSON:'.length))
  console.log(
    `[smoke:step6] Seeded tournament ${seed.tournamentId} with ${seed.matches} pairings`
  )

  if (process.env.SMOKE_STEP6_SKIP_PDF !== '1') {
    runPrintHarness()
  }
  await runProjectorRuntime(seed)

  if (failures > 0) {
    process.exitCode = 1
  } else {
    console.log('[smoke:step6] All Step 6 runtime checks passed.')
  }
} catch (error) {
  failures += 1
  console.error('[smoke:step6] aborted:', error)
  process.exitCode = 1
} finally {
  stopChild()
  try {
    rmSync(tempRoot, { recursive: true, force: true })
  } catch {
    // ignore cleanup errors
  }
  for (const generated of [printHarness, seedBundle]) {
    try {
      rmSync(generated, { force: true })
    } catch {
      // ignore cleanup errors
    }
  }
}
