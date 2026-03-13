import "./styles.css";
import * as monaco from "monaco-editor";
import { SourceMapConsumer } from "source-map-js";
import * as ts from "typescript";
import "monaco-editor/min/vs/editor/editor.main.css";
import editorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import tsWorker from "monaco-editor/esm/vs/language/typescript/ts.worker?worker";
import { JS_SAMPLE, TS_SAMPLE } from "./samples.js";

self.MonacoEnvironment = {
  getWorker(_moduleId, label) {
    if (label === "typescript" || label === "javascript") {
      return new tsWorker();
    }

    return new editorWorker();
  },
};

const WORKER_BOOTSTRAP = `
  'use strict';
  var MAX_FORMATTED_CHARS = 4000;
  var MAX_LOG_COUNT = 250;
  var MAX_TIMER_COUNT = 200;
  var _logCount = 0;
  var _timerCount = 0;
  var _nativeSetTimeout = self.setTimeout.bind(self);
  var _nativeClearTimeout = self.clearTimeout.bind(self);
  var _nativeSetInterval = self.setInterval.bind(self);
  var _nativeClearInterval = self.clearInterval.bind(self);
  var _codeLabel = 'marathon-user-code.js';

  function _blocked(name) {
    throw new Error(name + ' is disabled in this sandbox');
  }

  function _trim(text) {
    return text.length > MAX_FORMATTED_CHARS
      ? text.slice(0, MAX_FORMATTED_CHARS) + '… [truncated]'
      : text;
  }

  function _trackTimer(id) {
    _timerCount += 1;
    return id;
  }

  function _releaseTimer() {
    _timerCount = Math.max(0, _timerCount - 1);
  }

  function _guardTimers(kind) {
    if (_timerCount >= MAX_TIMER_COUNT) {
      throw new Error(kind + ' limit reached (' + MAX_TIMER_COUNT + ')');
    }
  }

  function _emit(type, args) {
    return _emitWithLocation(type, args, null);
  }

  function _emitWithLocation(type, args, loc) {
    _logCount += 1;
    if (_logCount > MAX_LOG_COUNT) {
      self.postMessage({ t: 'error', args: ['Log limit reached. Execution stopped.'] });
      self.postMessage({ t: 'done', error: true });
      return false;
    }

    self.postMessage({ t: type, args: args, loc: loc });
    return true;
  }

  function _parseLocationFromStack(stack) {
    if (!stack) return null;
    var escaped = _codeLabel.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
    var match = stack.match(new RegExp(escaped + ':(\\\\d+):(\\\\d+)'));
    if (!match) return null;
    return {
      line: Number(match[1]),
      column: Number(match[2]),
    };
  }

  function _captureLocation() {
    try {
      throw new Error('__trace__');
    } catch (error) {
      return _parseLocationFromStack(error && error.stack);
    }
  }

  function _errorPayload(error) {
    if (error instanceof Error) {
      return {
        message: _trim(error.toString()),
        loc: _parseLocationFromStack(error.stack),
      };
    }

    return {
      message: _trim(String(error)),
      loc: null,
    };
  }

  function _fmt(v) {
    if (v === null) return 'null';
    if (v === undefined) return 'undefined';
    if (v instanceof Error) return _trim(v.stack || v.toString());
    if (typeof v === 'string') return _trim(v);
    if (typeof v === 'bigint') return _trim(v.toString() + 'n');
    if (typeof v === 'symbol') return _trim(v.toString());
    if (typeof v === 'function') return _trim('[Function: ' + (v.name || 'anonymous') + ']');
    if (typeof v === 'object') {
      try {
        return _trim(JSON.stringify(v, function (_k, val) {
          if (typeof val === 'bigint') return val.toString() + 'n';
          if (typeof val === 'function') return '[Function]';
          return val;
        }, 2));
      } catch (error) {
        return _trim(Object.prototype.toString.call(v));
      }
    }

    return _trim(String(v));
  }

  var _c = {
    log: function () { _emit('log', Array.prototype.slice.call(arguments, 0, 20).map(_fmt)); },
    warn: function () { _emit('warn', Array.prototype.slice.call(arguments, 0, 20).map(_fmt)); },
    error: function () { _emitWithLocation('error', Array.prototype.slice.call(arguments, 0, 20).map(_fmt), _captureLocation()); },
    info: function () { _emit('log', Array.prototype.slice.call(arguments, 0, 20).map(_fmt)); },
    debug: function () { _emit('log', Array.prototype.slice.call(arguments, 0, 20).map(_fmt)); },
  };
  Object.defineProperty(self, 'console', { value: _c, writable: false, configurable: false });
  Object.defineProperty(self, 'fetch', { value: function () { return Promise.reject(new Error('Network access is disabled in this sandbox')); }, writable: false, configurable: false });
  Object.defineProperty(self, 'WebSocket', { value: function () { _blocked('WebSocket'); }, writable: false, configurable: false });
  Object.defineProperty(self, 'EventSource', { value: function () { _blocked('EventSource'); }, writable: false, configurable: false });
  Object.defineProperty(self, 'Worker', { value: function () { _blocked('Worker'); }, writable: false, configurable: false });
  Object.defineProperty(self, 'SharedWorker', { value: function () { _blocked('SharedWorker'); }, writable: false, configurable: false });
  Object.defineProperty(self, 'BroadcastChannel', { value: function () { _blocked('BroadcastChannel'); }, writable: false, configurable: false });
  Object.defineProperty(self, 'XMLHttpRequest', { value: function () { _blocked('XMLHttpRequest'); }, writable: false, configurable: false });
  Object.defineProperty(self, 'importScripts', { value: function () { _blocked('importScripts'); }, writable: false, configurable: false });
  Object.defineProperty(self, 'indexedDB', { value: undefined, writable: false, configurable: false });
  Object.defineProperty(self, 'caches', { value: undefined, writable: false, configurable: false });
  Object.defineProperty(self, 'setTimeout', {
    value: function (fn, delay) {
      _guardTimers('setTimeout');
      var args = Array.prototype.slice.call(arguments, 2);
      var wrapped = function () {
        _releaseTimer();
        return fn.apply(undefined, args);
      };
      return _trackTimer(_nativeSetTimeout(wrapped, delay));
    },
    writable: false,
    configurable: false,
  });
  Object.defineProperty(self, 'clearTimeout', {
    value: function (id) {
      _releaseTimer();
      return _nativeClearTimeout(id);
    },
    writable: false,
    configurable: false,
  });
  Object.defineProperty(self, 'setInterval', {
    value: function (fn, delay) {
      _guardTimers('setInterval');
      var args = Array.prototype.slice.call(arguments, 2);
      return _trackTimer(_nativeSetInterval(function () {
        return fn.apply(undefined, args);
      }, delay));
    },
    writable: false,
    configurable: false,
  });
  Object.defineProperty(self, 'clearInterval', {
    value: function (id) {
      _releaseTimer();
      return _nativeClearInterval(id);
    },
    writable: false,
    configurable: false,
  });

  self.addEventListener('unhandledrejection', function (event) {
    var payload = _errorPayload(event.reason || new Error('Unhandled promise rejection'));
    self.postMessage({ t: 'error', args: [payload.message], loc: payload.loc });
    self.postMessage({ t: 'done', error: true });
  });

  self.onmessage = async function (event) {
    if (!event.data || event.data.t !== 'run') return;
    _codeLabel = event.data.codeLabel || _codeLabel;

    try {
      var AsyncFn = Object.getPrototypeOf(async function () {}).constructor;
      await AsyncFn(event.data.code)();
      self.postMessage({ t: 'done', error: false });
    } catch (error) {
      var payload = _errorPayload(error);
      self.postMessage({ t: 'error', args: [payload.message], loc: payload.loc });
      self.postMessage({ t: 'done', error: true });
    }
  };
`;

const MAX_SOURCE_LENGTH = 100_000;
const MAX_SOURCE_LINES = 2_000;
const MAX_LINE_LENGTH = 2_000;
const MAX_OUTPUT_ENTRIES = 250;
const MAX_OUTPUT_CHARS = 24_000;
const MAX_TRANSPILED_LENGTH = 150_000;
const MIN_PANEL_WIDTH = 280;
const SPLITTER_WIDTH = 10;
const PANEL_RATIO_KEY = "marathon.panelRatio";
const USER_CODE_LABEL = "marathon-user-code.js";
const USER_CODE_ASYNC_WRAPPER_LINE_OFFSET = 2;

const state = {
  lang: "ts",
  autoRun: false,
  activeExecution: null,
  debounceTimer: null,
  isResizing: false,
  outputChars: 0,
  outputEntries: 0,
  panelRatio: 0.5,
  running: false,
};

const dom = {
  autoPill: document.getElementById("auto-pill"),
  btnJs: document.getElementById("btn-js"),
  btnTs: document.getElementById("btn-ts"),
  clearBtn: document.getElementById("clear-btn"),
  execTime: document.getElementById("exec-time"),
  cursorPos: document.getElementById("cursor-pos"),
  fileLabel: document.getElementById("file-label"),
  langLabel: document.getElementById("lang-label"),
  logoSuffix: document.querySelector(".logo em"),
  main: document.getElementById("main"),
  outputWrap: document.getElementById("output-wrap"),
  outputPanel: document.getElementById("output-panel"),
  runBtn: document.getElementById("run-btn"),
  runIcon: document.querySelector(".run-tri"),
  shortcutHint: document.getElementById("shortcut-hint"),
  splitter: document.getElementById("splitter"),
  statusDot: document.getElementById("status-dot"),
  statusText: document.getElementById("status-text"),
  editorPanel: document.getElementById("editor-panel"),
};

initializePanelLayout();

if (window.desktop?.platform !== "darwin") {
  dom.shortcutHint.textContent = "Ctrl↵";
}

window.addEventListener("error", (event) => {
  addEntry("error", event.message || "Unexpected renderer error");
  resetRunState();
  setStatus("error", "renderer error");
});

window.addEventListener("unhandledrejection", (event) => {
  const reason =
    event.reason instanceof Error
      ? event.reason.message
      : String(event.reason || "Unhandled promise rejection");
  addEntry("error", reason);
  resetRunState();
  setStatus("error", "renderer error");
});

monaco.languages.typescript.javascriptDefaults.setCompilerOptions({
  allowNonTsExtensions: true,
  target: monaco.languages.typescript.ScriptTarget.ES2020,
});

monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
  allowNonTsExtensions: true,
  target: monaco.languages.typescript.ScriptTarget.ES2020,
  strict: false,
});

monaco.editor.defineTheme("exec-dark", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "comment", foreground: "4a4a4a", fontStyle: "italic" },
    { token: "keyword", foreground: "c792ea" },
    { token: "string", foreground: "c3e88d" },
    { token: "number", foreground: "f78c6c" },
    { token: "type", foreground: "ffcb6b" },
  ],
  colors: {
    "editor.background": "#080808",
    "editor.foreground": "#c0c0c0",
    "editor.lineHighlightBackground": "#0f0f0f",
    "editor.selectionBackground": "#F0A50026",
    "editorCursor.foreground": "#F0A500",
    "editorLineNumber.foreground": "#303030",
    "editorLineNumber.activeForeground": "#585858",
    "editor.inactiveSelectionBackground": "#F0A50015",
    "editorIndentGuide.background": "#1a1a1a",
    "editorGutter.background": "#080808",
    "scrollbarSlider.background": "#ffffff10",
    "scrollbarSlider.hoverBackground": "#ffffff1a",
  },
});

const editor = monaco.editor.create(document.getElementById("editor-wrap"), {
  value: TS_SAMPLE,
  language: "typescript",
  theme: "exec-dark",
  fontSize: 13,
  fontFamily:
    "'SF Mono', 'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'IBM Plex Mono', monospace",
  fontLigatures: true,
  lineHeight: 21,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  automaticLayout: true,
  padding: { top: 14, bottom: 14 },
  smoothScrolling: true,
  cursorBlinking: "smooth",
  cursorSmoothCaretAnimation: "on",
  renderLineHighlight: "line",
  bracketPairColorization: { enabled: true },
  guides: { bracketPairs: false, indentation: true },
  overviewRulerLanes: 0,
  hideCursorInOverviewRuler: true,
  scrollbar: { verticalScrollbarSize: 5, horizontalScrollbarSize: 5 },
  renderWhitespace: "none",
  tabSize: 2,
});

editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
  runCode({ stopIfRunning: true });
});

editor.onDidChangeCursorPosition(() => {
  updateCursorPosition();
});

editor.onDidChangeCursorSelection(() => {
  updateCursorPosition();
});

editor.onDidChangeModelContent(() => {
  if (!state.autoRun) {
    return;
  }

  clearTimeout(state.debounceTimer);
  state.debounceTimer = setTimeout(() => {
    runCode({ stopIfRunning: false });
  }, 800);
});

dom.btnJs.addEventListener("click", () => setLang("js"));
dom.btnTs.addEventListener("click", () => setLang("ts"));
dom.autoPill.addEventListener("click", toggleAuto);
dom.runBtn.addEventListener("click", () => runCode({ stopIfRunning: true }));
dom.clearBtn.addEventListener("click", clearOutput);
dom.splitter.addEventListener("pointerdown", startResize);
window.addEventListener("resize", applyPanelLayout);

updateCursorPosition();

function clampPanelRatio(ratio) {
  const totalWidth = dom.main.clientWidth;
  const availableWidth = totalWidth - SPLITTER_WIDTH;
  if (availableWidth <= MIN_PANEL_WIDTH * 2) {
    return 0.5;
  }

  const minRatio = MIN_PANEL_WIDTH / availableWidth;
  const maxRatio = 1 - minRatio;
  return Math.min(Math.max(ratio, minRatio), maxRatio);
}

function applyPanelLayout() {
  state.panelRatio = clampPanelRatio(state.panelRatio);
  const percent = `${state.panelRatio * 100}%`;
  dom.editorPanel.style.flexBasis = percent;
  localStorage.setItem(PANEL_RATIO_KEY, String(state.panelRatio));
}

function initializePanelLayout() {
  const savedRatio = Number.parseFloat(localStorage.getItem(PANEL_RATIO_KEY) || "");
  if (Number.isFinite(savedRatio)) {
    state.panelRatio = savedRatio;
  }
  applyPanelLayout();
}

function updatePanelRatio(clientX) {
  const bounds = dom.main.getBoundingClientRect();
  const nextRatio = (clientX - bounds.left) / bounds.width;
  state.panelRatio = clampPanelRatio(nextRatio);
  applyPanelLayout();
}

function stopResize() {
  if (!state.isResizing) {
    return;
  }

  state.isResizing = false;
  document.body.classList.remove("is-resizing");
  window.removeEventListener("pointermove", onResizeMove);
  window.removeEventListener("pointerup", stopResize);
}

function onResizeMove(event) {
  updatePanelRatio(event.clientX);
}

function startResize(event) {
  event.preventDefault();
  state.isResizing = true;
  document.body.classList.add("is-resizing");
  dom.splitter.setPointerCapture?.(event.pointerId);
  updatePanelRatio(event.clientX);
  window.addEventListener("pointermove", onResizeMove);
  window.addEventListener("pointerup", stopResize, { once: true });
}

function setLang(lang) {
  state.lang = lang;
  dom.btnJs.classList.toggle("active", lang === "js");
  dom.btnTs.classList.toggle("active", lang === "ts");
  dom.fileLabel.textContent = lang === "ts" ? "index.ts" : "index.js";
  dom.langLabel.textContent = lang === "ts" ? "TypeScript" : "JavaScript";
  dom.logoSuffix.textContent = lang === "ts" ? ".ts" : ".js";
  document.title = lang === "ts" ? "Marathon.ts" : "Marathon.js";

  const previousValue = editor.getValue();
  const isDefaultJs = previousValue === JS_SAMPLE;
  const isDefaultTs = previousValue === TS_SAMPLE;
  const nextValue =
    lang === "ts" && isDefaultJs
      ? TS_SAMPLE
      : lang === "js" && isDefaultTs
        ? JS_SAMPLE
        : previousValue;

  monaco.editor.setModelLanguage(
    editor.getModel(),
    lang === "ts" ? "typescript" : "javascript",
  );

  if (nextValue !== previousValue) {
    editor.setValue(nextValue);
  }
}

function toggleAuto() {
  state.autoRun = !state.autoRun;
  dom.autoPill.classList.toggle("on", state.autoRun);
}

function setStatus(type, text) {
  dom.statusDot.className = type || "";
  dom.statusText.textContent = text;
}

function updateCursorPosition() {
  const position = editor.getPosition();
  if (!position) {
    dom.cursorPos.textContent = "Ln -, Col -";
    return;
  }

  dom.cursorPos.textContent = `Ln ${position.lineNumber}, Col ${position.column}`;
}

function removeEmptyState() {
  document.getElementById("empty-state")?.remove();
}

function addDivider() {
  removeEmptyState();
  const divider = document.createElement("hr");
  divider.className = "out-divider";
  dom.outputWrap.appendChild(divider);
  state.outputChars = 0;
  state.outputEntries = 0;
}

function addEntry(type, text) {
  removeEmptyState();

  const row = document.createElement("div");
  row.className = `out-entry out-${type}`;

  const label = document.createElement("span");
  label.className = "out-label";
  label.textContent = type;

  const body = document.createElement("span");
  body.className = "out-text";
  body.textContent = text;

  row.append(label, body);
  dom.outputWrap.appendChild(row);
  dom.outputWrap.scrollTop = dom.outputWrap.scrollHeight;
  state.outputEntries += 1;
  state.outputChars += text.length;
}

function normalizeLocation(loc, sourceMapConsumer) {
  if (!loc) {
    return null;
  }

  const adjustedLoc = {
    line: Math.max(1, loc.line - USER_CODE_ASYNC_WRAPPER_LINE_OFFSET),
    column: loc.column,
  };

  if (!sourceMapConsumer) {
    return adjustedLoc;
  }

  const original = sourceMapConsumer.originalPositionFor({
    line: adjustedLoc.line,
    column: Math.max(0, adjustedLoc.column - 1),
  });

  if (!original.line || original.column == null) {
    return adjustedLoc;
  }

  return {
    line: original.line,
    column: original.column + 1,
  };
}

function formatConsoleText(type, data, sourceMapConsumer) {
  const baseText = (data.args || []).join(" ");
  if (type !== "error") {
    return baseText;
  }

  const loc = normalizeLocation(data.loc, sourceMapConsumer);
  if (!loc) {
    return baseText;
  }

  return `${baseText} (line ${loc.line}:${loc.column})`;
}

function clearOutput() {
  dom.outputWrap.innerHTML = `
    <div id="empty-state">
      <div class="empty-glyph">⬚</div>
      <span>Run code to see output</span>
    </div>
  `;
  dom.execTime.textContent = "—";
  state.outputChars = 0;
  state.outputEntries = 0;
  setStatus("", "ready");
}

function resetRunState() {
  state.activeExecution = null;
  state.running = false;
  dom.runBtn.classList.remove("running");
  dom.runIcon.textContent = "▶";
}

function stopCurrentRun(message = "Execution stopped.") {
  if (!state.activeExecution) {
    return false;
  }

  addEntry("meta", message);
  state.activeExecution.finish({ stopped: true });
  return true;
}

function validateSource(code) {
  if (code.length > MAX_SOURCE_LENGTH) {
    return `Source is too large (${code.length} characters). Limit is ${MAX_SOURCE_LENGTH}.`;
  }

  const lines = code.split("\n");
  if (lines.length > MAX_SOURCE_LINES) {
    return `Source has too many lines (${lines.length}). Limit is ${MAX_SOURCE_LINES}.`;
  }

  const longLine = lines.findIndex((line) => line.length > MAX_LINE_LENGTH);
  if (longLine >= 0) {
    return `Line ${longLine + 1} is too long (${lines[longLine].length} characters). Limit is ${MAX_LINE_LENGTH}.`;
  }

  return null;
}

async function runCode({ stopIfRunning = true } = {}) {
  if (state.running) {
    if (stopIfRunning) {
      stopCurrentRun();
    }
    return;
  }

  const code = editor.getValue();
  if (!code.trim()) {
    return;
  }

  const sourceError = validateSource(code);
  if (sourceError) {
    addEntry("error", sourceError);
    setStatus("error", "source too large");
    return;
  }

  state.running = true;
  dom.runBtn.classList.add("running");
  dom.runIcon.textContent = "◼";
  setStatus("running", "running…");

  if (dom.outputWrap.querySelector(".out-entry")) {
    addDivider();
  }

  let execCode = code;
  let hasError = false;
  let didOutput = false;
  let sourceMapConsumer = null;
  let wasStopped = false;

  if (state.lang === "ts") {
    try {
      const output = ts.transpileModule(code, {
        compilerOptions: {
          target: ts.ScriptTarget.ES2020,
          module: ts.ModuleKind.None,
          strict: false,
          experimentalDecorators: true,
          sourceMap: true,
        },
        fileName: "marathon-user-code.ts",
        reportDiagnostics: true,
      });

      if (output.diagnostics?.length) {
        for (const diagnostic of output.diagnostics) {
          const message = ts.flattenDiagnosticMessageText(
            diagnostic.messageText,
            "\n",
          );
          let location = "";

          if (diagnostic.file && diagnostic.start != null) {
            const point = diagnostic.file.getLineAndCharacterOfPosition(
              diagnostic.start,
            );
            location = ` [${point.line + 1}:${point.character + 1}]`;
          }

          addEntry("error", `TS${diagnostic.code}${location}: ${message}`);
          hasError = true;
        }
      }

      execCode = output.outputText;
      if (output.sourceMapText) {
        sourceMapConsumer = new SourceMapConsumer(JSON.parse(output.sourceMapText));
      }
      if (execCode.length > MAX_TRANSPILED_LENGTH) {
        addEntry(
          "error",
          `Compiled output is too large (${execCode.length} characters). Limit is ${MAX_TRANSPILED_LENGTH}.`,
        );
        hasError = true;
      }
    } catch (error) {
      addEntry(
        "error",
        `Compile error: ${error instanceof Error ? error.message : String(error)}`,
      );
      hasError = true;
    }
  }

  const startedAt = performance.now();

  if (!hasError) {
    await new Promise((resolve) => {
      let settled = false;
      const blob = new Blob([WORKER_BOOTSTRAP], {
        type: "application/javascript",
      });
      const blobUrl = URL.createObjectURL(blob);
      const worker = new Worker(blobUrl);

      const finish = ({ error = false, stopped = false } = {}) => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timeoutId);
        worker.terminate();
        URL.revokeObjectURL(blobUrl);
        state.activeExecution = null;
        if (error) {
          hasError = true;
        }
        if (stopped) {
          wasStopped = true;
        }
        resolve();
      };

      state.activeExecution = { finish };

      const timeoutId = setTimeout(() => {
        addEntry("error", "Execution timed out (5s) — possible infinite loop");
        finish({ error: true });
      }, 5000);

      worker.onmessage = ({ data }) => {
        if (data.t === "log" || data.t === "warn" || data.t === "error") {
          const nextText = formatConsoleText(data.t, data, sourceMapConsumer);
          if (
            state.outputEntries >= MAX_OUTPUT_ENTRIES ||
            state.outputChars + nextText.length > MAX_OUTPUT_CHARS
          ) {
            addEntry("error", "Output limit reached. Execution stopped.");
            finish({ error: true });
            return;
          }

          didOutput = true;
          addEntry(data.t, nextText);
          if (data.t === "error") {
            hasError = true;
          }
          return;
        }

        if (data.t === "done") {
          finish({ error: data.error });
        }
      };

      worker.onerror = (event) => {
        addEntry("error", event.message || "Worker error");
        finish({ error: true });
      };

      worker.postMessage({
        t: "run",
        code: `${execCode}\n//# sourceURL=${USER_CODE_LABEL}`,
        codeLabel: USER_CODE_LABEL,
      });
    });
  }

  const elapsed = performance.now() - startedAt;
  dom.execTime.textContent =
    elapsed < 1 ? `${elapsed.toFixed(2)}ms` : `${elapsed.toFixed(1)}ms`;

  if (!didOutput && !hasError) {
    addEntry("success", "✓  no output");
  }

  if (wasStopped) {
    setStatus("", "stopped");
  } else if (hasError) {
    setStatus("error", "error");
  } else {
    setStatus("ok", "ok");
    setTimeout(() => {
      if (!state.running) {
        setStatus("", "ready");
      }
    }, 2500);
  }

  sourceMapConsumer?.destroy?.();
  resetRunState();
}
