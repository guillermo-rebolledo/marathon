import http from "node:http";
import { spawn } from "node:child_process";
import electronPath from "electron";

const VITE_DEV_SERVER_URL = "http://127.0.0.1:5173";
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";

let viteProcess;
let electronProcess;
let shuttingDown = false;

function waitForServer(url, retries = 100) {
  return new Promise((resolve, reject) => {
    const attempt = (remaining) => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });

      req.on("error", () => {
        if (remaining <= 0) {
          reject(new Error(`Timed out waiting for ${url}`));
          return;
        }

        setTimeout(() => attempt(remaining - 1), 250);
      });
    };

    attempt(retries);
  });
}

function stop(code = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  viteProcess?.kill();
  electronProcess?.kill();
  process.exit(code);
}

viteProcess = spawn(npmCommand, ["run", "dev:vite"], {
  stdio: "inherit",
  env: process.env,
});

viteProcess.on("exit", (code) => {
  if (!shuttingDown) {
    stop(code ?? 1);
  }
});

try {
  await waitForServer(VITE_DEV_SERVER_URL);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  stop(1);
}

electronProcess = spawn(electronPath, ["."], {
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "development",
    VITE_DEV_SERVER_URL,
  },
});

electronProcess.on("exit", (code) => {
  stop(code ?? 0);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => stop(0));
}
