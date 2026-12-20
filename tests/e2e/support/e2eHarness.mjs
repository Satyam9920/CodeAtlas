import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const E2E_DIR = path.resolve(__dirname, '..');
export const REPO_ROOT = path.resolve(E2E_DIR, '..', '..');
export const RUNTIME_DIR =
  process.env.E2E_RUNTIME_DIR || path.join(os.tmpdir(), 'codeatlas-e2e-runtime');
export const STATE_FILE = path.join(RUNTIME_DIR, 'runtime-state.json');

export const E2E_PORTS = {
  python: Number(process.env.E2E_PYTHON_PORT || 18001),
  backend: Number(process.env.E2E_BACKEND_PORT || 18080),
  frontend: Number(process.env.E2E_FRONTEND_PORT || 15173),
};

export const E2E_URLS = {
  python: `http://127.0.0.1:${E2E_PORTS.python}`,
  backend: `http://127.0.0.1:${E2E_PORTS.backend}`,
  frontend: `http://127.0.0.1:${E2E_PORTS.frontend}`,
};

const INTERNAL_TOKEN = 'codeatlas-e2e-internal-token';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveJavaHome() {
  if (process.env.JAVA_HOME && fs.existsSync(process.env.JAVA_HOME)) {
    return process.env.JAVA_HOME;
  }
  const bundledJdk23 = 'C:\\Program Files\\Java\\jdk-23';
  if (fs.existsSync(bundledJdk23)) {
    return bundledJdk23;
  }
  return null;
}

function resolveJavaExe(javaHome) {
  if (javaHome) {
    const candidate = path.join(
      javaHome,
      'bin',
      process.platform === 'win32' ? 'java.exe' : 'java',
    );
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return process.platform === 'win32' ? 'java.exe' : 'java';
}

function resolveMavenCmd() {
  const portableMvn = path.join(
    REPO_ROOT,
    '.tools',
    'apache-maven-3.9.9',
    'bin',
    process.platform === 'win32' ? 'mvn.cmd' : 'mvn',
  );
  if (fs.existsSync(portableMvn)) {
    return portableMvn;
  }
  return process.platform === 'win32' ? 'mvn.cmd' : 'mvn';
}

function resolvePythonExe() {
  const venvPython =
    process.platform === 'win32'
      ? path.join(REPO_ROOT, 'python-service', '.venv', 'Scripts', 'python.exe')
      : path.join(REPO_ROOT, 'python-service', '.venv', 'bin', 'python');
  if (!fs.existsSync(venvPython)) {
    throw new Error(`Python virtualenv interpreter not found at ${venvPython}`);
  }
  return venvPython;
}

function newestMtimeMs(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  let newest = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      newest = Math.max(newest, newestMtimeMs(full));
    } else {
      newest = Math.max(newest, fs.statSync(full).mtimeMs);
    }
  }
  return newest;
}

function resolveJavaMajorVersion(javaHome) {
  const javaExe = resolveJavaExe(javaHome);
  const result = spawnSync(javaExe, ['-version'], {
    stdio: 'pipe',
    encoding: 'utf-8',
  });
  const combined = `${result.stderr || ''}\n${result.stdout || ''}`;
  const match = combined.match(/version "(\d+)/);
  return match ? Number(match[1]) : 25;
}

function resolveBackendLaunch(javaHome) {
  const javaMajor = resolveJavaMajorVersion(javaHome);
  const useJava23Profile = javaMajor === 23;
  const targetDir = useJava23Profile ? 'target-java23' : 'target';
  const jarPath = path.join(
    REPO_ROOT,
    'java-backend',
    targetDir,
    'codeatlas-java-backend-0.1.0-SNAPSHOT.jar',
  );
  const srcMain = path.join(REPO_ROOT, 'java-backend', 'src', 'main');
  const pomPath = path.join(REPO_ROOT, 'java-backend', 'pom.xml');

  const jarExists = fs.existsSync(jarPath);
  const jarMtime = jarExists ? fs.statSync(jarPath).mtimeMs : 0;
  const latestSourceMtime = Math.max(
    newestMtimeMs(srcMain),
    fs.statSync(pomPath).mtimeMs,
  );

  if (jarExists && jarMtime >= latestSourceMtime) {
    return {
      cmd: resolveJavaExe(javaHome),
      args: ['-jar', jarPath],
      shell: false,
    };
  }

  const mvnCmd = resolveMavenCmd();
  const profileArgs = useJava23Profile ? ['-Pjava23'] : [];
  if (process.platform === 'win32') {
    return {
      cmd: process.env.ComSpec || 'cmd.exe',
      args: ['/d', '/c', mvnCmd, '-o', ...profileArgs, '-f', pomPath, 'spring-boot:run'],
      shell: false,
    };
  }
  return {
    cmd: mvnCmd,
    args: ['-o', ...profileArgs, '-f', pomPath, 'spring-boot:run'],
    shell: false,
  };
}

function generateFixtures(pythonExe, fixturesDir) {
  fs.mkdirSync(fixturesDir, { recursive: true });
  const sampleRoot = path.join(REPO_ROOT, 'sample-repositories');
  const acyclicSrc = path.join(REPO_ROOT, 'tests', 'evaluation', 'benchmarks', 'acyclic-dag-mini');
  const script = `
import pathlib, sys, zipfile

fixtures_dir = pathlib.Path(sys.argv[1])
sample_root = pathlib.Path(sys.argv[2])
acyclic_src = pathlib.Path(sys.argv[3])

def build_zip(src_dir: pathlib.Path, out_zip: pathlib.Path) -> None:
    files = sorted(
        p for p in src_dir.rglob("*")
        if p.is_file() and "__pycache__" not in p.parts and p.suffix != ".pyc"
    )
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in files:
            arcname = file_path.relative_to(src_dir).as_posix()
            info = zipfile.ZipInfo(arcname, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(info, file_path.read_bytes())

for name in ("java-sample-mini", "python-sample-mini", "mixed-polyglot-mini"):
    build_zip(sample_root / name, fixtures_dir / f"{name}.zip")

build_zip(acyclic_src, fixtures_dir / "acyclic-dag-mini.zip")

with zipfile.ZipFile(fixtures_dir / "zip-slip-evil.zip", "w", compression=zipfile.ZIP_DEFLATED) as zf:
    zf.writestr("../evil.java", "public class Evil {}\\n")

(fixtures_dir / "not-a-zip.txt").write_text("this is not a zip archive\\n", encoding="utf-8")
`;
  const result = spawnSync(pythonExe, ['-c', script, fixturesDir, sampleRoot, acyclicSrc], {
    cwd: REPO_ROOT,
    stdio: 'pipe',
    encoding: 'utf-8',
  });
  if (result.status !== 0) {
    throw new Error(
      `Failed to generate E2E fixtures.\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`,
    );
  }
  return {
    javaZip: path.join(fixturesDir, 'java-sample-mini.zip'),
    pythonZip: path.join(fixturesDir, 'python-sample-mini.zip'),
    mixedZip: path.join(fixturesDir, 'mixed-polyglot-mini.zip'),
    acyclicZip: path.join(fixturesDir, 'acyclic-dag-mini.zip'),
    zipSlipZip: path.join(fixturesDir, 'zip-slip-evil.zip'),
    invalidTextFile: path.join(fixturesDir, 'not-a-zip.txt'),
  };
}

function spawnLoggedProcess(cmd, args, options, logPath) {
  const outFd = fs.openSync(logPath, 'w');
  const child = spawn(cmd, args, {
    ...options,
    detached: process.platform !== 'win32',
    stdio: ['ignore', outFd, outFd],
  });
  return { child, outFd };
}

async function waitForHttpHealth(url, checkFn, timeoutMs, logPath, label) {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'no response yet';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      const bodyText = await response.text();
      if (checkFn(response.status, bodyText)) {
        return;
      }
      lastError = `HTTP ${response.status}: ${bodyText.slice(0, 300)}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await sleep(300);
  }
  const logTail = fs.existsSync(logPath)
    ? fs.readFileSync(logPath, 'utf-8').slice(-4000)
    : '(no log file)';
  throw new Error(
    `Timed out waiting for ${label} at ${url} (${lastError}).\nLog tail:\n${logTail}`,
  );
}

function killProcessTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      stdio: 'ignore',
    });
  } else {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // Already exited
      }
    }
  }
}

export async function startE2EStack() {
  fs.rmSync(RUNTIME_DIR, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  const dataDir = path.join(RUNTIME_DIR, 'data');
  const workspacesDir = path.join(RUNTIME_DIR, 'workspaces');
  const fixturesDir = path.join(RUNTIME_DIR, 'fixtures');
  const logsDir = path.join(RUNTIME_DIR, 'logs');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(workspacesDir, { recursive: true });
  fs.mkdirSync(logsDir, { recursive: true });

  const pythonExe = resolvePythonExe();
  const javaHome = resolveJavaHome();
  const backendLaunch = resolveBackendLaunch(javaHome);
  const fixtures = generateFixtures(pythonExe, fixturesDir);
  const dbPath = path.join(dataDir, 'codeatlas-e2e.db');
  const schemaPath = path.join(REPO_ROOT, 'shared', 'graph-schema', 'graph.v1.schema.json');

  const spawned = [];
  const openFds = [];

  try {
    // 1. Start Python FastAPI service
    const pythonLog = path.join(logsDir, 'python-service.log');
    const pythonProc = spawnLoggedProcess(
      pythonExe,
      [
        '-m',
        'uvicorn',
        'app.main:app',
        '--host',
        '127.0.0.1',
        '--port',
        String(E2E_PORTS.python),
      ],
      {
        cwd: path.join(REPO_ROOT, 'python-service'),
        env: {
          ...process.env,
          PYTHON_SERVICE_HOST: '127.0.0.1',
          PYTHON_SERVICE_PORT: String(E2E_PORTS.python),
          INTERNAL_API_TOKEN: INTERNAL_TOKEN,
          ENABLE_API_DOCS: 'false',
          ALLOW_WORKSPACE_PATH: 'false',
        },
        shell: false,
      },
      pythonLog,
    );
    spawned.push({ name: 'python', pid: pythonProc.child.pid });
    openFds.push(pythonProc.outFd);

    await waitForHttpHealth(
      `${E2E_URLS.python}/health`,
      (status, body) => status === 200 && body.includes('"UP"'),
      30_000,
      pythonLog,
      'Python FastAPI service',
    );

    // 2. Start Spring Boot Java backend with isolated temporary SQLite DB
    const backendLog = path.join(logsDir, 'java-backend.log');
    const backendEnv = {
      ...process.env,
      SERVER_PORT: String(E2E_PORTS.backend),
      PYTHON_SERVICE_URL: E2E_URLS.python,
      INTERNAL_API_TOKEN: INTERNAL_TOKEN,
      CODEATLAS_DB_PATH: dbPath,
      CODEATLAS_TEMP_DIR: workspacesDir,
      CODEATLAS_SCHEMA_PATH: schemaPath,
      CORS_ALLOWED_ORIGINS: `${E2E_URLS.frontend},http://localhost:${E2E_PORTS.frontend}`,
    };
    if (javaHome) {
      backendEnv.JAVA_HOME = javaHome;
    }
    const backendProc = spawnLoggedProcess(
      backendLaunch.cmd,
      backendLaunch.args,
      {
        cwd: path.join(REPO_ROOT, 'java-backend'),
        env: backendEnv,
        shell: backendLaunch.shell,
      },
      backendLog,
    );
    spawned.push({ name: 'backend', pid: backendProc.child.pid });
    openFds.push(backendProc.outFd);

    await waitForHttpHealth(
      `${E2E_URLS.backend}/health`,
      (status, body) => {
        if (status !== 200) return false;
        try {
          const parsed = JSON.parse(body);
          return (
            parsed.status === 'UP' &&
            parsed.database === 'UP' &&
            parsed.python_service === 'UP'
          );
        } catch {
          return false;
        }
      },
      45_000,
      backendLog,
      'Spring Boot Java backend',
    );

    if (fs.existsSync(backendLog)) {
      const match = fs
        .readFileSync(backendLog, 'utf-8')
        .match(/Starting CodeAtlasApplication.*with PID (\d+)/);
      if (match) {
        const jvmPid = Number(match[1]);
        if (Number.isFinite(jvmPid) && jvmPid !== backendProc.child.pid) {
          spawned.push({ name: 'spring-jvm', pid: jvmPid });
        }
      }
    }

    // 3. Start Vite React frontend pointing exclusively at the E2E backend
    const frontendDir = path.join(REPO_ROOT, 'frontend');
    const viteBin = path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js');
    const frontendLog = path.join(logsDir, 'frontend.log');
    const frontendProc = spawnLoggedProcess(
      process.execPath,
      [viteBin, '--host', '127.0.0.1', '--port', String(E2E_PORTS.frontend), '--strictPort'],
      {
        cwd: frontendDir,
        env: {
          ...process.env,
          VITE_API_BASE_URL: E2E_URLS.backend,
        },
        shell: false,
      },
      frontendLog,
    );
    spawned.push({ name: 'frontend', pid: frontendProc.child.pid });
    openFds.push(frontendProc.outFd);

    await waitForHttpHealth(
      E2E_URLS.frontend,
      (status, body) => status === 200 && body.includes('CodeAtlas'),
      30_000,
      frontendLog,
      'React Vite frontend',
    );

    for (const fd of openFds) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }

    const state = {
      ports: E2E_PORTS,
      urls: E2E_URLS,
      dbPath,
      workspacesDir,
      fixtures,
      pids: spawned,
    };
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
    return state;
  } catch (err) {
    for (const fd of openFds) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
    for (const proc of [...spawned].reverse()) {
      killProcessTree(proc.pid);
    }
    throw err;
  }
}

export async function stopE2EStack() {
  if (fs.existsSync(STATE_FILE)) {
    try {
      const state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
      for (const proc of [...(state.pids || [])].reverse()) {
        killProcessTree(proc.pid);
      }
    } catch {
      // ignore malformed state during cleanup
    }
  }
  await sleep(800);
  try {
    fs.rmSync(RUNTIME_DIR, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 300,
    });
  } catch {
    // Best-effort cleanup if Windows holds a brief handle on temp logs right after process kill.
  }
}

export function readE2EState() {
  if (!fs.existsSync(STATE_FILE)) {
    throw new Error(`E2E runtime state file not found at ${STATE_FILE}.`);
  }
  return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
}
