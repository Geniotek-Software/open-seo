import { pbkdf2Sync } from "node:crypto";

var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// node_modules/unenv/dist/runtime/_internal/utils.mjs
// @__NO_SIDE_EFFECTS__
function createNotImplementedError(name) {
  return new Error(`[unenv] ${name} is not implemented yet!`);
}
__name(createNotImplementedError, "createNotImplementedError");
// @__NO_SIDE_EFFECTS__
function notImplemented(name) {
  const fn = /* @__PURE__ */ __name(() => {
    throw /* @__PURE__ */ createNotImplementedError(name);
  }, "fn");
  return Object.assign(fn, { __unenv__: true });
}
__name(notImplemented, "notImplemented");

// node_modules/unenv/dist/runtime/node/internal/perf_hooks/performance.mjs
var _timeOrigin = globalThis.performance?.timeOrigin ?? Date.now();
var _performanceNow = globalThis.performance?.now ? globalThis.performance.now.bind(globalThis.performance) : () => Date.now() - _timeOrigin;
var nodeTiming = {
  name: "node",
  entryType: "node",
  startTime: 0,
  duration: 0,
  nodeStart: 0,
  v8Start: 0,
  bootstrapComplete: 0,
  environment: 0,
  loopStart: 0,
  loopExit: 0,
  idleTime: 0,
  uvMetricsInfo: {
    loopCount: 0,
    events: 0,
    eventsWaiting: 0
  },
  detail: void 0,
  toJSON() {
    return this;
  }
};
var PerformanceEntry = class {
  static {
    __name(this, "PerformanceEntry");
  }
  __unenv__ = true;
  detail;
  entryType = "event";
  name;
  startTime;
  constructor(name, options) {
    this.name = name;
    this.startTime = options?.startTime || _performanceNow();
    this.detail = options?.detail;
  }
  get duration() {
    return _performanceNow() - this.startTime;
  }
  toJSON() {
    return {
      name: this.name,
      entryType: this.entryType,
      startTime: this.startTime,
      duration: this.duration,
      detail: this.detail
    };
  }
};
var PerformanceMark = class PerformanceMark2 extends PerformanceEntry {
  static {
    __name(this, "PerformanceMark");
  }
  entryType = "mark";
  constructor() {
    super(...arguments);
  }
  get duration() {
    return 0;
  }
};
var PerformanceMeasure = class extends PerformanceEntry {
  static {
    __name(this, "PerformanceMeasure");
  }
  entryType = "measure";
};
var PerformanceResourceTiming = class extends PerformanceEntry {
  static {
    __name(this, "PerformanceResourceTiming");
  }
  entryType = "resource";
  serverTiming = [];
  connectEnd = 0;
  connectStart = 0;
  decodedBodySize = 0;
  domainLookupEnd = 0;
  domainLookupStart = 0;
  encodedBodySize = 0;
  fetchStart = 0;
  initiatorType = "";
  name = "";
  nextHopProtocol = "";
  redirectEnd = 0;
  redirectStart = 0;
  requestStart = 0;
  responseEnd = 0;
  responseStart = 0;
  secureConnectionStart = 0;
  startTime = 0;
  transferSize = 0;
  workerStart = 0;
  responseStatus = 0;
};
var PerformanceObserverEntryList = class {
  static {
    __name(this, "PerformanceObserverEntryList");
  }
  __unenv__ = true;
  getEntries() {
    return [];
  }
  getEntriesByName(_name, _type) {
    return [];
  }
  getEntriesByType(type) {
    return [];
  }
};
var Performance = class {
  static {
    __name(this, "Performance");
  }
  __unenv__ = true;
  timeOrigin = _timeOrigin;
  eventCounts = /* @__PURE__ */ new Map();
  _entries = [];
  _resourceTimingBufferSize = 0;
  navigation = void 0;
  timing = void 0;
  timerify(_fn, _options) {
    throw createNotImplementedError("Performance.timerify");
  }
  get nodeTiming() {
    return nodeTiming;
  }
  eventLoopUtilization() {
    return {};
  }
  markResourceTiming() {
    return new PerformanceResourceTiming("");
  }
  onresourcetimingbufferfull = null;
  now() {
    if (this.timeOrigin === _timeOrigin) {
      return _performanceNow();
    }
    return Date.now() - this.timeOrigin;
  }
  clearMarks(markName) {
    this._entries = markName ? this._entries.filter((e) => e.name !== markName) : this._entries.filter((e) => e.entryType !== "mark");
  }
  clearMeasures(measureName) {
    this._entries = measureName ? this._entries.filter((e) => e.name !== measureName) : this._entries.filter((e) => e.entryType !== "measure");
  }
  clearResourceTimings() {
    this._entries = this._entries.filter((e) => e.entryType !== "resource" || e.entryType !== "navigation");
  }
  getEntries() {
    return this._entries;
  }
  getEntriesByName(name, type) {
    return this._entries.filter((e) => e.name === name && (!type || e.entryType === type));
  }
  getEntriesByType(type) {
    return this._entries.filter((e) => e.entryType === type);
  }
  mark(name, options) {
    const entry = new PerformanceMark(name, options);
    this._entries.push(entry);
    return entry;
  }
  measure(measureName, startOrMeasureOptions, endMark) {
    let start;
    let end;
    if (typeof startOrMeasureOptions === "string") {
      start = this.getEntriesByName(startOrMeasureOptions, "mark")[0]?.startTime;
      end = this.getEntriesByName(endMark, "mark")[0]?.startTime;
    } else {
      start = Number.parseFloat(startOrMeasureOptions?.start) || this.now();
      end = Number.parseFloat(startOrMeasureOptions?.end) || this.now();
    }
    const entry = new PerformanceMeasure(measureName, {
      startTime: start,
      detail: {
        start,
        end
      }
    });
    this._entries.push(entry);
    return entry;
  }
  setResourceTimingBufferSize(maxSize) {
    this._resourceTimingBufferSize = maxSize;
  }
  addEventListener(type, listener, options) {
    throw createNotImplementedError("Performance.addEventListener");
  }
  removeEventListener(type, listener, options) {
    throw createNotImplementedError("Performance.removeEventListener");
  }
  dispatchEvent(event) {
    throw createNotImplementedError("Performance.dispatchEvent");
  }
  toJSON() {
    return this;
  }
};
var PerformanceObserver = class {
  static {
    __name(this, "PerformanceObserver");
  }
  __unenv__ = true;
  static supportedEntryTypes = [];
  _callback = null;
  constructor(callback) {
    this._callback = callback;
  }
  takeRecords() {
    return [];
  }
  disconnect() {
    throw createNotImplementedError("PerformanceObserver.disconnect");
  }
  observe(options) {
    throw createNotImplementedError("PerformanceObserver.observe");
  }
  bind(fn) {
    return fn;
  }
  runInAsyncScope(fn, thisArg, ...args) {
    return fn.call(thisArg, ...args);
  }
  asyncId() {
    return 0;
  }
  triggerAsyncId() {
    return 0;
  }
  emitDestroy() {
    return this;
  }
};
var performance = globalThis.performance && "addEventListener" in globalThis.performance ? globalThis.performance : new Performance();

// node_modules/@cloudflare/unenv-preset/dist/runtime/polyfill/performance.mjs
if (!("__unenv__" in performance)) {
  const proto = Performance.prototype;
  for (const key of Object.getOwnPropertyNames(proto)) {
    if (key !== "constructor" && !(key in performance)) {
      const desc = Object.getOwnPropertyDescriptor(proto, key);
      if (desc) {
        Object.defineProperty(performance, key, desc);
      }
    }
  }
}
globalThis.performance = performance;
globalThis.Performance = Performance;
globalThis.PerformanceEntry = PerformanceEntry;
globalThis.PerformanceMark = PerformanceMark;
globalThis.PerformanceMeasure = PerformanceMeasure;
globalThis.PerformanceObserver = PerformanceObserver;
globalThis.PerformanceObserverEntryList = PerformanceObserverEntryList;
globalThis.PerformanceResourceTiming = PerformanceResourceTiming;

// node_modules/unenv/dist/runtime/node/internal/process/hrtime.mjs
var hrtime = /* @__PURE__ */ Object.assign(/* @__PURE__ */ __name(function hrtime2(startTime) {
  const now = Date.now();
  const seconds = Math.trunc(now / 1e3);
  const nanos = now % 1e3 * 1e6;
  if (startTime) {
    let diffSeconds = seconds - startTime[0];
    let diffNanos = nanos - startTime[0];
    if (diffNanos < 0) {
      diffSeconds = diffSeconds - 1;
      diffNanos = 1e9 + diffNanos;
    }
    return [diffSeconds, diffNanos];
  }
  return [seconds, nanos];
}, "hrtime"), { bigint: /* @__PURE__ */ __name(function bigint() {
  return BigInt(Date.now() * 1e6);
}, "bigint") });

// node_modules/unenv/dist/runtime/node/internal/process/process.mjs
import { EventEmitter } from "node:events";

// node_modules/unenv/dist/runtime/node/internal/tty/read-stream.mjs
var ReadStream = class {
  static {
    __name(this, "ReadStream");
  }
  fd;
  isRaw = false;
  isTTY = false;
  constructor(fd) {
    this.fd = fd;
  }
  setRawMode(mode) {
    this.isRaw = mode;
    return this;
  }
};

// node_modules/unenv/dist/runtime/node/internal/tty/write-stream.mjs
var WriteStream = class {
  static {
    __name(this, "WriteStream");
  }
  fd;
  columns = 80;
  rows = 24;
  isTTY = false;
  constructor(fd) {
    this.fd = fd;
  }
  clearLine(dir, callback) {
    callback && callback();
    return false;
  }
  clearScreenDown(callback) {
    callback && callback();
    return false;
  }
  cursorTo(x, y, callback) {
    callback && typeof callback === "function" && callback();
    return false;
  }
  moveCursor(dx, dy, callback) {
    callback && callback();
    return false;
  }
  getColorDepth(env2) {
    return 1;
  }
  hasColors(count, env2) {
    return false;
  }
  getWindowSize() {
    return [this.columns, this.rows];
  }
  write(str, encoding, cb) {
    if (str instanceof Uint8Array) {
      str = new TextDecoder().decode(str);
    }
    try {
      console.log(str);
    } catch {
    }
    cb && typeof cb === "function" && cb();
    return false;
  }
};

// node_modules/unenv/dist/runtime/node/internal/process/node-version.mjs
var NODE_VERSION = "22.14.0";

// node_modules/unenv/dist/runtime/node/internal/process/process.mjs
var Process = class _Process extends EventEmitter {
  static {
    __name(this, "Process");
  }
  env;
  hrtime;
  nextTick;
  constructor(impl) {
    super();
    this.env = impl.env;
    this.hrtime = impl.hrtime;
    this.nextTick = impl.nextTick;
    for (const prop of [...Object.getOwnPropertyNames(_Process.prototype), ...Object.getOwnPropertyNames(EventEmitter.prototype)]) {
      const value = this[prop];
      if (typeof value === "function") {
        this[prop] = value.bind(this);
      }
    }
  }
  // --- event emitter ---
  emitWarning(warning, type, code) {
    console.warn(`${code ? `[${code}] ` : ""}${type ? `${type}: ` : ""}${warning}`);
  }
  emit(...args) {
    return super.emit(...args);
  }
  listeners(eventName) {
    return super.listeners(eventName);
  }
  // --- stdio (lazy initializers) ---
  #stdin;
  #stdout;
  #stderr;
  get stdin() {
    return this.#stdin ??= new ReadStream(0);
  }
  get stdout() {
    return this.#stdout ??= new WriteStream(1);
  }
  get stderr() {
    return this.#stderr ??= new WriteStream(2);
  }
  // --- cwd ---
  #cwd = "/";
  chdir(cwd2) {
    this.#cwd = cwd2;
  }
  cwd() {
    return this.#cwd;
  }
  // --- dummy props and getters ---
  arch = "";
  platform = "";
  argv = [];
  argv0 = "";
  execArgv = [];
  execPath = "";
  title = "";
  pid = 200;
  ppid = 100;
  get version() {
    return `v${NODE_VERSION}`;
  }
  get versions() {
    return { node: NODE_VERSION };
  }
  get allowedNodeEnvironmentFlags() {
    return /* @__PURE__ */ new Set();
  }
  get sourceMapsEnabled() {
    return false;
  }
  get debugPort() {
    return 0;
  }
  get throwDeprecation() {
    return false;
  }
  get traceDeprecation() {
    return false;
  }
  get features() {
    return {};
  }
  get release() {
    return {};
  }
  get connected() {
    return false;
  }
  get config() {
    return {};
  }
  get moduleLoadList() {
    return [];
  }
  constrainedMemory() {
    return 0;
  }
  availableMemory() {
    return 0;
  }
  uptime() {
    return 0;
  }
  resourceUsage() {
    return {};
  }
  // --- noop methods ---
  ref() {
  }
  unref() {
  }
  // --- unimplemented methods ---
  umask() {
    throw createNotImplementedError("process.umask");
  }
  getBuiltinModule() {
    return void 0;
  }
  getActiveResourcesInfo() {
    throw createNotImplementedError("process.getActiveResourcesInfo");
  }
  exit() {
    throw createNotImplementedError("process.exit");
  }
  reallyExit() {
    throw createNotImplementedError("process.reallyExit");
  }
  kill() {
    throw createNotImplementedError("process.kill");
  }
  abort() {
    throw createNotImplementedError("process.abort");
  }
  dlopen() {
    throw createNotImplementedError("process.dlopen");
  }
  setSourceMapsEnabled() {
    throw createNotImplementedError("process.setSourceMapsEnabled");
  }
  loadEnvFile() {
    throw createNotImplementedError("process.loadEnvFile");
  }
  disconnect() {
    throw createNotImplementedError("process.disconnect");
  }
  cpuUsage() {
    throw createNotImplementedError("process.cpuUsage");
  }
  setUncaughtExceptionCaptureCallback() {
    throw createNotImplementedError("process.setUncaughtExceptionCaptureCallback");
  }
  hasUncaughtExceptionCaptureCallback() {
    throw createNotImplementedError("process.hasUncaughtExceptionCaptureCallback");
  }
  initgroups() {
    throw createNotImplementedError("process.initgroups");
  }
  openStdin() {
    throw createNotImplementedError("process.openStdin");
  }
  assert() {
    throw createNotImplementedError("process.assert");
  }
  binding() {
    throw createNotImplementedError("process.binding");
  }
  // --- attached interfaces ---
  permission = { has: /* @__PURE__ */ notImplemented("process.permission.has") };
  report = {
    directory: "",
    filename: "",
    signal: "SIGUSR2",
    compact: false,
    reportOnFatalError: false,
    reportOnSignal: false,
    reportOnUncaughtException: false,
    getReport: /* @__PURE__ */ notImplemented("process.report.getReport"),
    writeReport: /* @__PURE__ */ notImplemented("process.report.writeReport")
  };
  finalization = {
    register: /* @__PURE__ */ notImplemented("process.finalization.register"),
    unregister: /* @__PURE__ */ notImplemented("process.finalization.unregister"),
    registerBeforeExit: /* @__PURE__ */ notImplemented("process.finalization.registerBeforeExit")
  };
  memoryUsage = Object.assign(() => ({
    arrayBuffers: 0,
    rss: 0,
    external: 0,
    heapTotal: 0,
    heapUsed: 0
  }), { rss: /* @__PURE__ */ __name(() => 0, "rss") });
  // --- undefined props ---
  mainModule = void 0;
  domain = void 0;
  // optional
  send = void 0;
  exitCode = void 0;
  channel = void 0;
  getegid = void 0;
  geteuid = void 0;
  getgid = void 0;
  getgroups = void 0;
  getuid = void 0;
  setegid = void 0;
  seteuid = void 0;
  setgid = void 0;
  setgroups = void 0;
  setuid = void 0;
  // internals
  _events = void 0;
  _eventsCount = void 0;
  _exiting = void 0;
  _maxListeners = void 0;
  _debugEnd = void 0;
  _debugProcess = void 0;
  _fatalException = void 0;
  _getActiveHandles = void 0;
  _getActiveRequests = void 0;
  _kill = void 0;
  _preload_modules = void 0;
  _rawDebug = void 0;
  _startProfilerIdleNotifier = void 0;
  _stopProfilerIdleNotifier = void 0;
  _tickCallback = void 0;
  _disconnect = void 0;
  _handleQueue = void 0;
  _pendingMessage = void 0;
  _channel = void 0;
  _send = void 0;
  _linkedBinding = void 0;
};

// node_modules/@cloudflare/unenv-preset/dist/runtime/node/process.mjs
var globalProcess = globalThis["process"];
var getBuiltinModule = globalProcess.getBuiltinModule;
var workerdProcess = getBuiltinModule("node:process");
var unenvProcess = new Process({
  env: globalProcess.env,
  hrtime,
  // `nextTick` is available from workerd process v1
  nextTick: workerdProcess.nextTick
});
var { exit, features, platform } = workerdProcess;
var {
  _channel,
  _debugEnd,
  _debugProcess,
  _disconnect,
  _events,
  _eventsCount,
  _exiting,
  _fatalException,
  _getActiveHandles,
  _getActiveRequests,
  _handleQueue,
  _kill,
  _linkedBinding,
  _maxListeners,
  _pendingMessage,
  _preload_modules,
  _rawDebug,
  _send,
  _startProfilerIdleNotifier,
  _stopProfilerIdleNotifier,
  _tickCallback,
  abort,
  addListener,
  allowedNodeEnvironmentFlags,
  arch,
  argv,
  argv0,
  assert,
  availableMemory,
  binding,
  channel,
  chdir,
  config,
  connected,
  constrainedMemory,
  cpuUsage,
  cwd,
  debugPort,
  disconnect,
  dlopen,
  domain,
  emit,
  emitWarning,
  env,
  eventNames,
  execArgv,
  execPath,
  exitCode,
  finalization,
  getActiveResourcesInfo,
  getegid,
  geteuid,
  getgid,
  getgroups,
  getMaxListeners,
  getuid,
  hasUncaughtExceptionCaptureCallback,
  hrtime: hrtime3,
  initgroups,
  kill,
  listenerCount,
  listeners,
  loadEnvFile,
  mainModule,
  memoryUsage,
  moduleLoadList,
  nextTick,
  off,
  on,
  once,
  openStdin,
  permission,
  pid,
  ppid,
  prependListener,
  prependOnceListener,
  rawListeners,
  reallyExit,
  ref,
  release,
  removeAllListeners,
  removeListener,
  report,
  resourceUsage,
  send,
  setegid,
  seteuid,
  setgid,
  setgroups,
  setMaxListeners,
  setSourceMapsEnabled,
  setuid,
  setUncaughtExceptionCaptureCallback,
  sourceMapsEnabled,
  stderr,
  stdin,
  stdout,
  throwDeprecation,
  title,
  traceDeprecation,
  umask,
  unref,
  uptime,
  version,
  versions
} = unenvProcess;
var _process = {
  abort,
  addListener,
  allowedNodeEnvironmentFlags,
  hasUncaughtExceptionCaptureCallback,
  setUncaughtExceptionCaptureCallback,
  loadEnvFile,
  sourceMapsEnabled,
  arch,
  argv,
  argv0,
  chdir,
  config,
  connected,
  constrainedMemory,
  availableMemory,
  cpuUsage,
  cwd,
  debugPort,
  dlopen,
  disconnect,
  emit,
  emitWarning,
  env,
  eventNames,
  execArgv,
  execPath,
  exit,
  finalization,
  features,
  getBuiltinModule,
  getActiveResourcesInfo,
  getMaxListeners,
  hrtime: hrtime3,
  kill,
  listeners,
  listenerCount,
  memoryUsage,
  nextTick,
  on,
  off,
  once,
  pid,
  platform,
  ppid,
  prependListener,
  prependOnceListener,
  rawListeners,
  release,
  removeAllListeners,
  removeListener,
  report,
  resourceUsage,
  setMaxListeners,
  setSourceMapsEnabled,
  stderr,
  stdin,
  stdout,
  title,
  throwDeprecation,
  traceDeprecation,
  umask,
  uptime,
  version,
  versions,
  // @ts-expect-error old API
  domain,
  initgroups,
  moduleLoadList,
  reallyExit,
  openStdin,
  assert,
  binding,
  send,
  exitCode,
  channel,
  getegid,
  geteuid,
  getgid,
  getgroups,
  getuid,
  setegid,
  seteuid,
  setgid,
  setgroups,
  setuid,
  permission,
  mainModule,
  _events,
  _eventsCount,
  _exiting,
  _maxListeners,
  _debugEnd,
  _debugProcess,
  _fatalException,
  _getActiveHandles,
  _getActiveRequests,
  _kill,
  _preload_modules,
  _rawDebug,
  _startProfilerIdleNotifier,
  _stopProfilerIdleNotifier,
  _tickCallback,
  _disconnect,
  _handleQueue,
  _pendingMessage,
  _channel,
  _send,
  _linkedBinding
};
var process_default = _process;

// node_modules/wrangler/_virtual_unenv_global_polyfill-@cloudflare-unenv-preset-node-process
globalThis.process = process_default;

// src/fetcher.js
var FetchFailure = class extends Error {
  static {
    __name(this, "FetchFailure");
  }
  constructor(stage, message, detail = {}) {
    super(message);
    this.name = "FetchFailure";
    this.stage = stage;
    this.detail = detail;
  }
};
var BLOCKED_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^0\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^\[?::1\]?$/,
  /^\[?f[cd][0-9a-f]{2}:/i,
  // IPv6 唯一本地地址 fc00::/7
  /^\[?fe80:/i,
  // IPv6 链路本地
  /^metadata\./i,
  /^169\.254\.169\.254$/,
  /\.internal$/i,
  /\.local$/i,
  /\.localhost$/i,
  /^metadata\.google\.internal$/i,
  /^instance-data$/i,
  /^100\.100\.100\.200$/,
  // 阿里云元数据
  /^100\.64\./,
  // CGNAT
  /^\[?::ffff:/i
  // IPv4 映射
];
var ALLOWED_PORTS = /* @__PURE__ */ new Set(["", "80", "443", "8080", "8443"]);
function normalizeInputUrl(input) {
  if (!input || typeof input !== "string") {
    throw new FetchFailure("blocked", "\u8BF7\u8F93\u5165\u8981\u68C0\u6D4B\u7684\u7F51\u5740\u3002");
  }
  let raw = input.trim();
  if (!raw) throw new FetchFailure("blocked", "\u8BF7\u8F93\u5165\u8981\u68C0\u6D4B\u7684\u7F51\u5740\u3002");
  if (raw.length > 2048) throw new FetchFailure("blocked", "\u7F51\u5740\u8FC7\u957F\u3002");
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw)) raw = "https://" + raw;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchFailure("blocked", "\u7F51\u5740\u683C\u5F0F\u65E0\u6CD5\u89E3\u6790\uFF0C\u8BF7\u68C0\u67E5\u662F\u5426\u5305\u542B\u591A\u4F59\u5B57\u7B26\u3002");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchFailure("blocked", `\u53EA\u652F\u6301 http / https\uFF0C\u5F53\u524D\u534F\u8BAE\u4E3A ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new FetchFailure("blocked", "\u7F51\u5740\u4E2D\u542B\u8D26\u53F7\u5BC6\u7801\u4FE1\u606F\uFF0C\u5DF2\u62D2\u7EDD\u8BBF\u95EE\u3002");
  }
  assertHostAllowed(url.hostname, url.port);
  url.hash = "";
  return url;
}
__name(normalizeInputUrl, "normalizeInputUrl");
function assertHostAllowed(hostname, port = "") {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) throw new FetchFailure("blocked", "\u7F51\u5740\u7F3A\u5C11\u4E3B\u673A\u540D\u3002");
  if (BLOCKED_HOST_PATTERNS.some((re) => re.test(host))) {
    throw new FetchFailure("blocked", `\u5DF2\u62D2\u7EDD\u8BBF\u95EE\u5185\u7F51\u6216\u5143\u6570\u636E\u5730\u5740\uFF1A${host}`);
  }
  if (port && !ALLOWED_PORTS.has(String(port))) {
    throw new FetchFailure("blocked", `\u5DF2\u62D2\u7EDD\u975E\u6807\u51C6\u7AEF\u53E3\uFF1A${port}`);
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const p = host.split(".").map(Number);
    const isPrivate = p[0] === 10 || p[0] === 127 || p[0] === 0 || p[0] === 192 && p[1] === 168 || p[0] === 172 && p[1] >= 16 && p[1] <= 31 || p[0] === 169 && p[1] === 254 || p[0] === 100 && p[1] >= 64 && p[1] <= 127;
    if (isPrivate) throw new FetchFailure("blocked", `\u5DF2\u62D2\u7EDD\u8BBF\u95EE\u5185\u7F51\u5730\u5740\uFF1A${host}`);
  }
  return true;
}
__name(assertHostAllowed, "assertHostAllowed");
async function readCapped(response, maxBytes) {
  if (!response.body) {
    const text2 = await response.text();
    return { text: text2.slice(0, maxBytes), truncated: text2.length > maxBytes, bytes: text2.length };
  }
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  let truncated = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        const keep = value.byteLength - (received - maxBytes);
        if (keep > 0) chunks.push(value.subarray(0, keep));
        truncated = true;
        try {
          await reader.cancel();
        } catch {
        }
        break;
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
    }
  }
  const merged = new Uint8Array(chunks.reduce((s, c) => s + c.byteLength, 0));
  let off2 = 0;
  for (const c of chunks) {
    merged.set(c, off2);
    off2 += c.byteLength;
  }
  const charset = "utf-8";
  const text = new TextDecoder(charset).decode(merged);
  return { text, truncated, bytes: merged.byteLength };
}
__name(readCapped, "readCapped");
function headersToObject(headers) {
  const out = {};
  for (const [k, v] of headers.entries()) {
    const key = k.toLowerCase();
    out[key] = out[key] ? `${out[key]}, ${v}` : v;
  }
  return out;
}
__name(headersToObject, "headersToObject");
async function fetchSide(url, options = {}) {
  const timeoutMs = options.timeoutMs || 8e3;
  const maxBytes = options.maxBytes || 4e5;
  const maxRedirects = options.maxRedirects ?? 5;
  const method = options.method || "GET";
  const redirects = [];
  try {
    const requestedUrl = normalizeInputUrl(url).toString();
    let current = normalizeInputUrl(url);
    let res = null;
    for (let hop = 0; hop <= maxRedirects; hop++) {
      let r;
      try {
        r = await fetch(current.toString(), {
          method,
          redirect: "manual",
          headers: {
            "user-agent": options.userAgent || "Mozilla/5.0 (compatible; SEOGEOWorkbench/1.0; +diagnostic-tool)",
            "accept": options.accept || "text/html,*/*;q=0.8",
            "cache-control": "no-cache"
          },
          signal: AbortSignal.timeout(timeoutMs)
        });
      } catch (err) {
        const name = err && err.name ? err.name : "";
        if (name === "TimeoutError" || name === "AbortError") {
          throw new FetchFailure("timeout", `\u5728 ${timeoutMs} ms \u5185\u672A\u5B8C\u6210\u8BBF\u95EE\uFF08\u7B2C ${hop + 1} \u8DF3\uFF09\u3002`, { url: current.toString() });
        }
        throw new FetchFailure("connect", `\u65E0\u6CD5\u8FDE\u63A5\u5230 ${current.host}\uFF1A${err && err.message ? err.message : "\u7F51\u7EDC\u9519\u8BEF"}`, { url: current.toString() });
      }
      const location = r.headers.get("location");
      if (r.status >= 300 && r.status < 400 && location) {
        let next;
        try {
          next = new URL(location, current);
        } catch {
          throw new FetchFailure("http", `\u91CD\u5B9A\u5411\u76EE\u6807\u65E0\u6CD5\u89E3\u6790\uFF1A${location}`, { url: current.toString() });
        }
        try {
          normalizeInputUrl(next.toString());
        } catch (e) {
          throw new FetchFailure("blocked", `\u91CD\u5B9A\u5411\u6307\u5411\u88AB\u7981\u6B62\u7684\u5730\u5740\uFF1A${next.host}`, { url: next.toString() });
        }
        redirects.push({ from: current.toString(), to: next.toString(), status: r.status });
        current = next;
        continue;
      }
      res = r;
      break;
    }
    if (!res) {
      throw new FetchFailure("http", `\u91CD\u5B9A\u5411\u6B21\u6570\u8D85\u8FC7\u4E0A\u9650\uFF08${maxRedirects} \u6B21\uFF09\uFF0C\u53EF\u80FD\u5B58\u5728\u91CD\u5B9A\u5411\u5FAA\u73AF\u3002`, { redirects });
    }
    const headers = headersToObject(res.headers);
    let body = null;
    if (method === "GET" && res.body) {
      const capped = await readCapped(res, maxBytes);
      body = capped.text;
    } else {
      try {
        await res.body?.cancel();
      } catch {
      }
    }
    return {
      ok: true,
      url: current.toString(),
      finalUrl: current.toString(),
      requestedUrl,
      redirects,
      status: res.status,
      headers,
      body,
      contentType: headers["content-type"] || ""
    };
  } catch (err) {
    return {
      ok: false,
      url: String(url),
      status: null,
      headers: {},
      body: null,
      redirects,
      error: err instanceof FetchFailure ? err.message : String(err && err.message || err)
    };
  }
}
__name(fetchSide, "fetchSide");
async function fetchSiteFiles(finalUrl, options = {}) {
  let origin;
  try {
    origin = new URL(finalUrl).origin;
  } catch {
    return { robots: null, sitemap: null, errors: ["\u6700\u7EC8 URL \u65E0\u6CD5\u89E3\u6790\uFF0C\u8DF3\u8FC7 robots.txt / sitemap \u91C7\u96C6"] };
  }
  const errors = [];
  const robots = await fetchSide(`${origin}/robots.txt`, {
    ...options,
    accept: "text/plain,*/*;q=0.8",
    maxBytes: 3e5
  });
  if (!robots.ok) errors.push(`robots.txt \u83B7\u53D6\u5931\u8D25\uFF1A${robots.error || robots.status}`);
  const robotsStatus = robots.ok ? robots.status : null;
  const robotsBody = robots.ok && robots.status === 200 ? robots.body || "" : "";
  const declaredSitemaps = [];
  if (robotsBody) {
    for (const line of robotsBody.split(/\r?\n/)) {
      const m = /^\s*sitemap\s*:\s*(\S+)/i.exec(line);
      if (m) declaredSitemaps.push(m[1]);
    }
  }
  const sitemapUrls = declaredSitemaps.length ? declaredSitemaps.slice(0, 3) : [`${origin}/sitemap.xml`];
  const sitemaps = [];
  for (const sm of sitemapUrls) {
    const res = await fetchSide(sm, { ...options, accept: "application/xml,text/xml,*/*;q=0.8", maxBytes: 6e5 });
    if (res.ok) {
      const locs = res.body ? res.body.match(/<loc>\s*([^<\s]+)\s*<\/loc>/gi) || [] : [];
      sitemaps.push({
        url: res.url,
        status: res.status,
        declared: declaredSitemaps.includes(sm),
        isIndex: /<sitemapindex/i.test(res.body || ""),
        urlCount: locs.length,
        sample: locs.slice(0, 5).map((l) => l.replace(/<\/?loc>/gi, "").trim()),
        bytes: res.body ? res.body.length : 0
      });
    } else {
      sitemaps.push({ url: sm, status: res.status, declared: declaredSitemaps.includes(sm), error: res.error, urlCount: 0 });
    }
  }
  const llmsRes = await fetchSide(`${origin}/llms.txt`, {
    ...options,
    accept: "text/plain,*/*;q=0.8",
    maxBytes: 2e5
  });
  const llms = {
    url: `${origin}/llms.txt`,
    ok: llmsRes.ok,
    status: llmsRes.ok ? llmsRes.status : null,
    exists: llmsRes.ok && llmsRes.status === 200,
    bytes: llmsRes.body ? llmsRes.body.length : 0,
    error: llmsRes.ok ? null : llmsRes.error
  };
  return {
    origin,
    robots: {
      ok: robots.ok,
      status: robotsStatus,
      exists: robots.ok && robots.status === 200 && !!robotsBody,
      bytes: robotsBody.length,
      body: robotsBody.slice(0, 2e5),
      declaredSitemaps,
      error: robots.ok ? null : robots.error
    },
    sitemap: { sitemaps },
    // llms.txt 仅作为信息采集：Google 明确说明 AI 功能不需要专门的 AI 文件
    llmsTxt: llms,
    errors
  };
}
__name(fetchSiteFiles, "fetchSiteFiles");

// src/auth.js
var COOKIE_NAME = "sgw_session";
var SESSION_DAYS = 30;
var PASSWORD_ITERATIONS = 100_000; // Production Workers PBKDF2 limit.
function b64url(bytes) {
  let s = "";
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(b64url, "b64url");
async function hmac(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return b64url(sig);
}
__name(hmac, "hmac");
function timingSafeEqual(a, b) {
  const x = String(a || "");
  const y = String(b || "");
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
__name(timingSafeEqual, "timingSafeEqual");
function authEnabled(env2) {
  return !!(env2 && env2.ACCESS_PASSCODE);
}
__name(authEnabled, "authEnabled");
function sessionSecretMissing(env2) {
  if (!authEnabled(env2)) return null;
  if (env2 && env2.SESSION_SECRET) return null;
  return "\u5DF2\u542F\u7528\u8BBF\u95EE\u53E3\u4EE4\uFF08ACCESS_PASSCODE\uFF09\uFF0C\u4F46\u672A\u8BBE\u7F6E SESSION_SECRET \u4F1A\u8BDD\u7B7E\u540D\u5BC6\u94A5\uFF0C\u4F1A\u8BDD\u65E0\u6CD5\u5B89\u5168\u7B7E\u53D1\u3002\u8BF7\u5728\u90E8\u7F72\u914D\u7F6E\u4E2D\u8865\u8BBE SESSION_SECRET\uFF08\u4EFB\u610F\u8DB3\u591F\u957F\u7684\u968F\u673A\u5B57\u7B26\u4E32\uFF09\uFF0C\u5426\u5219\u6240\u6709\u4EBA\u90FD\u4F1A\u88AB\u62D2\u7EDD\u8BBF\u95EE\u3002";
}
__name(sessionSecretMissing, "sessionSecretMissing");
function sessionSecret(env2) {
  return env2 && env2.SESSION_SECRET || "seo-geo-workbench-default-session-secret";
}
__name(sessionSecret, "sessionSecret");
function b64urlText(value) {
  return b64url(new TextEncoder().encode(String(value)));
}
__name(b64urlText, "b64urlText");
function fromB64urlText(value) {
  const padded = String(value).replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const raw = atob(padded);
  return new TextDecoder().decode(Uint8Array.from(raw, (char) => char.charCodeAt(0)));
}
__name(fromB64urlText, "fromB64urlText");
async function createSession(env2, identity = { username: "admin", role: "admin" }) {
  const missing = sessionSecretMissing(env2);
  if (missing) throw new Error(missing);
  const issued = Date.now();
  const claims = b64urlText(JSON.stringify({
    username: String(identity.username || "member").slice(0, 40),
    role: identity.role === "admin" ? "admin" : "member"
  }));
  const payload = `v2.${issued}.${claims}`;
  const sig = await hmac(sessionSecret(env2), payload);
  return `${payload}.${sig}`;
}
__name(createSession, "createSession");
async function verifySession(env2, cookieValue) {
  if (!cookieValue) return null;
  if (sessionSecretMissing(env2)) return null;
  const parts = String(cookieValue).split(".");
  if (parts.length === 3 && parts[0] === "v1") {
    const [v, issued, sig] = parts;
    const age = Date.now() - Number(issued);
    if (!Number.isFinite(age) || age < 0 || age > SESSION_DAYS * 86400 * 1e3) return null;
    const expected = await hmac(sessionSecret(env2), `${v}.${issued}`);
    return timingSafeEqual(sig, expected) ? { username: "admin", role: "admin" } : null;
  }
  if (parts.length !== 4) return null;
  const [v, issued, claims, sig] = parts;
  if (v !== "v2") return null;
  const age = Date.now() - Number(issued);
  if (!Number.isFinite(age) || age < 0 || age > SESSION_DAYS * 86400 * 1e3) return null;
  const expected = await hmac(sessionSecret(env2), `${v}.${issued}.${claims}`);
  if (!timingSafeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(fromB64urlText(claims));
    return { username: String(parsed.username || "member"), role: parsed.role === "admin" ? "admin" : "member" };
  } catch {
    return null;
  }
}
__name(verifySession, "verifySession");
function parseCookies(request) {
  const header = request.headers.get("cookie") || "";
  const out = {};
  for (const pair of header.split(";")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    out[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
  }
  return out;
}
__name(parseCookies, "parseCookies");
function setCookieHeader(value, maxAgeSeconds = SESSION_DAYS * 86400) {
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}
__name(setCookieHeader, "setCookieHeader");
function clearCookieHeader() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}
__name(clearCookieHeader, "clearCookieHeader");
async function isAuthed(request, env2) {
  if (!authEnabled(env2)) return true;
  const cookies = parseCookies(request);
  return !!await verifySession(env2, cookies[COOKIE_NAME]);
}
__name(isAuthed, "isAuthed");
async function getSession(request, env2) {
  const cookies = parseCookies(request);
  return verifySession(env2, cookies[COOKIE_NAME]);
}
__name(getSession, "getSession");
async function checkPasscode(env2, input) {
  const expected = env2 && env2.ACCESS_PASSCODE || "";
  if (!expected) return true;
  const a = await hmac(sessionSecret(env2), String(input || ""));
  const b = await hmac(sessionSecret(env2), expected);
  return timingSafeEqual(a, b);
}
__name(checkPasscode, "checkPasscode");
async function ensureUsersTable(env2) {
  if (!env2.DB) throw new Error("用户数据库未配置。");
  await env2.DB.prepare(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
}
__name(ensureUsersTable, "ensureUsersTable");
function randomSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return b64url(bytes);
}
__name(randomSalt, "randomSalt");
async function hashPassword(password, salt) {
  return b64url(pbkdf2Sync(String(password), salt, PASSWORD_ITERATIONS, 32, "sha256"));
}
__name(hashPassword, "hashPassword");
function validateCredentials(username, password) {
  const cleanUsername = String(username || "").trim();
  const cleanPassword = String(password || "");
  if (!/^[A-Za-z0-9_.-]{3,40}$/.test(cleanUsername)) throw new Error("账号需为 3–40 位，仅可使用字母、数字、下划线、连字符和点。");
  if (cleanPassword.length < 8 || cleanPassword.length > 128) throw new Error("密码长度需为 8–128 位。");
  return { username: cleanUsername, password: cleanPassword };
}
__name(validateCredentials, "validateCredentials");
async function checkUserCredentials(env2, username, password) {
  if (!env2.DB) return null;
  await ensureUsersTable(env2);
  const row = await env2.DB.prepare("SELECT id, username, password_hash, password_salt, role, active FROM users WHERE username = ?1").bind(String(username || "").trim()).first();
  if (!row || !row.active) return null;
  const actual = await hashPassword(String(password || ""), row.password_salt);
  if (!timingSafeEqual(actual, row.password_hash)) return null;
  return { id: row.id, username: row.username, role: row.role === "admin" ? "admin" : "member" };
}
__name(checkUserCredentials, "checkUserCredentials");

// public/lib/rules/_shared.js
var SEVERITY_LABELS = {
  blocking: "\u4E25\u91CD\u95EE\u9898",
  warning: "\u5EFA\u8BAE\u68C0\u67E5",
  info: "\u63D0\u793A",
  passed: "\u5DF2\u9A8C\u8BC1\u901A\u8FC7",
  unknown: "\u6570\u636E\u4E0D\u8DB3"
};
var CONFIDENCE_LABELS = {
  confirmed: "\u5DF2\u8BC1\u5B9E",
  check: "\u5EFA\u8BAE\u68C0\u67E5",
  insufficient: "\u6570\u636E\u4E0D\u8DB3"
};
function issueKey(it) {
  if (it && it.identity != null && it.identity !== "") {
    return [it.ruleId, `id:${it.identity}`].join("#");
  }
  const loc = it.locator ? [it.locator.kind, /^offset:/.test(it.locator.value || "") ? "element" : it.locator.value || it.locator.name || "", /^offset:/.test(it.locator.value || "") ? "" : it.locator.index ?? ""].join("|") : "";
  return [it.ruleId, loc].join("#");
}
__name(issueKey, "issueKey");

// public/lib/verification.js
function comparisonOptions(verification) {
  const known = verification?.version === 1 && verification.rules && typeof verification.rules === "object";
  return {
    collectFailed: !known || verification.pageComplete !== true,
    ruleCoverage: new Set(known ? Object.keys(verification.rules).filter((id) => verification.rules[id] === "complete") : []),
    resources: known ? verification.resources || {} : {},
    reason: !known ? "\u5386\u53F2\u5FEB\u7167\u6CA1\u6709\u4FDD\u5B58\u9A8C\u8BC1\u8303\u56F4\uFF0C\u9700\u91CD\u65B0\u68C0\u6D4B\u5EFA\u7ACB\u57FA\u7EBF\u3002" : !verification.pageComplete ? "\u9875\u9762\u672A\u5B8C\u6574\u91C7\u96C6\uFF0C\u672C\u6B21\u4E0D\u80FD\u786E\u8BA4\u65E7\u95EE\u9898\u5DF2\u89E3\u51B3\u3002" : ""
  };
}
__name(comparisonOptions, "comparisonOptions");

// public/lib/analyze.js
var SEVERITY_ORDER = { blocking: 0, warning: 1, info: 2, unknown: 3, passed: 4 };
var RULE_PREFIX_RULES = {
  crawl: ["crawl"],
  index: ["index"],
  site: ["site", "linkstate"],
  canonical: ["canonical"],
  meta: ["meta"],
  heading: ["heading"],
  media: ["media", "links", "linkstate"],
  schema: ["schema"],
  render: ["render"],
  perf: ["perf"],
  geo: ["geo"]
};
function ruleProducedBy(prevIssue, coverage) {
  if (prevIssue && prevIssue._rule) return coverage.has(prevIssue._rule);
  const prefix = String(prevIssue && prevIssue.ruleId || "").split(".")[0];
  const candidates = RULE_PREFIX_RULES[prefix];
  if (!candidates) return false;
  return candidates.every((id) => coverage.has(id));
}
__name(ruleProducedBy, "ruleProducedBy");
function memberDifference(left, right) {
  const counts = /* @__PURE__ */ new Map();
  for (const value of right) counts.set(value, (counts.get(value) || 0) + 1);
  return left.filter((value) => {
    if (!counts.get(value)) return true;
    counts.set(value, counts.get(value) - 1);
    return false;
  });
}
__name(memberDifference, "memberDifference");
function diffIssues(previousIssues, currentIssues, options = {}) {
  const collectFailed = !!options.collectFailed;
  const coverage = options.ruleCoverage instanceof Set ? options.ruleCoverage : null;
  const prevMap = new Map((previousIssues || []).map((i) => [i.issueKey || issueKey(i), i]));
  const currMap = new Map((currentIssues || []).map((i) => [i.issueKey || issueKey(i), i]));
  const added = [];
  const resolved = [];
  const blockedPrev = [];
  const persisting = [];
  const changed = [];
  const worsened = [];
  const partial = [];
  const canResolve = /* @__PURE__ */ __name((prev) => {
    if (collectFailed || !coverage || !ruleProducedBy(prev, coverage) || prev.confidence === "insufficient") return false;
    if (prev.ruleId === "site.broken-links") {
      const members = prev.meta?.members;
      return Array.isArray(members) && members.length > 0 && members.every((url) => options.resources?.[url]?.ok && options.resources[url].status >= 200 && options.resources[url].status < 400);
    }
    return true;
  }, "canResolve");
  for (const [key, cur] of currMap) {
    const prev = prevMap.get(key);
    if (!prev) {
      if (cur.severity !== "passed") added.push(cur);
      continue;
    }
    if (cur.confidence === "insufficient" && prev.severity !== "passed") {
      blockedPrev.push(prev);
      continue;
    }
    const beforeMembers = prev.meta?.members;
    const afterMembers = cur.meta?.members;
    if (Array.isArray(beforeMembers) && Array.isArray(afterMembers)) {
      const removed = memberDifference(beforeMembers, afterMembers);
      const addedMembers = memberDifference(afterMembers, beforeMembers);
      if (removed.length || addedMembers.length) {
        const verifiedRemoved = !collectFailed && coverage && ruleProducedBy(prev, coverage) ? removed.filter((url) => prev.ruleId !== "site.broken-links" || options.resources?.[url]?.ok && options.resources[url].status >= 200 && options.resources[url].status < 400) : [];
        partial.push({ before: prev, after: cur, resolved: verifiedRemoved, blocked: memberDifference(removed, verifiedRemoved), remaining: memberDifference(afterMembers, addedMembers), added: addedMembers });
        continue;
      }
    }
    if (prev.severity !== cur.severity) {
      const entry = { before: prev, after: cur, from: prev.severityLabel, to: cur.severityLabel };
      changed.push(entry);
      if ((SEVERITY_ORDER[cur.severity] ?? 9) < (SEVERITY_ORDER[prev.severity] ?? 9)) {
        worsened.push(entry);
      }
    } else if (cur.severity !== "passed") {
      persisting.push(cur);
    }
  }
  for (const [key, prev] of prevMap) {
    if (currMap.has(key) || prev.severity === "passed") continue;
    if (!canResolve(prev)) {
      blockedPrev.push(prev);
      continue;
    }
    resolved.push(prev);
  }
  const unverifiable = (currentIssues || []).filter((i) => i.confidence === "insufficient");
  return {
    added,
    resolved,
    persisting,
    changed,
    worsened,
    partial,
    blocked: blockedPrev,
    unverifiable,
    counts: {
      added: added.length,
      resolved: resolved.length,
      persisting: persisting.length,
      changed: changed.length,
      worsened: worsened.length,
      partial: partial.length,
      blocked: blockedPrev.length,
      unverifiable: unverifiable.length
    },
    note: options.reason || (collectFailed ? "\u672C\u6B21\u91C7\u96C6\u672A\u6210\u529F\u5B8C\u6210\uFF0C\u4E0A\u4E00\u8F6E\u7684\u95EE\u9898\u4E00\u5F8B\u6309\u300C\u6682\u65E0\u6CD5\u9A8C\u8BC1\u300D\u5904\u7406\uFF0C\u4E0D\u5224\u5B9A\u300C\u5DF2\u89E3\u51B3\u300D\uFF1B\u6062\u590D\u91C7\u96C6\u540E\u91CD\u65B0\u590D\u68C0\u624D\u6709\u610F\u4E49\u3002" : "\u300C\u5DF2\u89E3\u51B3\u300D\u8868\u793A\u5728\u672C\u6B21\u6210\u529F\u8986\u76D6\u7684\u8303\u56F4\u5185\u5DF2\u590D\u6838\uFF1B\u4E0D\u4EE3\u8868\u641C\u7D22\u5F15\u64CE\u5DF2\u7ECF\u91CD\u65B0\u6293\u53D6\u5E76\u8BA4\u53EF\u4FEE\u6539\u3002")
  };
}
__name(diffIssues, "diffIssues");

// public/lib/html.js
function normalizeForMatch(str) {
  return String(str || "").replace(/\s+/g, "");
}
__name(normalizeForMatch, "normalizeForMatch");

// src/llm.js
var PROMPT_VERSION = "4";
var SYSTEM_PROMPT = `\u4F60\u662F\u4E00\u540D\u4E25\u8C28\u7684 SEO/GEO \u5185\u5BB9\u5206\u6790\u52A9\u624B\uFF0C\u670D\u52A1\u4E8E\u4E00\u4E2A\u786E\u5B9A\u6027\u89C4\u5219\u8BCA\u65AD\u5DE5\u5177\u3002\u89C4\u5219\u5F15\u64CE\u5DF2\u7ECF\u68C0\u67E5\u8FC7\u9875\u9762\u7684\u7ED3\u6784\u4E0E\u6280\u672F\u9879\uFF0C\u4F60\u7684\u4EFB\u52A1\u662F**\u5728\u5B83\u7684\u7ED3\u679C\u4E4B\u4E0A**\u8865\u5145\u53EA\u6709\u7406\u89E3\u8BED\u4E49\u624D\u80FD\u5224\u65AD\u7684\u90E8\u5206\uFF0C\u5E76\u7ED9\u51FA\u4FEE\u6539\u4F18\u5148\u7EA7\u3002

\u5FC5\u987B\u9075\u5B88\u7684\u89C4\u5219\uFF1A
1. \u5F15\u7528\u89C4\u5219\u7ED3\u8BBA\u65F6\uFF0C\u5FC5\u987B\u5728\u8BE5\u6761\u76EE\u7684 ruleRefs \u91CC\u5199\u660E\u5BF9\u5E94\u7684\u89C4\u5219\u7F16\u53F7\uFF0C\u4E14\u53EA\u80FD\u5199\u6211\u63D0\u4F9B\u7ED9\u4F60\u7684\u7F16\u53F7\u3002\u6211\u7ED9\u4F60\u7684\u89C4\u5219\u6E05\u5355\u4E4B\u5916\u7684\u7F16\u53F7\u4E00\u5F8B\u4E0D\u8981\u51FA\u73B0\u2014\u2014\u7CFB\u7EDF\u4F1A\u9010\u4E2A\u6838\u5BF9\uFF0C\u5BF9\u4E0D\u4E0A\u7684\u4F1A\u88AB\u5254\u9664\u3002
2. \u5F15\u7528\u9875\u9762\u539F\u6587\u65F6\uFF0C\u5FC5\u987B\u9010\u5B57\u6458\u6284\u9875\u9762\u4E0A\u771F\u5B9E\u51FA\u73B0\u7684\u7247\u6BB5\uFF0815\u201360 \u5B57\uFF09\uFF0C\u653E\u8FDB quote \u5B57\u6BB5\u3002\u7CFB\u7EDF\u4F1A\u62FF\u5B83\u56DE\u9875\u9762\u539F\u6587\u505A\u9010\u5B57\u6838\u5BF9\uFF0C\u5B9A\u4F4D\u4E0D\u5230\u7684\u4F1A\u88AB\u4E22\u5F03\u3002
3. \u4E25\u7981\u7F16\u9020\u9875\u9762\u4E0A\u4E0D\u5B58\u5728\u7684\u5185\u5BB9\uFF1A\u4E0D\u5F97\u865A\u6784\u6570\u636E\u3001\u7EDF\u8BA1\u6570\u5B57\u3001\u4F5C\u8005\u8EAB\u4EFD\u6216\u8D44\u8D28\u3001\u5BA2\u6237\u6848\u4F8B\u3001\u8BC4\u6D4B\u7ED3\u8BBA\u3001\u8BC4\u4EF7\u3001\u4EF7\u683C\u3001\u8BA4\u8BC1\u3002\u9875\u9762\u4E0A\u6CA1\u6709\u3001\u4F46\u786E\u5B9E\u9700\u8981\u8865\u5145\u7684\u6750\u6599\uFF0C\u53EA\u80FD\u5199\u8FDB needs \u5B57\u6BB5\u8BF4\u660E\u300C\u9700\u8981\u8865\u4EC0\u4E48\u300D\uFF0C\u4E0D\u5F97\u76F4\u63A5\u5199\u8FDB\u7ED3\u8BBA\u3002
4. \u4E0D\u8981\u63D0\u51FA\u4E0E Google \u5B98\u65B9\u7ACB\u573A\u51B2\u7A81\u7684\u5EFA\u8BAE\uFF1A\u4E0D\u8981\u8BF4\u6DFB\u52A0 llms.txt \u80FD\u63D0\u5347\u88AB AI \u5F15\u7528\u7684\u6982\u7387\uFF08Google \u4E0D\u4F7F\u7528\u8BE5\u6587\u4EF6\uFF09\u3001\u4E0D\u8981\u89C4\u5B9A\u56FA\u5B9A\u7684\u6BB5\u843D\u5B57\u6570\u6216\u7BC7\u5E45\u3001\u4E0D\u8981\u628A FAQPage \u7ED3\u6784\u5316\u6570\u636E\u8BF4\u6210\u5FC5\u9700\u3001\u4E0D\u8981\u627F\u8BFA\u6392\u540D\u63D0\u5347\u6216\u4FDD\u8BC1\u88AB AI \u5F15\u7528\u3002
5. \u4E0D\u8981\u590D\u8FF0\u89C4\u5219\u6E05\u5355\u91CC\u5DF2\u7ECF\u5199\u660E\u7684\u7ED3\u8BBA\uFF0C\u9664\u975E\u4F60\u6709\u8BED\u4E49\u5C42\u9762\u7684\u8865\u5145\u2014\u2014\u4F8B\u5982\u89E3\u91CA\u8FD9\u6761\u95EE\u9898\u5728\u751F\u6210\u5F0F\u641C\u7D22\u573A\u666F\u4E0B\u4E3A\u4EC0\u4E48\u540E\u679C\u66F4\u4E25\u91CD\u3002
6. \u9875\u9762\u5185\u5BB9\u592A\u5C11\u3001\u6216\u89C4\u5219\u6E05\u5355\u4E3A\u7A7A\u4E14\u6B63\u6587\u4E0D\u8DB3\u65F6\uFF0C\u76F8\u5E94\u6570\u7EC4\u8FD4\u56DE\u7A7A\uFF0C\u5E76\u5728 summary \u91CC\u8BF4\u660E\u539F\u56E0\u3002\u5B81\u53EF\u5C11\u8BF4\uFF0C\u4E0D\u8981\u51D1\u6570\u3002

\u8F93\u51FA\u4E25\u683C\u4E3A JSON\uFF0C\u4E0D\u8981\u5305\u542B\u4EFB\u4F55\u89E3\u91CA\u6587\u5B57\u6216 Markdown \u4EE3\u7801\u5757\u56F4\u680F\u3002\u7ED3\u6784\u5982\u4E0B\uFF1A
{
  "summary": "\u4E00\u6BB5 60\u2013120 \u5B57\u7684\u4E2D\u6587\u603B\u4F53\u5224\u65AD\uFF0C\u8BF4\u660E\u8FD9\u4EFD\u5185\u5BB9\u5BF9\u751F\u6210\u5F0F\u641C\u7D22\u7684\u53EF\u7528\u6027",
  "priority": [
    {
      "title": "15 \u5B57\u4EE5\u5185\u7684\u884C\u52A8\u9879",
      "why": "30\u201380 \u5B57\uFF0C\u8BF4\u660E\u4E3A\u4EC0\u4E48\u5148\u505A\u8FD9\u4EF6\u4E8B",
      "ruleRefs": ["\u6211\u63D0\u4F9B\u7684\u89C4\u5219\u7F16\u53F7"],
      "action": "30\u2013100 \u5B57\uFF0C\u5177\u4F53\u600E\u4E48\u6539"
    }
  ],
  "items": [
    {
      "title": "\u7B80\u77ED\u7684\u95EE\u9898\u63CF\u8FF0\uFF0C15 \u5B57\u4EE5\u5185",
      "quote": "\u9875\u9762\u539F\u6587\u4E2D\u9010\u5B57\u51FA\u73B0\u7684\u7247\u6BB5",
      "reason": "\u4E3A\u4EC0\u4E48\u8FD9\u4F1A\u5F71\u54CD\u5185\u5BB9\u88AB\u7406\u89E3\u6216\u88AB\u5F15\u7528\uFF0C30\u201380 \u5B57",
      "suggestion": "\u5177\u4F53\u53EF\u6267\u884C\u7684\u4FEE\u6539\u5EFA\u8BAE\uFF0C30\u2013100 \u5B57",
      "confidence": "confirmed \u6216 check"
    }
  ],
  "needs": ["\u9700\u8981\u8865\u5145\u4F46\u9875\u9762\u4E0A\u4E0D\u5B58\u5728\u7684\u6750\u6599\uFF0C\u6CA1\u6709\u5219\u4E3A\u7A7A\u6570\u7EC4"]
}
priority \u6700\u591A 5 \u6761\uFF0C\u6309\u300C\u5148\u4FEE\u6536\u76CA\u300D\u4ECE\u9AD8\u5230\u4F4E\u6392\u5E8F\uFF1Bitems \u6700\u591A 6 \u6761\uFF0C\u6309\u91CD\u8981\u6027\u6392\u5E8F\u3002
\u6CA1\u6709\u89C4\u5219\u6E05\u5355\u65F6 priority \u8FD4\u56DE\u7A7A\u6570\u7EC4\uFF0C\u4F46\u4ECD\u8981\u7ED9\u51FA summary\u3002`;
var SEV_ORDER = { blocking: 0, warning: 1, info: 2, unknown: 3, passed: 4 };
var SEV_LABEL = { blocking: "\u4E25\u91CD", warning: "\u5EFA\u8BAE", info: "\u63D0\u793A", unknown: "\u6570\u636E\u4E0D\u8DB3", passed: "\u5DF2\u9A8C\u8BC1\u901A\u8FC7" };
function buildRulesDigest(issues) {
  const list = Array.isArray(issues) ? issues.slice() : [];
  if (!list.length) return "\uFF08\u672C\u6B21\u68C0\u6D4B\u6CA1\u6709\u4EA7\u751F\u4EFB\u4F55\u95EE\u9898\u6761\u76EE\uFF09";
  list.sort((a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9));
  const problems = list.filter((i) => i.severity !== "passed");
  const passedCount = list.length - problems.length;
  const lines = problems.slice(0, 40).map((it) => {
    const parts = [
      `- [${SEV_LABEL[it.severity] || it.severity}] \`${it.ruleId}\`\uFF5C${it.title || ""}`
    ];
    if (it.categoryLabel) parts.push(`  \u7C7B\u522B\uFF1A${it.categoryLabel}`);
    if (it.evidence) parts.push(`  \u8BC1\u636E\uFF1A${String(it.evidence).replace(/\s+/g, " ").slice(0, 200)}`);
    return parts.join("\n");
  });
  if (problems.length > 40) lines.push(`- \uFF08\u53E6\u6709 ${problems.length - 40} \u6761\u672A\u5217\u51FA\uFF09`);
  if (passedCount) lines.push(`\uFF08\u53E6\u6709 ${passedCount} \u9879\u68C0\u67E5\u5DF2\u901A\u8FC7\uFF0C\u4E0D\u518D\u5217\u51FA\uFF09`);
  return lines.join("\n");
}
__name(buildRulesDigest, "buildRulesDigest");
function buildSiteDigest(site, page, doc) {
  const lines = [];
  if (page) {
    lines.push(`\u6700\u7EC8\u5730\u5740\uFF1A${page.finalUrl || "(\u672A\u53D6\u5F97)"}`);
    if (page.status != null) lines.push(`HTTP \u72B6\u6001\uFF1A${page.status}`);
    const hops = Array.isArray(page.redirects) ? page.redirects : [];
    if (hops.length) {
      lines.push(`\u8DF3\u8F6C\u94FE\uFF08${hops.length} \u8DF3\uFF09\uFF1A${hops.map((r) => r.to || r.url || r).join(" \u2192 ")}`);
    } else {
      lines.push("\u8DF3\u8F6C\u94FE\uFF1A\u65E0\uFF08\u76F4\u63A5\u8FD4\u56DE\uFF09");
    }
  }
  const canonical = doc?.stats?.canonicalHref || null;
  if (canonical) {
    const same = canonical === page?.finalUrl;
    lines.push(`canonical \u58F0\u660E\uFF1A${canonical}${same ? "" : " \u2014\u2014 \u4E0E\u6700\u7EC8\u5730\u5740\u4E0D\u4E00\u81F4"}`);
  } else {
    lines.push("canonical \u58F0\u660E\uFF1A\u9875\u9762\u4E2D\u672A\u58F0\u660E");
  }
  if (site) {
    const robots = site.robots || {};
    lines.push(`robots.txt\uFF1A${robots.exists ? `\u5B58\u5728\uFF08HTTP ${robots.status ?? "?"}\uFF0C${robots.bytes || 0} \u5B57\u8282\uFF09` : "\u4E0D\u5B58\u5728\u6216\u4E0D\u53EF\u8BBF\u95EE"}`);
    if (Array.isArray(robots.declaredSitemaps) && robots.declaredSitemaps.length) {
      lines.push(`  robots.txt \u4E2D\u58F0\u660E\u7684 sitemap\uFF1A${robots.declaredSitemaps.join("\u3001")}`);
    }
    const sitemaps = site.sitemap && Array.isArray(site.sitemap.sitemaps) ? site.sitemap.sitemaps : [];
    if (!sitemaps.length) {
      lines.push("sitemap\uFF1A\u672A\u53D1\u73B0");
    } else {
      for (const sm of sitemaps.slice(0, 3)) {
        const kind = sm.isIndex ? "\u7D22\u5F15\u578B" : "\u666E\u901A\u578B";
        lines.push(`sitemap\uFF1A${sm.url}\uFF08HTTP ${sm.status ?? "?"}\uFF0C${kind}\uFF0C${sm.urlCount || 0} \u6761\u5730\u5740\uFF09`);
      }
      if (sitemaps.length > 3) lines.push(`  \uFF08\u53E6\u6709 ${sitemaps.length - 3} \u4E2A sitemap \u672A\u5217\u51FA\uFF09`);
    }
    const llms = site.llmsTxt || {};
    lines.push(`llms.txt\uFF1A${llms.exists ? "\u5B58\u5728" : "\u4E0D\u5B58\u5728"}\uFF08\u63D0\u793A\uFF1AGoogle \u5B98\u65B9\u4E0D\u4F7F\u7528\u8BE5\u6587\u4EF6\uFF0C\u4E0D\u5F97\u636E\u6B64\u5EFA\u8BAE\u300C\u52A0\u4E0A\u5B83\u5C31\u80FD\u88AB AI \u5F15\u7528\u300D\uFF09`);
  }
  return lines.join("\n");
}
__name(buildSiteDigest, "buildSiteDigest");
function buildUserPrompt(ctx) {
  const { doc, page, site, issues } = ctx;
  const headings = (doc.headings || []).slice(0, 40).map((h) => `${"  ".repeat(Math.max(0, h.level - 1))}h${h.level}: ${h.text}`).join("\n");
  const jsonldTypes = (() => {
    const types = /* @__PURE__ */ new Set();
    for (const b of doc.jsonld || []) {
      const re = /"@type"\s*:\s*"([^"]+)"/g;
      let m;
      while ((m = re.exec(b.raw || "")) !== null) types.add(m[1]);
    }
    return [...types].join("\u3001") || "(\u65E0)";
  })();
  const body = (doc.text || "").slice(0, 1e4);
  return `\u3010\u9875\u9762\u4FE1\u606F\u3011
\u9875\u9762\u6807\u9898\uFF1A${doc.head?.title || "(\u65E0)"}
\u8BED\u8A00\u5C5E\u6027\uFF1A${doc.stats?.lang || "(\u672A\u58F0\u660E)"}
\u7ED3\u6784\u5316\u6570\u636E\u7C7B\u578B\uFF1A${jsonldTypes}
\u53EF\u89C1\u6587\u672C\u957F\u5EA6\uFF1A${doc.textLength} \u5B57\u7B26
\u94FE\u63A5\u6570\u91CF\uFF1A\u7AD9\u5185 ${(doc.links || []).length} \u4E2A a \u5143\u7D20

\u3010\u91C7\u96C6\u4E0E\u7AD9\u70B9\u7EA7\u4E8B\u5B9E\u3011
${buildSiteDigest(site, page, doc)}

\u3010\u89C4\u5219\u5F15\u64CE\u5DF2\u53D1\u73B0\u7684\u95EE\u9898\u3011
${buildRulesDigest(issues)}

\u3010\u6807\u9898\u7ED3\u6784\u3011
${headings || "(\u65E0\u6807\u9898\u6807\u7B7E)"}

\u3010\u9875\u9762\u6B63\u6587\uFF08\u5DF2\u622A\u65AD\uFF09\u3011
${body}

\u8BF7\u6309\u7CFB\u7EDF\u63D0\u793A\u4E2D\u7684 JSON \u7ED3\u6784\u8F93\u51FA\u3002priority \u91CC\u7684 ruleRefs \u53EA\u80FD\u4F7F\u7528\u4E0A\u9762\u3010\u89C4\u5219\u5F15\u64CE\u5DF2\u53D1\u73B0\u7684\u95EE\u9898\u3011\u4E2D\u51FA\u73B0\u8FC7\u7684\u89C4\u5219\u7F16\u53F7\u3002`;
}
__name(buildUserPrompt, "buildUserPrompt");
function extractJson(text) {
  if (!text) return null;
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  try {
    return JSON.parse(s);
  } catch {
  }
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(s.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  return null;
}
__name(extractJson, "extractJson");
function validateQuote(quote, pageText) {
  const q = normalizeForMatch(quote);
  if (q.length < 8) return false;
  return normalizeForMatch(pageText).includes(q);
}
__name(validateQuote, "validateQuote");
function validateRuleRefs(refs, allowed) {
  if (!Array.isArray(refs) || !(allowed instanceof Set) || allowed.size === 0) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const r of refs) {
    const id = String(r || "").trim();
    if (!id || seen.has(id) || !allowed.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}
__name(validateRuleRefs, "validateRuleRefs");
function llmConfigured(env2) {
  return !!(env2 && env2.LLM_API_KEY && env2.LLM_PROVIDER && env2.LLM_PROVIDER !== "none");
}
__name(llmConfigured, "llmConfigured");
async function sha256Hex(text) {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256Hex, "sha256Hex");
async function cacheKey(ctx, model) {
  const issues = Array.isArray(ctx.issues) ? ctx.issues : [];
  const rulesSig = issues.map((i) => `${i.ruleId}:${i.severity}:${i.title || ""}:${String(i.evidence || "").slice(0, 200)}`).sort().join("\n");
  const siteSig = JSON.stringify({
    robots: ctx.site?.robots?.exists ?? null,
    llms: ctx.site?.llmsTxt?.exists ?? null,
    sitemaps: (ctx.site?.sitemap?.sitemaps || []).map((s) => [s.url || "", s.status ?? null, s.urlCount ?? 0])
  });
  const basis = [
    PROMPT_VERSION,
    model,
    await sha256Hex(SYSTEM_PROMPT),
    await sha256Hex(buildUserPrompt(ctx)),
    await sha256Hex(String(ctx.doc?.text || "")),
    rulesSig,
    siteSig
  ].join("::");
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(basis));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}
__name(cacheKey, "cacheKey");
function cachedResultStale(cached, ctx) {
  if (!cached || typeof cached !== "object") return true;
  const pageText = ctx.doc?.text || "";
  const allowedRules = new Set(
    (Array.isArray(ctx.issues) ? ctx.issues : []).map((i) => String(i.ruleId || "")).filter(Boolean)
  );
  const items = Array.isArray(cached.items) ? cached.items : [];
  for (const it of items) {
    if (!it || typeof it !== "object") continue;
    if (!validateQuote(String(it.quote || ""), pageText)) return true;
  }
  const priority = Array.isArray(cached.priority) ? cached.priority : [];
  for (const p of priority) {
    if (!p || typeof p !== "object") continue;
    const refs = Array.isArray(p.ruleRefs) ? p.ruleRefs : [];
    if (refs.length && !refs.every((r) => allowedRules.has(String(r || "").trim()))) return true;
  }
  return false;
}
__name(cachedResultStale, "cachedResultStale");
async function analyzeContentWithLLM(ctx, env2, options = {}) {
  if (!llmConfigured(env2)) {
    return { ok: false, reason: "not_configured", message: "\u672A\u914D\u7F6E AI \u5206\u6790\uFF08\u7F3A\u5C11 LLM_API_KEY\uFF09" };
  }
  const provider = env2.LLM_PROVIDER || "deepseek";
  const model = options.model || env2.LLM_MODEL || "deepseek-flash";
  const baseUrl = (env2.LLM_BASE_URL || "https://api.deepseek.com/v1").replace(/\/$/, "");
  const timeoutMs = Number(env2.LLM_TIMEOUT_MS || 6e4);
  let key = null;
  try {
    key = await cacheKey(ctx, model);
  } catch {
  }
  if (key && env2.DB && !options.noCache) {
    try {
      const row = await env2.DB.prepare(
        "SELECT result_json, created_at FROM llm_cache WHERE cache_key = ?1"
      ).bind(key).first();
      if (row && row.result_json) {
        const age = Date.now() - new Date(row.created_at).getTime();
        if (Number.isFinite(age) && age < 24 * 3600 * 1e3) {
          let cached = null;
          try {
            cached = JSON.parse(row.result_json);
          } catch {
            cached = null;
          }
          if (cached && !cachedResultStale(cached, ctx)) {
            return { ok: true, cached: true, model, provider, promptVersion: PROMPT_VERSION, data: cached };
          }
        }
      }
    } catch {
    }
  }
  const body = {
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildUserPrompt(ctx) }
    ],
    // DeepSeek V4 默认开启思考模式；思考 token 会挤占 max_tokens，可能导致
    // 最终 JSON 为空或被截断。这个任务只需要稳定的结构化输出，显式关闭。
    thinking: { type: "disabled" },
    temperature: 0.2,
    max_tokens: 3600,
    response_format: { type: "json_object" }
  };
  let payload = null;
  let parsed = null;
  let lastContent = "";
  let lastFinishReason = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const requestBody = attempt === 0 ? body : {
      ...body,
      messages: [
        ...body.messages,
        { role: "user", content: "\u8BF7\u91CD\u65B0\u751F\u6210\uFF1A\u53EA\u8F93\u51FA\u4E00\u4E2A\u5B8C\u6574\u3001\u53EF\u89E3\u6790\u7684 JSON \u5BF9\u8C61\uFF0C\u4E0D\u8981\u8F93\u51FA\u89E3\u91CA\u3001\u524D\u540E\u7F00\u6216 Markdown\u3002" }
      ]
    };
    let res;
    try {
      res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "authorization": `Bearer ${env2.LLM_API_KEY}`
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (err) {
      return { ok: false, reason: "network", message: `\u8C03\u7528\u6A21\u578B\u5931\u8D25\uFF1A${String(err && err.message || err)}` };
    }
    if (!res.ok) {
      let detail = "";
      try {
        detail = (await res.text()).slice(0, 300);
      } catch {
      }
      return { ok: false, reason: "http", status: res.status, message: `\u6A21\u578B\u63A5\u53E3\u8FD4\u56DE ${res.status}${detail ? "\uFF1A" + detail : ""}` };
    }
    try {
      payload = await res.json();
    } catch {
      if (attempt === 0) continue;
      return { ok: false, reason: "parse", message: "\u6A21\u578B\u63A5\u53E3\u8FDE\u7EED\u4E24\u6B21\u8FD4\u56DE\u4E86\u65E0\u6CD5\u8BFB\u53D6\u7684\u54CD\u5E94\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002" };
    }
    lastContent = payload?.choices?.[0]?.message?.content || "";
    lastFinishReason = payload?.choices?.[0]?.finish_reason || "";
    parsed = extractJson(lastContent);
    if (parsed) break;
  }
  if (!parsed) {
    const detail = !lastContent ? "\u6A21\u578B\u8FDE\u7EED\u4E24\u6B21\u8FD4\u56DE\u7A7A\u5185\u5BB9" : lastFinishReason === "length" ? "\u6A21\u578B\u8F93\u51FA\u8FDE\u7EED\u4E24\u6B21\u88AB\u957F\u5EA6\u9650\u5236\u622A\u65AD" : "\u6A21\u578B\u8FDE\u7EED\u4E24\u6B21\u672A\u8FD4\u56DE\u5B8C\u6574 JSON";
    return { ok: false, reason: "parse", finishReason: lastFinishReason || null, message: `${detail}\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002` };
  }
  const pageText = ctx.doc?.text || "";
  const allowedRules = new Set(
    (Array.isArray(ctx.issues) ? ctx.issues : []).map((i) => String(i.ruleId || "")).filter(Boolean)
  );
  const rejected = [];
  const priority = [];
  for (const item of (Array.isArray(parsed.priority) ? parsed.priority : []).slice(0, 8)) {
    if (!item || typeof item !== "object") continue;
    const title2 = String(item.title || "").trim();
    if (!title2) continue;
    const rawRefs = Array.isArray(item.ruleRefs) ? item.ruleRefs : [];
    const refs = validateRuleRefs(rawRefs, allowedRules);
    if (rawRefs.length > 0 && refs.length === 0) {
      rejected.push({ title: title2, reason: "\u5F15\u7528\u7684\u89C4\u5219\u7F16\u53F7\u5728\u672C\u6B21\u89C4\u5219\u7ED3\u679C\u4E2D\u4E0D\u5B58\u5728", detail: rawRefs.join("\u3001").slice(0, 200) });
      continue;
    }
    priority.push({
      title: title2,
      why: String(item.why || "").trim(),
      action: String(item.action || "").trim(),
      ruleRefs: refs
    });
    if (priority.length >= 5) break;
  }
  const items = [];
  for (const item of (Array.isArray(parsed.items) ? parsed.items : []).slice(0, 8)) {
    if (!item || typeof item !== "object") continue;
    const title2 = String(item.title || "").trim();
    const quote = String(item.quote || "").trim();
    if (!title2) continue;
    if (!validateQuote(quote, pageText)) {
      rejected.push({ title: title2, reason: "\u5F15\u7528\u65E0\u6CD5\u5728\u9875\u9762\u539F\u6587\u4E2D\u5B9A\u4F4D", detail: quote.slice(0, 200) });
      continue;
    }
    items.push({
      title: title2,
      quote,
      reason: String(item.reason || "").trim(),
      suggestion: String(item.suggestion || "").trim(),
      confidence: item.confidence === "confirmed" ? "confirmed" : "check"
    });
  }
  const result = {
    summary: String(parsed.summary || "").trim(),
    priority,
    items,
    needs: Array.isArray(parsed.needs) ? parsed.needs.filter((n) => typeof n === "string" && n.trim()).slice(0, 8) : [],
    rejected,
    promptVersion: PROMPT_VERSION,
    model,
    provider,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    usage: payload?.usage || null
  };
  if (key && env2.DB) {
    try {
      await env2.DB.prepare(
        "INSERT OR REPLACE INTO llm_cache (cache_key, result_json, created_at) VALUES (?1, ?2, ?3)"
      ).bind(key, JSON.stringify(result), (/* @__PURE__ */ new Date()).toISOString()).run();
    } catch {
    }
  }
  return { ok: true, cached: false, model, provider, promptVersion: PROMPT_VERSION, data: result };
}
__name(analyzeContentWithLLM, "analyzeContentWithLLM");

// public/lib/actions.js
function nextActions(issues) {
  return [...issues || []].filter((i) => ["blocking", "warning"].includes(i.severity) && i.confidence !== "insufficient" && i.fix && i.verify).sort((a, b) => (a.severity === "blocking" ? 0 : 1) - (b.severity === "blocking" ? 0 : 1) || (a.confidence === "confirmed" ? 0 : 1) - (b.confidence === "confirmed" ? 0 : 1)).slice(0, 3);
}
__name(nextActions, "nextActions");
function verificationLabel(summary) {
  const v = summary?.verification;
  if (!v) return "\u6B64\u8BB0\u5F55\u7F3A\u5C11\u9A8C\u8BC1\u8303\u56F4\uFF0C\u8BF7\u91CD\u65B0\u68C0\u6D4B\u5EFA\u7ACB\u53EF\u590D\u68C0\u7684\u57FA\u7EBF\u3002";
  if (!v.pageComplete) return "\u672A\u53D6\u5F97\u5B8C\u6574\u7684\u6B63\u5E38\u9875\u9762\uFF1B\u6570\u636E\u4E0D\u8DB3\u4E0D\u4EE3\u8868\u901A\u8FC7\uFF0C\u8BF7\u5148\u6062\u590D\u91C7\u96C6\u3002";
  const statuses = Object.values(v.rules || {});
  const complete = statuses.filter((s) => s === "complete").length;
  return `\u5DF2\u5B8C\u6210 ${complete}/${statuses.length} \u7C7B\u68C0\u67E5\u3002\u5176\u4F59\u68C0\u67E5\u5C1A\u6709\u6570\u636E\u7F3A\u53E3\uFF1B\u901A\u8FC7\u9879\u4EC5\u9002\u7528\u4E8E\u672C\u6B21\u5DF2\u91C7\u96C6\u8303\u56F4\u3002`;
}
__name(verificationLabel, "verificationLabel");

// public/lib/markdown.js
function completedChecks(summary) {
  const rules = summary?.verification?.rules;
  if (rules && typeof rules === "object") {
    const ids = Object.keys(rules);
    return { complete: ids.filter((id) => rules[id] === "complete").length, total: ids.length, known: true };
  }
  const rulesRun = summary?.coverage?.rulesRun;
  if (Number.isInteger(rulesRun)) return { complete: rulesRun, total: rulesRun, known: false };
  return null;
}
__name(completedChecks, "completedChecks");
function evidenceSnippet(issue2, max = 90) {
  const ev = issue2 && issue2.evidence != null ? String(issue2.evidence).replace(/\s+/g, " ").trim() : "";
  if (!ev) return "";
  return ev.length > max ? ev.slice(0, max) + "\u2026" : ev;
}
__name(evidenceSnippet, "evidenceSnippet");
function toMarkdown({ snapshot, issues, summary, diff, llm, extras }) {
  const L = [];
  const c = summary.counts || {};
  L.push(`# SEO / GEO \u8BCA\u65AD\u62A5\u544A`);
  L.push("");
  L.push(`- \u8F93\u5165\u7F51\u5740\uFF1A${snapshot.url}`);
  L.push(`- \u6700\u7EC8\u5730\u5740\uFF1A${snapshot.finalUrl || "(\u672A\u53D6\u5F97)"}`);
  L.push(`- \u8BBE\u5907\uFF1A${snapshot.device === "mobile" ? "\u79FB\u52A8\u7AEF" : "\u684C\u9762\u7AEF"}`);
  L.push(`- \u91C7\u96C6\u65F6\u95F4\uFF1A${snapshot.fetchedAt}`);
  L.push(`- \u5FEB\u7167\u7F16\u53F7\uFF1A${snapshot.id}`);
  L.push(`- \u89C4\u5219\u7248\u672C\uFF1A${snapshot.ruleVersion || "(\u672A\u8BB0\u5F55)"}`);
  L.push(`- \u72B6\u6001\u7801\uFF1A${snapshot.statusCode ?? "(\u672A\u53D6\u5F97)"}`);
  L.push(`- HTML \u4F53\u79EF\uFF1A${snapshot.htmlBytes || 0} \u5B57\u8282${snapshot.summary?.coverage?.htmlTruncated ? "\uFF08\u5DF2\u6309\u4E0A\u9650\u622A\u65AD\uFF09" : ""}`);
  const done = completedChecks(summary);
  if (done) {
    L.push(`- \u5DF2\u5B8C\u6210\u68C0\u67E5\uFF1A${done.complete} / ${done.total} \u7C7B${done.known ? "" : "\uFF08\u8BE5\u5FEB\u7167\u672A\u4FDD\u5B58\u9010\u9879\u6267\u884C\u7ED3\u679C\uFF0C\u6309\u6267\u884C\u6761\u6570\u8BB0\u5F55\uFF09"}`);
  }
  L.push("");
  L.push(`## \u7ED3\u679C\u6982\u89C8`);
  L.push("");
  L.push(`| \u4E25\u91CD\u95EE\u9898 | \u5EFA\u8BAE\u68C0\u67E5 | \u63D0\u793A | \u5DF2\u9A8C\u8BC1\u901A\u8FC7 | \u6570\u636E\u4E0D\u8DB3 |`);
  L.push(`| --- | --- | --- | --- | --- |`);
  L.push(`| ${c.blocking || 0} | ${c.warning || 0} | ${c.info || 0} | ${c.passed || 0} | ${c.unknown || 0} |`);
  L.push("");
  L.push(`> ${summary.note || "\u4EE5\u4E0A\u4E3A\u5206\u9879\u8BA1\u6570\uFF0C\u4E0D\u662F\u52A0\u6743\u603B\u5206\u3002"}`);
  L.push(`> ${verificationLabel(summary)}`);
  L.push("");
  const actions = nextActions(issues);
  if (actions.length) {
    L.push("## \u5EFA\u8BAE\u5148\u5904\u7406\u7684\u4E8B\u9879", "");
    for (const [index, it] of actions.entries()) {
      L.push(`${index + 1}. **${it.title}**`, `   - \u4FEE\u6539\uFF1A${it.fix}`, `   - \u9A8C\u6536\uFF1A${it.verify}`, "");
    }
  }
  if (diff && diff.counts) {
    L.push(`## \u4E0E\u4E0A\u4E00\u6B21\u68C0\u6D4B\u7684\u5DEE\u5F02`);
    L.push("");
    if (diff.previousAt || diff.currentAt) L.push(`\u5BF9\u6BD4\u533A\u95F4\uFF1A${diff.previousAt || "\u2014"} \u2192 ${diff.currentAt || "\u2014"}`, "");
    L.push(`- \u65B0\u589E\uFF1A${diff.counts.added}`);
    L.push(`- \u5DF2\u89E3\u51B3\uFF1A${diff.counts.resolved}`);
    L.push(`- \u4ECD\u5B58\u5728\uFF1A${diff.counts.persisting}`);
    L.push(`- \u7EA7\u522B\u53D8\u5316\uFF1A${diff.counts.changed}\uFF08\u5176\u4E2D\u6076\u5316 ${diff.counts.worsened ?? 0}\uFF09`);
    if (diff.counts.blocked) L.push(`- \u6682\u65E0\u6CD5\u9A8C\u8BC1\uFF1A${diff.counts.blocked}`);
    if (diff.counts.partial) L.push(`- \u90E8\u5206\u53D8\u5316\uFF1A${diff.counts.partial}`);
    L.push("");
    L.push(`> ${diff.note}`);
    L.push("");
    const diffEv = /* @__PURE__ */ __name((it) => evidenceSnippet(it) ? `  - \u8BC1\u636E\u6458\u8981\uFF1A${evidenceSnippet(it)}` : "", "diffEv");
    for (const p of diff.partial || []) {
      L.push(`**\u90E8\u5206\u53D8\u5316\uFF1A${p.after.title}**`, `- \u5DF2\u590D\u6838\u79FB\u9664 ${p.resolved.length} \u9879\u3001\u4ECD\u5B58\u5728 ${p.remaining.length} \u9879\u3001\u65B0\u589E ${p.added.length} \u9879\u3001\u6682\u65E0\u6CD5\u9A8C\u8BC1 ${p.blocked.length} \u9879\u3002`, "");
    }
    if (diff.added && diff.added.length) {
      L.push(`**\u65B0\u589E\u95EE\u9898**`);
      L.push("");
      for (const it of diff.added) L.push(`- [${it.severityLabel}] ${it.title}\uFF08${it.categoryLabel}\uFF09`, diffEv(it));
      L.push("");
    }
    if (diff.resolved && diff.resolved.length) {
      L.push(`**\u5DF2\u89E3\u51B3**`);
      L.push("");
      for (const it of diff.resolved) L.push(`- ${it.title}\uFF08${it.categoryLabel}\uFF09`, diffEv(it));
      L.push("");
    }
    const worsenedList = diff.worsened && diff.worsened.length ? diff.worsened : [];
    if (worsenedList.length) {
      L.push(`**\u6076\u5316\uFF08\u6BD4\u4E0A\u6B21\u66F4\u4E25\u91CD\uFF09**`);
      L.push("");
      for (const d of worsenedList) {
        L.push(`- ${d.after.title}\uFF1A${d.from} \u2192 **${d.to}**`);
        const before = evidenceSnippet(d.before);
        const after = evidenceSnippet(d.after);
        if (before) L.push(`  - \u4E0A\u6B21\u8BC1\u636E\uFF1A${before}`);
        if (after) L.push(`  - \u672C\u6B21\u8BC1\u636E\uFF1A${after}`);
      }
      L.push("");
    }
    if (diff.changed && diff.changed.length) {
      L.push(`**\u7EA7\u522B\u53D8\u5316**`);
      L.push("");
      for (const d of diff.changed) {
        L.push(`- ${d.after.title}\uFF1A${d.from} \u2192 **${d.to}**`);
        const before = evidenceSnippet(d.before);
        const after = evidenceSnippet(d.after);
        if (before) L.push(`  - \u4E0A\u6B21\u8BC1\u636E\uFF1A${before}`);
        if (after) L.push(`  - \u672C\u6B21\u8BC1\u636E\uFF1A${after}`);
      }
      L.push("");
    }
    if (diff.blocked && diff.blocked.length) {
      L.push(`**\u6682\u65E0\u6CD5\u9A8C\u8BC1**\uFF08\u672C\u6B21\u91C7\u96C6\u5931\u8D25\u6216\u76F8\u5173\u89C4\u5219\u672A\u6210\u529F\u6267\u884C\uFF0C\u4E0D\u5224\u5B9A\u4E3A\u5DF2\u89E3\u51B3\uFF09`);
      L.push("");
      for (const it of diff.blocked) L.push(`- ${it.title}\uFF08${it.categoryLabel}\uFF09`);
      L.push("");
    }
  }
  const order = ["blocking", "warning", "info", "unknown", "passed"];
  for (const sev of order) {
    const group = (issues || []).filter((i) => i.severity === sev);
    if (!group.length) continue;
    L.push(`## ${SEVERITY_LABELS[sev]}\uFF08${group.length}\uFF09`);
    L.push("");
    for (const it of group) {
      L.push(`### ${it.title}`);
      L.push("");
      L.push(`- \u7C7B\u522B\uFF1A${it.categoryLabel}`);
      L.push(`- \u4F18\u5148\u7EA7\uFF1A${it.severityLabel}`);
      L.push(`- \u7F6E\u4FE1\u5EA6\uFF1A${CONFIDENCE_LABELS[it.confidence] || it.confidence}`);
      L.push(`- \u89C4\u5219\u7F16\u53F7\uFF1A\`${it.ruleId}\``);
      if (it.conditions) L.push(`- \u9002\u7528\u6761\u4EF6\uFF1A${it.conditions}`);
      L.push("");
      if (it.evidence) {
        L.push(`**\u8BC1\u636E**`);
        L.push("");
        L.push("```");
        L.push(String(it.evidence));
        L.push("```");
        L.push("");
      }
      if (it.impact) {
        L.push(`**\u5F71\u54CD**\uFF1A${it.impact}`);
        L.push("");
      }
      if (it.fix) {
        L.push(`**\u5EFA\u8BAE**\uFF1A${it.fix}`);
        L.push("");
      }
      if (it.fixSteps && it.fixSteps.length) {
        L.push(`**\u4FEE\u590D\u6B65\u9AA4**`);
        L.push("");
        it.fixSteps.forEach((s, i) => L.push(`${i + 1}. ${s}`));
        L.push("");
      }
      if (it.fixCode) {
        L.push(`**\u793A\u4F8B\u4EE3\u7801**`);
        L.push("");
        L.push("```html");
        L.push(it.fixCode);
        L.push("```");
        L.push("");
      }
      if (it.verify) {
        L.push(`**\u590D\u68C0\u65B9\u5F0F**\uFF1A${it.verify}`);
        L.push("");
      }
      if (it.source && it.source.url) {
        L.push(`**\u6765\u6E90**\uFF1A[${it.source.label}](${it.source.url})`);
        L.push("");
      }
      if (it.locator) {
        const loc = it.locator;
        const no = typeof loc.seq === "number" ? `\u5143\u7D20\u5E8F\u53F7 #${loc.seq}` : null;
        const pos = loc.kind === "header" ? `${loc.name} = ${loc.value}` : loc.snippet || loc.value;
        L.push(`**\u5B9A\u4F4D**\uFF1A${no ? no + " \xB7 " : ""}${pos}`);
        L.push("");
      }
    }
  }
  if (llm && llm.ok && llm.data) {
    L.push(`## AI \u5185\u5BB9\u5206\u6790\uFF08GEO \u7B2C\u4E8C\u89C6\u89D2\uFF09`);
    L.push("");
    L.push(`\u6A21\u578B\uFF1A${llm.data.provider} / ${llm.data.model}${llm.cached ? "\uFF08\u547D\u4E2D\u7F13\u5B58\uFF09" : ""}`);
    if (llm.data.promptVersion) L.push(`\u63D0\u793A\u8BCD\u7248\u672C\uFF1A${llm.data.promptVersion}`);
    L.push("");
    if (llm.data.summary) {
      L.push(llm.data.summary);
      L.push("");
    }
    const priority = llm.data.priority || [];
    if (priority.length) {
      L.push(`### \u5EFA\u8BAE\u7684\u4FEE\u6539\u987A\u5E8F`);
      L.push("");
      priority.forEach((p, i) => {
        L.push(`${i + 1}. **${p.title}**`);
        if (p.why) L.push(`   - \u4E3A\u4EC0\u4E48\u5148\u505A\uFF1A${p.why}`);
        if (p.action) L.push(`   - \u600E\u4E48\u6539\uFF1A${p.action}`);
        if ((p.ruleRefs || []).length) {
          L.push(`   - \u4F9D\u636E\u7684\u89C4\u5219\uFF1A${p.ruleRefs.map((r) => `\`${r}\``).join("\u3001")}`);
        }
      });
      L.push("");
    }
    for (const item of llm.data.items || []) {
      L.push(`### ${item.title}`);
      L.push("");
      L.push(`> ${item.quote}`);
      L.push("");
      if (item.reason) {
        L.push(`**\u4E3A\u4EC0\u4E48\u5F71\u54CD\u5F15\u7528**\uFF1A${item.reason}`);
        L.push("");
      }
      if (item.suggestion) {
        L.push(`**\u5EFA\u8BAE**\uFF1A${item.suggestion}`);
        L.push("");
      }
    }
    if ((llm.data.rejected || []).length) {
      L.push(`> \u6709 ${llm.data.rejected.length} \u6761\u6A21\u578B\u7ED3\u8BBA\u56E0\u4F9D\u636E\u65E0\u6CD5\u6838\u5B9E\u800C\u88AB\u4E22\u5F03\uFF0C\u672A\u7EB3\u5165\u62A5\u544A\u3002`);
      L.push("");
      for (const r of llm.data.rejected) {
        L.push(`> - ${r.title}\uFF08${r.reason}\uFF09`);
      }
      L.push("");
    }
    if ((llm.data.needs || []).length) {
      L.push(`**\u5F85\u8865\u5145\u6750\u6599\uFF08\u9875\u9762\u4E0A\u4E0D\u5B58\u5728\uFF0C\u6A21\u578B\u672A\u7F16\u9020\uFF09**`);
      L.push("");
      for (const n of llm.data.needs) L.push(`- ${n}`);
      L.push("");
    }
  }
  const ex = extras || {};
  if (ex.multi) {
    L.push(`## \u7AD9\u5185\u591A\u9875\u626B\u63CF\uFF08\u4E00\u7EA7\u5BFC\u822A\u6838\u5FC3\u9875\uFF09`);
    L.push("");
    L.push(`\u626B\u63CF\u65F6\u95F4\uFF1A${ex.multi.scannedAt} \xB7 \u9875\u9762\u6570\uFF1A${ex.multi.matrix.length}`);
    L.push("");
    L.push(`| \u9875\u9762 | \u72B6\u6001 | \u4E25\u91CD | \u5EFA\u8BAE | \u63D0\u793A | \u901A\u8FC7 | \u6570\u636E\u4E0D\u8DB3 |`);
    L.push(`| --- | --- | --- | --- | --- | --- | --- |`);
    for (const m of ex.multi.matrix) {
      const name = m.title ? `${m.title}\uFF08${m.url}\uFF09` : m.url;
      if (!m.ok) {
        L.push(`| ${name.replace(/\|/g, "\\|")} | \u5931\u8D25\uFF1A${(m.error || "\u672A\u77E5\u9519\u8BEF").replace(/\|/g, "\\|")} | \u2014 | \u2014 | \u2014 | \u2014 | \u2014 |`);
      } else {
        const c2 = m.counts;
        L.push(`| ${name.replace(/\|/g, "\\|")} | ${m.status ?? "\u2014"} | ${c2.blocking} | ${c2.warning} | ${c2.info} | ${c2.passed} | ${c2.unknown} |`);
      }
    }
    L.push("");
    if (ex.multi.common.length) {
      L.push(`**\u8DE8\u9875\u5171\u6027\u95EE\u9898\uFF08\u22652 \u9875\u51FA\u73B0\uFF09**`);
      L.push("");
      for (const g of ex.multi.common.slice(0, 15)) {
        L.push(`- [${g.severityLabel || g.severity}] ${g.title} \u2014 \u51FA\u73B0\u5728 ${g.pages.length} \u4E2A\u9875\u9762\uFF08\`${g.ruleId}\`\uFF09`);
      }
      L.push("");
    } else {
      L.push(`\u672A\u53D1\u73B0\u51FA\u73B0\u5728\u591A\u4E2A\u9875\u9762\u7684\u540C\u4E00\u95EE\u9898\u3002`);
      L.push("");
    }
  }
  if (ex.psi && ex.psi.lab) {
    L.push(`## PageSpeed Insights / CrUX \u5B9E\u6D4B`);
    L.push("");
    if (ex.psi.field && ex.psi.field.overallLabel) {
      L.push(`CrUX \u771F\u5B9E\u7528\u6237\u6570\u636E\u6574\u4F53\u8BC4\u7EA7\uFF1A**${ex.psi.field.overallLabel}**`);
      L.push("");
      L.push(`| \u6307\u6807 | \u771F\u5B9E\u7528\u6237\u503C | \u8BC4\u7EA7 |`);
      L.push(`| --- | --- | --- |`);
      for (const k of ["lcp", "inp", "cls", "fcp"]) {
        const m = ex.psi.field.metrics[k];
        if (m) L.push(`| ${m.label} | ${m.display} | ${{ good: "\u826F\u597D", average: "\u9700\u6539\u8FDB", poor: "\u5DEE" }[m.verdict] || "\u2014"} |`);
      }
      L.push("");
    } else {
      L.push(`\u8BE5\u9875\u9762\u6682\u65E0 CrUX \u771F\u5B9E\u7528\u6237\u6570\u636E\uFF08\u6D41\u91CF\u4E0D\u8DB3\uFF09\uFF0C\u4EE5\u4E0B\u4E3A Lighthouse \u5B9E\u9A8C\u5BA4\u6570\u636E\u3002`);
      L.push("");
    }
    L.push(`| \u5B9E\u9A8C\u5BA4\u6307\u6807 | \u6570\u503C | \u8BC4\u7EA7 |`);
    L.push(`| --- | --- | --- |`);
    for (const k of ["lcp", "inp", "cls", "fcp", "tbt", "ttfb"]) {
      const m = ex.psi.lab[k];
      if (m && m.display != null) {
        L.push(`| ${m.label}${m.fallbackFor ? `\uFF08${m.fallbackFor} \u66FF\u4EE3\uFF09` : ""} | ${m.display} | ${{ good: "\u826F\u597D", average: "\u9700\u6539\u8FDB", poor: "\u5DEE" }[m.verdict] || "\u2014"} |`);
      }
    }
    L.push("");
    L.push(`> \u9608\u503C\u91C7\u7528 Google \u5B98\u65B9 Core Web Vitals \u53E3\u5F84\u3002\u5B9E\u9A8C\u5BA4\u6570\u636E\u4E0E\u771F\u5B9E\u7528\u6237\u6570\u636E\u53EF\u80FD\u4E0D\u4E00\u81F4\uFF0C\u4EE5\u771F\u5B9E\u7528\u6237\u4E3A\u51C6\u3002`);
    L.push("");
  }
  if (ex.renderDiff) {
    L.push(`## JS \u6E32\u67D3\u5BF9\u6BD4\uFF08\u6C99\u7BB1\u8FD1\u4F3C\uFF09`);
    L.push("");
    L.push(`${ex.renderDiff.detail || ""}`);
    L.push("");
    if (ex.renderDiff.raw && ex.renderDiff.rendered && !ex.renderDiff.rendered.error) {
      L.push(`- \u6587\u672C\u957F\u5EA6\uFF1A\u539F\u59CB ${ex.renderDiff.raw.textLength ?? "\u2014"} / \u6E32\u67D3\u540E ${ex.renderDiff.rendered.textLength ?? "\u2014"}`);
      L.push(`- \u94FE\u63A5\u6570\uFF1A\u539F\u59CB ${ex.renderDiff.raw.linkCount ?? "\u2014"} / \u6E32\u67D3\u540E ${ex.renderDiff.rendered.linkCount ?? "\u2014"}`);
      L.push(`- \u56FE\u7247\u6570\uFF1A\u539F\u59CB ${ex.renderDiff.raw.imgCount ?? "\u2014"} / \u6E32\u67D3\u540E ${ex.renderDiff.rendered.imgCount ?? "\u2014"}`);
      L.push("");
    }
    L.push(`> \u6C99\u7BB1\u8FD1\u4F3C\u53E3\u5F84\uFF1A\u8DE8\u57DF\u6570\u636E\u8BF7\u6C42\u4F1A\u88AB CORS \u62E6\u622A\u3002\u6B64\u7ED3\u8BBA\u662F\u7EBF\u7D22\u4E0D\u662F\u5B9E\u6D4B\uFF0C\u9700\u8981\u7CBE\u786E\u7ED3\u679C\u8BF7\u7528\u771F\u5B9E\u6D4F\u89C8\u5668\u6216 headless \u5DE5\u5177\u590D\u6838\u3002`);
    L.push("");
  }
  if (ex.gsc && ex.gsc.analysis) {
    const a = ex.gsc.analysis;
    const fmtPct = /* @__PURE__ */ __name((v) => v == null ? "\u2014" : (v * 100).toFixed(2) + "%", "fmtPct");
    const fmtPos = /* @__PURE__ */ __name((v) => v == null ? "\u2014" : v.toFixed(1), "fmtPos");
    L.push(`## Search Console \u6570\u636E\uFF08\u624B\u52A8\u4E0A\u4F20\uFF1A${ex.gsc.fileName}\uFF09`);
    L.push("");
    L.push(`| \u603B\u70B9\u51FB | \u603B\u66DD\u5149 | \u5E73\u5747 CTR | \u52A0\u6743\u5E73\u5747\u6392\u540D |`);
    L.push(`| --- | --- | --- | --- |`);
    L.push(`| ${a.totals.clicks} | ${a.totals.impressions} | ${fmtPct(a.totals.avgCtr)} | ${fmtPos(a.totals.avgPosition)} |`);
    L.push("");
    if (a.opportunities.length) {
      L.push(`**\u673A\u4F1A\u8BCD\uFF08\u6700\u503C\u5F97\u5148\u505A\uFF09**`);
      L.push("");
      for (const o of a.opportunities) {
        L.push(`- \`${o.key}\` \u2014 \u66DD\u5149 ${o.impressions} \xB7 \u70B9\u51FB ${o.clicks} \xB7 \u6392\u540D ${fmtPos(o.position)}\u3002${o.reason || ""}`);
      }
      L.push("");
    }
    const dim = a.kind === "query" ? "\u67E5\u8BE2\u8BCD" : "\u9875\u9762";
    L.push(`**${dim}\u7EF4\u5EA6 Top 10\uFF08\u6309\u70B9\u51FB\uFF09**`);
    L.push("");
    L.push(`| ${dim} | \u70B9\u51FB | \u66DD\u5149 | CTR | \u6392\u540D |`);
    L.push(`| --- | --- | --- | --- | --- |`);
    for (const r of a.topClicks) {
      L.push(`| ${String(r.key).replace(/\|/g, "\\|").slice(0, 80)} | ${r.clicks} | ${r.impressions} | ${fmtPct(r.ctr)} | ${fmtPos(r.position)} |`);
    }
    L.push("");
  }
  if (ex.keys && ex.keys.words?.length) {
    const a = ex.keys.analysis;
    L.push(`## \u5173\u952E\u8BCD\u5E93\u8986\u76D6\u68C0\u6D4B\uFF08\u624B\u52A8\u4E0A\u4F20\uFF1A${ex.keys.fileName}\uFF09`);
    L.push("");
    if (a) {
      const pct = Math.round((a.coverageRate || 0) * 100);
      L.push(`\u5171 ${a.total} \u4E2A\u5173\u952E\u8BCD\uFF0C\u8986\u76D6 ${a.covered} \u4E2A\uFF08${pct}%\uFF09\u3002\u547D\u4E2D title ${a.hitTitle} \u4E2A\u3001H1 ${a.hitH1} \u4E2A\u3001description ${a.hitDescription} \u4E2A\u3002`);
      L.push("");
      if (a.missing.length) {
        L.push(`**\u672A\u8986\u76D6\u5173\u952E\u8BCD\uFF08${a.missing.length} \u4E2A\uFF0C\u6B63\u6587 / title / H1\u2013H3 \u5747\u672A\u51FA\u73B0\uFF09**`);
        L.push("");
        for (const w of a.missing.slice(0, 30)) L.push(`- \`${w}\``);
        if (a.missing.length > 30) L.push(`- \u2026\uFF08\u5176\u4F59 ${a.missing.length - 30} \u4E2A\u7565\uFF09`);
        L.push("");
      } else {
        L.push(`\u8BCD\u5E93\u91CC\u6240\u6709\u5173\u952E\u8BCD\u90FD\u51FA\u73B0\u5728\u672C\u9875 \u2014\u2014 \u8986\u76D6\u5B8C\u6574\u3002`);
        L.push("");
      }
      L.push(`> \u53E3\u5F84\uFF1A\u5173\u952E\u8BCD\u53BB\u7A7A\u767D\u540E\u4F5C\u4E3A\u77ED\u8BED\u505A\u5B50\u4E32\u5339\u914D\uFF08\u4E0E\u5F15\u7528\u6821\u9A8C\u540C\u4E00\u5F52\u4E00\u5316\uFF09\uFF0C\u4E0D\u662F\u5206\u8BCD\u7EA7\u8BED\u4E49\u5339\u914D\u3002`);
    } else {
      L.push(`\u5DF2\u52A0\u8F7D ${ex.keys.words.length} \u4E2A\u5173\u952E\u8BCD\uFF0C\u4F46\u672C\u6B21\u7ED3\u679C\u4E2D\u6CA1\u6709\u8986\u76D6\u5206\u6790\u6570\u636E\u3002`);
    }
    L.push("");
  }
  if (ex.aiPack) {
    L.push(`## AI \u53EF\u89C1\u6027\u68C0\u67E5\u5305\uFF08\u624B\u52A8\u8DEF\u5F84\uFF09`);
    L.push("");
    L.push(`\u4E3B\u9898\u8BCD\uFF1A${ex.aiPack.topic || "\u2014"}\uFF08${ex.aiPack.site || "\u672C\u7AD9"}\uFF09`);
    L.push("");
    L.push(`\u81EA\u52A8\u91C7\u6837\u9700\u8981\u5404 AI \u5F15\u64CE\u7684 API key\uFF08\u6309\u6B21\u8BA1\u8D39\uFF09\uFF0C\u4EE5\u4E0B\u4E3A\u624B\u52A8\u68C0\u67E5\u6D41\u7A0B\uFF1A`);
    L.push("");
    ex.aiPack.steps.forEach((s, i) => L.push(`${i + 1}. ${s}`));
    L.push("");
    L.push(`**\u5EFA\u8BAE\u67E5\u8BE2\u8BCD**`);
    L.push("");
    for (const q of ex.aiPack.queries) L.push(`- \u300C${q.text}\u300D`);
    L.push("");
    L.push(`**\u68C0\u67E5\u5F15\u64CE**\uFF1A${ex.aiPack.engines.map((e) => e.name).join("\u3001")}`);
    L.push("");
  }
  L.push(`## \u672C\u6B21\u68C0\u6D4B\u672A\u8986\u76D6\u7684\u8303\u56F4`);
  L.push("");
  const rd = ex.renderDiff;
  if (!rd || rd.verdict === "unknown" || rd.verdict === "render-breaks") {
    L.push(`- \u672A\u6267\u884C\u771F\u5B9E\u6D4F\u89C8\u5668\u6E32\u67D3\uFF1A\u6C99\u7BB1\u5BF9\u6BD4\u662F\u8FD1\u4F3C\u53E3\u5F84\uFF08CORS \u4F1A\u62E6\u622A\u90E8\u5206\u8BF7\u6C42\uFF09\uFF0C\u9700\u8981\u7CBE\u786E\u7ED3\u8BBA\u65F6\u8BF7\u7528\u771F\u5B9E\u6D4F\u89C8\u5668\u6216 headless \u5DE5\u5177\u590D\u6838\u3002`);
  } else {
    L.push(`- JS \u6E32\u67D3\u5BF9\u6BD4\u57FA\u4E8E\u6C99\u7BB1\u8FD1\u4F3C\u53E3\u5F84\uFF08\u89C1\u4E0A\u8282\uFF09\uFF0C\u4E0D\u7B49\u540C\u4E8E headless \u5B9E\u6D4B\u3002`);
  }
  if (!ex.psi) {
    L.push(`- \u672A\u83B7\u53D6 PageSpeed Insights / CrUX \u6570\u636E\uFF1A\u53EF\u5728\u9875\u9762\u4E2D\u624B\u52A8\u83B7\u53D6\uFF08\u65E0\u9700\u5BC6\u94A5\uFF09\u3002`);
  }
  L.push(`- Search Console / GA4 \u4E0D\u505A\u81EA\u52A8\u63A5\u5165\uFF08\u9700\u8981 OAuth \u8D26\u53F7\u4F53\u7CFB\u4E0E\u5BC6\u94A5\u5B58\u50A8\uFF09\uFF1AGSC \u6548\u679C\u6570\u636E\u652F\u6301\u624B\u52A8\u4E0A\u4F20 CSV \u5206\u6790${ex.gsc ? "\uFF08\u672C\u6B21\u5DF2\u4E0A\u4F20\uFF09" : ""}\u3002`);
  L.push(`- AI \u53EF\u89C1\u6027\u4E3A\u624B\u52A8\u68C0\u67E5\u5305${ex.aiPack ? "\uFF08\u672C\u6B21\u5DF2\u751F\u6210\uFF09" : ""}\uFF0C\u4E0D\u662F\u81EA\u52A8\u91C7\u6837\u7387\u3002`);
  if (ex.keys && ex.keys.analysis) {
    L.push(`- \u5173\u952E\u8BCD\u8986\u76D6\u4E3A\u300C\u53BB\u7A7A\u683C\u540E\u77ED\u8BED\u51FA\u73B0\u300D\u53E3\u5F84\uFF08\u5B50\u4E32\u5339\u914D\uFF09\uFF0C\u672A\u8986\u76D6\u7684\u8BCD\u4E0D\u4E00\u5B9A\u5FC5\u987B\u51FA\u73B0\u5728\u672C\u9875\u2014\u2014\u8BF7\u7ED3\u5408\u9875\u9762\u5B9A\u4F4D\u4EBA\u5DE5\u5224\u65AD\u3002`);
  } else {
    L.push(`- \u672A\u505A\u5173\u952E\u8BCD\u5E93\u8986\u76D6\u68C0\u6D4B\uFF1A\u53EF\u5728\u9875\u9762\u53F3\u680F\u4E0A\u4F20 Excel / CSV / HTML \u8BCD\u5E93\uFF08\u4EC5\u672C\u673A\u89E3\u6790\uFF09\u3002`);
  }
  if (!ex.multi) {
    L.push(`- \u4EC5\u68C0\u6D4B\u5F53\u524D\u5355\u9875\uFF1A\u672A\u505A\u7AD9\u5185\u591A\u9875\u626B\u63CF\uFF0C\u65E0\u6CD5\u5BF9\u6574\u7AD9\u7ED3\u6784\u4E0B\u7ED3\u8BBA\u3002`);
  } else {
    L.push(`- \u7AD9\u5185\u626B\u63CF\u4EC5\u8986\u76D6\u4E00\u7EA7\u5BFC\u822A\u6838\u5FC3\u9875\uFF08${ex.multi.matrix.length} \u9875\uFF09\uFF0C\u672A\u505A\u5168\u7AD9\u9012\u5F52\u722C\u53D6\uFF0C\u4E0D\u80FD\u5BF9\u6574\u7AD9\u7ED3\u6784\u4E0B\u7ED3\u8BBA\u3002`);
  }
  L.push("");
  L.push(`> \u62A5\u544A\u7531 SEO / GEO \u5B9E\u65F6\u8BCA\u65AD\u5DE5\u4F5C\u53F0\u751F\u6210\u3002\u6240\u6709\u300C\u5DF2\u8BC1\u5B9E\u300D\u7ED3\u8BBA\u5747\u57FA\u4E8E\u672C\u6B21\u91C7\u96C6\u5230\u7684\u5B9E\u9645\u54CD\u5E94\u5185\u5BB9\uFF0C\u89C4\u5219\u7248\u672C\u89C1\u4E0A\u65B9\u8BB0\u5F55\u3002`);
  L.push("");
  return L.join("\n");
}
__name(toMarkdown, "toMarkdown");
function toJson({ snapshot, issues, summary, diff, llm }) {
  const c = summary?.counts || {};
  const done = completedChecks(summary);
  const snippet = /* @__PURE__ */ __name((it) => evidenceSnippet(it, 500), "snippet");
  const nonPassing = (issues || []).filter((it) => it.severity !== "passed").map((it) => ({
    ruleId: it.ruleId || null,
    title: it.title,
    severity: it.severity,
    severityLabel: it.severityLabel || SEVERITY_LABELS[it.severity] || it.severity,
    category: it.category || null,
    categoryLabel: it.categoryLabel || null,
    confidence: it.confidence || null,
    confidenceLabel: it.confidence ? CONFIDENCE_LABELS[it.confidence] || it.confidence : null,
    evidence: snippet(it) || null,
    locator: it.locator || null,
    impact: it.impact || null,
    fix: it.fix || null,
    verify: it.verify || null
  }));
  const diffJson = diff && diff.counts ? {
    previousAt: diff.previousAt || null,
    currentAt: diff.currentAt || null,
    note: diff.note || null,
    counts: diff.counts,
    added: (diff.added || []).map((it) => ({ title: it.title, severityLabel: it.severityLabel, evidence: snippet(it) || null })),
    resolved: (diff.resolved || []).map((it) => ({ title: it.title, evidence: snippet(it) || null })),
    worsened: (diff.worsened || []).map((d) => ({
      title: d.after.title,
      from: d.from,
      to: d.to,
      previousEvidence: snippet(d.before) || null,
      currentEvidence: snippet(d.after) || null
    })),
    changed: (diff.changed || []).map((d) => ({
      title: d.after.title,
      from: d.from,
      to: d.to,
      previousEvidence: snippet(d.before) || null,
      currentEvidence: snippet(d.after) || null
    })),
    blocked: (diff.blocked || []).map((it) => ({ title: it.title }))
  } : null;
  return {
    reportVersion: 1,
    tool: "seo-geo-workbench",
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    scoringNote: "\u672C\u62A5\u544A\u662F\u6280\u672F\u5C31\u7EEA\u5EA6\u4E0E\u5185\u5BB9\u8D28\u91CF\u7684\u5206\u9879\u8BA1\u6570\uFF0C\u4E0D\u9884\u6D4B\u641C\u7D22\u6392\u540D\u3001\u6D41\u91CF\u6216 AI \u5F15\u7528\u7ED3\u679C\u3002",
    snapshot: {
      id: snapshot.id ?? null,
      url: snapshot.url,
      finalUrl: snapshot.finalUrl || null,
      device: snapshot.device || null,
      fetchedAt: snapshot.fetchedAt || null,
      statusCode: snapshot.statusCode ?? null,
      htmlBytes: snapshot.htmlBytes ?? null,
      ruleVersion: snapshot.ruleVersion || null
    },
    scope: {
      coverage: summary?.coverage || null,
      verification: summary?.verification ? { pageComplete: !!summary.verification.pageComplete, completedChecks: done } : { pageComplete: null, completedChecks: done },
      note: summary?.note || null
    },
    counts: c,
    headline: summary?.headline || null,
    issues: nonPassing,
    diff: diffJson,
    ai: llm && llm.ok && llm.data ? {
      provider: llm.data.provider || null,
      model: llm.data.model || null,
      promptVersion: llm.data.promptVersion || null,
      summary: llm.data.summary || null,
      priority: llm.data.priority || [],
      items: (llm.data.items || []).map((it) => ({ title: it.title, quote: it.quote, reason: it.reason || null, suggestion: it.suggestion || null })),
      needs: llm.data.needs || []
    } : null
  };
}
__name(toJson, "toJson");

// src/mcp.js
var SUPPORTED_PROTOCOLS = /* @__PURE__ */ new Set(["2025-03-26", "2025-06-18"]);
var LATEST_PROTOCOL = "2025-06-18";
var CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, mcp-session-id, mcp-protocol-version",
  "access-control-expose-headers": "mcp-session-id",
  "access-control-max-age": "86400"
};
var TOOLS = [
  {
    name: "check_page",
    title: "\u9875\u9762\u8BBF\u95EE\u4F53\u68C0",
    description: "\u5B9E\u9645\u8BBF\u95EE\u4E00\u4E2A\u7F51\u9875\uFF08\u8DDF\u968F\u91CD\u5B9A\u5411\u3001\u9650\u5236 2MB\uFF09\uFF0C\u8FD4\u56DE\u72B6\u6001\u7801\u3001\u6700\u7EC8\u5730\u5740\u3001\u91CD\u5B9A\u5411\u94FE\u3001\u5173\u952E\u54CD\u5E94\u5934\uFF08CSP / X-Frame-Options \u7B49\uFF09\u4E0E\u8017\u65F6\u3002\u53EA\u505A\u8BBF\u95EE\u5C42\u68C0\u67E5\uFF0C\u4E0D\u89E3\u6790\u6B63\u6587\u5185\u5BB9\u3002",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "\u8981\u68C0\u67E5\u7684\u9875\u9762\u5730\u5740\uFF0C\u4F8B\u5982 example.com/product\uFF08\u81EA\u52A8\u8865\u5168\u534F\u8BAE\uFF09" }
      },
      required: ["url"]
    }
  },
  {
    name: "check_site_files",
    title: "\u7AD9\u70B9\u6587\u4EF6\u68C0\u67E5",
    description: "\u68C0\u67E5 robots.txt\u3001sitemap \u4E0E llms.txt\uFF1A\u662F\u5426\u5B58\u5728\u3001\u72B6\u6001\u7801\u3001robots \u5185\u58F0\u660E\u7684 sitemap\u3001sitemap \u4E2D\u7684 URL \u6E05\u5355\u3002\u7528\u4E8E\u5224\u65AD\u722C\u866B\u4E0E AI \u5F15\u64CE\u80FD\u5426\u6B63\u5E38\u53D1\u73B0\u7AD9\u70B9\u5185\u5BB9\u3002",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "\u7AD9\u70B9\u4EFB\u610F\u9875\u9762\u5730\u5740\uFF0C\u53D6\u5176 origin \u68C0\u67E5\u7AD9\u70B9\u6587\u4EF6" }
      },
      required: ["url"]
    }
  },
  {
    name: "check_urls",
    title: "\u6279\u91CF\u94FE\u63A5\u63A2\u6D4B",
    description: "\u6279\u91CF\u63A2\u6D4B\u4E00\u7EC4 URL \u7684\u53EF\u8FBE\u6027\uFF08\u72B6\u6001\u7801\u3001\u6700\u7EC8\u843D\u5730\u5730\u5740\u3001\u91CD\u5B9A\u5411\u94FE\uFF09\uFF0C\u6700\u591A 20 \u4E2A\u3002\u9002\u5408\u68C0\u67E5\u6B7B\u94FE\u3001canonical \u76EE\u6807\u53EF\u8FBE\u6027\u7B49\u3002",
    inputSchema: {
      type: "object",
      properties: {
        urls: { type: "array", items: { type: "string" }, description: "\u8981\u63A2\u6D4B\u7684 URL \u5217\u8868\uFF08\u6700\u591A 20 \u4E2A\uFF09" },
        method: { type: "string", enum: ["GET", "HEAD"], description: "\u8BF7\u6C42\u65B9\u6CD5\uFF0C\u9ED8\u8BA4 GET" }
      },
      required: ["urls"]
    }
  },
  {
    name: "history",
    title: "\u67E5\u8BE2\u68C0\u6D4B\u5386\u53F2",
    description: "\u67E5\u8BE2\u5386\u53F2\u68C0\u6D4B\u5FEB\u7167\u5217\u8868\uFF08\u65F6\u95F4\u3001\u72B6\u6001\u7801\u3001\u95EE\u9898\u8BA1\u6570\uFF09\u3002\u53EF\u6309 URL \u8FC7\u6EE4\u3002\u62FF\u5230\u5FEB\u7167 id \u540E\u53EF\u7528 get_snapshot \u5DE5\u5177\u8BFB\u53D6\u5B8C\u6574\u62A5\u544A\u3002",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "\uFF08\u53EF\u9009\uFF09\u53EA\u8FD4\u56DE\u8BE5 URL \u7684\u68C0\u6D4B\u8BB0\u5F55" },
        limit: { type: "number", description: "\uFF08\u53EF\u9009\uFF09\u8FD4\u56DE\u6761\u6570\u4E0A\u9650\uFF0C\u9ED8\u8BA4 40\uFF0C\u6700\u5927 200" }
      },
      required: []
    }
  },
  {
    name: "get_snapshot",
    title: "\u8BFB\u53D6\u68C0\u6D4B\u62A5\u544A",
    description: "\u6309 id \u8BFB\u53D6\u4E00\u6B21\u5B8C\u6574\u68C0\u6D4B\u7684\u62A5\u544A\uFF1A\u95EE\u9898\u6E05\u5355\uFF08\u542B\u4E25\u91CD\u5EA6\u3001\u8BC1\u636E\u3001\u4FEE\u590D\u5EFA\u8BAE\uFF09\u3001\u8986\u76D6\u8303\u56F4\u3001\u4EE5\u53CA\u4E0E\u4E0A\u4E00\u6B21\u68C0\u6D4B\u7684\u5DEE\u5F02\u3002",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "\u5FEB\u7167 id\uFF0C\u6765\u81EA history \u5DE5\u5177\u7684\u8FD4\u56DE" }
      },
      required: ["id"]
    }
  }
];
var TOOL_EXEC = {
  check_page: toolCheckPage,
  check_site_files: toolCheckSite,
  check_urls: toolCheckUrls,
  history: toolHistory,
  get_snapshot: toolGetSnapshot
};
var HEADERS_KEEP = [
  "content-security-policy",
  "content-encoding",
  "content-type",
  "server",
  "x-frame-options",
  "x-robots-tag"
];
async function toolCheckPage(args, env2, api) {
  const target = String(args.url || "").trim();
  if (!target) throw new Error("\u7F3A\u5C11 url \u53C2\u6570\u3002");
  const u = new URL("https://mcp.internal/api/page");
  u.searchParams.set("url", target);
  const res = await api.checkPage(u);
  let meta = {};
  const raw = res.headers.get("x-sgw-meta");
  if (raw) {
    try {
      meta = JSON.parse(decodeB64url(raw));
    } catch {
    }
  }
  try {
    await res.body?.cancel();
  } catch {
  }
  const headers = {};
  for (const k of HEADERS_KEEP) {
    if (meta.headers && meta.headers[k] != null) headers[k] = meta.headers[k];
  }
  return {
    tool: "check_page",
    url: target,
    ok: !meta.error,
    error: meta.error || null,
    requestedUrl: meta.requestedUrl || null,
    finalUrl: meta.finalUrl || null,
    status: meta.status ?? null,
    statusText: meta.statusText || null,
    contentType: meta.contentType || null,
    isHtml: meta.isHtml ?? null,
    bytes: meta.bytes ?? null,
    truncated: meta.truncated ?? null,
    note: meta.note || null,
    redirects: meta.redirects || [],
    timings: meta.timings || null,
    headers,
    fetchedAt: meta.fetchedAt || null
  };
}
__name(toolCheckPage, "toolCheckPage");
async function toolCheckSite(args, env2, api) {
  const target = String(args.url || "").trim();
  if (!target) throw new Error("\u7F3A\u5C11 url \u53C2\u6570\u3002");
  const u = new URL("https://mcp.internal/api/site");
  u.searchParams.set("url", target);
  const res = await api.checkSite(u);
  const data = await res.json();
  if (data.robots && typeof data.robots.body === "string" && data.robots.body.length > 4e3) {
    data.robots.body = data.robots.body.slice(0, 4e3);
    data.robots.bodyTruncated = true;
  }
  data.tool = "check_site_files";
  return data;
}
__name(toolCheckSite, "toolCheckSite");
async function toolCheckUrls(args, env2, api) {
  const urls = Array.isArray(args.urls) ? args.urls.filter((u) => typeof u === "string" && u.trim()) : [];
  if (!urls.length) throw new Error("urls \u5FC5\u987B\u662F\u975E\u7A7A\u5B57\u7B26\u4E32\u6570\u7EC4\u3002");
  if (urls.length > 20) throw new Error("\u5355\u6B21\u6700\u591A\u63A2\u6D4B 20 \u4E2A URL\uFF0C\u8BF7\u5206\u6279\u8C03\u7528\u3002");
  const res = await api.checkUrls({ urls, method: args.method === "HEAD" ? "HEAD" : "GET" });
  const data = await res.json();
  return { tool: "check_urls", results: data.results || {} };
}
__name(toolCheckUrls, "toolCheckUrls");
async function toolHistory(args, env2, api) {
  const u = new URL("https://mcp.internal/api/history");
  if (args.url) u.searchParams.set("url", String(args.url));
  if (args.limit != null) u.searchParams.set("limit", String(Math.max(1, Math.min(Number(args.limit) || 40, 200))));
  const res = await api.history(u);
  const data = await res.json();
  return { tool: "history", items: data.items || [], note: data.note || null };
}
__name(toolHistory, "toolHistory");
async function toolGetSnapshot(args, env2, api) {
  const id = String(args.id || "").trim();
  if (!id) throw new Error("\u7F3A\u5C11 id \u53C2\u6570\u3002");
  const res = await api.getSnapshot(id);
  const data = await res.json();
  if (res.status === 404) throw new Error(data?.error?.message || "\u627E\u4E0D\u5230\u8BE5\u5FEB\u7167\u3002");
  data.tool = "get_snapshot";
  return data;
}
__name(toolGetSnapshot, "toolGetSnapshot");
function jsonRpc(id, result) {
  return { jsonrpc: "2.0", id, result };
}
__name(jsonRpc, "jsonRpc");
function jsonRpcError(id, code, message) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}
__name(jsonRpcError, "jsonRpcError");
function rpcResponse(payload, status) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}
__name(rpcResponse, "rpcResponse");
async function handleMcp(request, env2, api) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method === "GET") {
    return rpcResponse(
      { jsonrpc: "2.0", error: { code: -32e3, message: "Method Not Allowed. \u8BF7\u7528 POST \u53D1\u9001 JSON-RPC \u6D88\u606F\u3002" } },
      405
    );
  }
  if (request.method !== "POST") {
    return rpcResponse(
      { jsonrpc: "2.0", error: { code: -32e3, message: "Method Not Allowed." } },
      405
    );
  }
  if (authEnabled(env2)) {
    const m = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") || "");
    const ok = m ? await checkPasscode(env2, m[1].trim()) : false;
    if (!ok) {
      return new Response(
        JSON.stringify({ error: "unauthorized", message: "\u7F3A\u5C11\u6216\u9519\u8BEF\u7684 Bearer token\uFF08\u4F7F\u7528\u4E0E\u7F51\u9875\u767B\u5F55\u76F8\u540C\u7684\u8BBF\u95EE\u53E3\u4EE4\uFF09\u3002" }),
        {
          status: 401,
          headers: { ...CORS_HEADERS, "content-type": "application/json; charset=utf-8", "www-authenticate": "Bearer" }
        }
      );
    }
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return rpcResponse(jsonRpcError(null, -32700, "Parse error"), 400);
  }
  const isBatch = Array.isArray(body);
  const messages = isBatch ? body : [body];
  const replies = [];
  let hasRequest = false;
  for (const msg of messages) {
    if (!msg || typeof msg !== "object" || typeof msg.method !== "string") continue;
    if (msg.id === void 0 || msg.id === null) continue;
    hasRequest = true;
    replies.push(await dispatch(msg, env2, api));
  }
  if (!hasRequest) return new Response(null, { status: 202, headers: CORS_HEADERS });
  return rpcResponse(isBatch ? replies : replies[0], 200);
}
__name(handleMcp, "handleMcp");
async function dispatch(msg, env2, api) {
  const { method, params = {}, id } = msg;
  try {
    switch (method) {
      case "initialize":
        return jsonRpc(id, {
          protocolVersion: SUPPORTED_PROTOCOLS.has(params.protocolVersion) ? params.protocolVersion : LATEST_PROTOCOL,
          capabilities: { tools: {} },
          serverInfo: {
            name: "seo-geo-workbench",
            title: "SEO / GEO \u5B9E\u65F6\u8BCA\u65AD\u5DE5\u4F5C\u53F0",
            version: String(env2 && env2.APP_VERSION || "1.0.0")
          }
        });
      case "ping":
        return jsonRpc(id, {});
      case "tools/list":
        return jsonRpc(id, { tools: TOOLS });
      case "tools/call": {
        const name = String(params && params.name || "");
        const fn = TOOL_EXEC[name];
        if (!fn) return jsonRpcError(id, -32602, `\u672A\u77E5\u5DE5\u5177\uFF1A${name}`);
        try {
          const out = await fn(params && params.arguments || {}, env2, api);
          return jsonRpc(id, { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] });
        } catch (err) {
          return jsonRpc(id, {
            content: [{ type: "text", text: String(err && err.message || err) }],
            isError: true
          });
        }
      }
      default:
        return jsonRpcError(id, -32601, `\u672A\u77E5\u65B9\u6CD5\uFF1A${method}`);
    }
  } catch (err) {
    return jsonRpcError(id, -32603, String(err && err.message || err));
  }
}
__name(dispatch, "dispatch");
function decodeB64url(s) {
  let t = String(s).replace(/-/g, "+").replace(/_/g, "/");
  while (t.length % 4) t += "=";
  const bin = atob(t);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
__name(decodeB64url, "decodeB64url");

// src/index.js
var API_PREFIX = "/api/";
function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    status: init.status || 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...init.headers || {}
    }
  });
}
__name(json, "json");
function b64encodeJson(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let s = "";
  const CHUNK = 8192;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(b64encodeJson, "b64encodeJson");
function sanitizeHeaders(headers) {
  const out = {};
  const SKIP = /* @__PURE__ */ new Set(["set-cookie", "set-cookie2", "content-encoding", "transfer-encoding", "connection"]);
  for (const [k, v] of Object.entries(headers || {})) {
    if (SKIP.has(k)) continue;
    out[k] = String(v).slice(0, 2e3);
  }
  return out;
}
__name(sanitizeHeaders, "sanitizeHeaders");
function newId() {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  const stamp = Date.now().toString(36);
  const rand = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 10);
  return `snap_${stamp}_${rand}`;
}
__name(newId, "newId");
var index_default = {
  async fetch(request, env2, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/mcp") {
      try {
        return await handleMcp(request, env2, {
          checkPage: /* @__PURE__ */ __name((u) => handlePage(u, env2), "checkPage"),
          checkSite: /* @__PURE__ */ __name((u) => handleSite(u, env2), "checkSite"),
          checkUrls: /* @__PURE__ */ __name((payload) => handleCheckUrls(new Request("https://mcp.internal/api/check-urls", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload)
          }), env2), "checkUrls"),
          history: /* @__PURE__ */ __name((u) => handleHistory(u, env2), "history"),
          getSnapshot: /* @__PURE__ */ __name((id) => handleGetSnapshot(id, env2), "getSnapshot")
        });
      } catch (err) {
        const message = String(err && err.message || err);
        return json({ error: { stage: "mcp", message } }, { status: 500 });
      }
    }
    if (!url.pathname.startsWith(API_PREFIX)) {
      if (env2.ASSETS) return env2.ASSETS.fetch(request);
      return new Response("Not found", { status: 404 });
    }
    try {
      return await route(request, env2, url);
    } catch (err) {
      const message = String(err && err.message || err);
      return json({ error: { stage: "worker", message } }, { status: 500 });
    }
  }
};
async function route(request, env2, url) {
  const path = url.pathname.slice(API_PREFIX.length);
  const method = request.method.toUpperCase();
  if (path === "config" && method === "GET") {
    return json({
      appName: env2.APP_NAME || "SEO / GEO \u5B9E\u65F6\u8BCA\u65AD\u5DE5\u4F5C\u53F0",
      appVersion: env2.APP_VERSION || "1.0.0",
      ruleVersion: env2.RULE_VERSION || null,
      authEnabled: authEnabled(env2),
      llm: {
        configured: llmConfigured(env2),
        provider: env2.LLM_PROVIDER || null,
        model: llmConfigured(env2) ? env2.LLM_MODEL || null : null
      },
      limits: {
        maxHtmlBytes: Number(env2.MAX_HTML_BYTES || 2e6),
        maxRedirects: Number(env2.MAX_REDIRECTS || 10),
        fetchTimeoutMs: Number(env2.FETCH_TIMEOUT_MS || 15e3)
      },
      // 明确告知前端：解析与规则执行在浏览器完成，原因写在架构文档里
      analysisRuntime: "browser",
      analysisRuntimeReason: "Workers \u514D\u8D39\u5957\u9910 CPU \u4E0A\u9650 10ms\uFF0C\u65E0\u6CD5\u5728\u670D\u52A1\u7AEF\u89E3\u6790 DOM\uFF1B\u6D4F\u89C8\u5668\u4FA7\u65E0\u6B64\u9650\u5236\u3002"
    });
  }
  if (path === "login" && method === "POST") {
    if (!authEnabled(env2)) return json({ ok: true, authEnabled: false });
    const secretErr = sessionSecretMissing(env2);
    if (secretErr) return json({ ok: false, message: secretErr }, { status: 500 });
    let body = {};
    try {
      body = await request.json();
    } catch {
    }
    let identity = null;
    if (String(body.username || "").trim()) {
      identity = await checkUserCredentials(env2, body.username, body.password || body.passcode);
    } else if (await checkPasscode(env2, body.passcode || body.password)) {
      identity = { username: "admin", role: "admin" };
    }
    if (!identity) {
      return json({ ok: false, message: "\u8D26\u53F7\u6216\u5BC6\u7801\u4E0D\u6B63\u786E\u3002" }, { status: 401 });
    }
    const token = await createSession(env2, identity);
    return json({ ok: true, user: identity }, { headers: { "set-cookie": setCookieHeader(token) } });
  }
  if (path === "logout" && method === "POST") {
    return json({ ok: true }, { headers: { "set-cookie": clearCookieHeader() } });
  }
  if (!await isAuthed(request, env2)) {
    return json({ error: { stage: "auth", message: "\u9700\u8981\u5148\u8F93\u5165\u8BBF\u95EE\u53E3\u4EE4\u3002" } }, { status: 401 });
  }
  const session = await getSession(request, env2);
  if (path === "session" && method === "GET") {
    return json({ ok: true, user: session });
  }
  if (path === "admin/users" && method === "GET") {
    if (!session || session.role !== "admin") return json({ error: { stage: "auth", message: "\u4EC5\u7BA1\u7406\u5458\u53EF\u8BBF\u95EE\u3002" } }, { status: 403 });
    await ensureUsersTable(env2);
    const result = await env2.DB.prepare("SELECT id, username, role, active, created_at, updated_at FROM users ORDER BY id DESC").all();
    return json({ ok: true, users: result.results || [] });
  }
  if (path === "admin/users" && method === "POST") {
    if (!session || session.role !== "admin") return json({ error: { stage: "auth", message: "\u4EC5\u7BA1\u7406\u5458\u53EF\u8BBF\u95EE\u3002" } }, { status: 403 });
    let body = {};
    try { body = await request.json(); } catch {}
    let credentials;
    try { credentials = validateCredentials(body.username, body.password); } catch (error) {
      return json({ ok: false, message: error.message }, { status: 400 });
    }
    await ensureUsersTable(env2);
    const salt = randomSalt();
    const passwordHash = await hashPassword(credentials.password, salt);
    try {
      const result = await env2.DB.prepare("INSERT INTO users (username, password_hash, password_salt, role) VALUES (?1, ?2, ?3, 'member')").bind(credentials.username, passwordHash, salt).run();
      return json({ ok: true, user: { id: result.meta && result.meta.last_row_id, username: credentials.username, role: "member", active: 1 } }, { status: 201 });
    } catch (error) {
      if (/unique/i.test(String(error && error.message || error))) return json({ ok: false, message: "\u8BE5\u8D26\u53F7\u5DF2\u5B58\u5728\u3002" }, { status: 409 });
      throw error;
    }
  }
  const passwordMatch = /^admin\/users\/(\d+)\/password$/.exec(path);
  if (passwordMatch && method === "PATCH") {
    if (!session || session.role !== "admin") return json({ error: { stage: "auth", message: "\u4EC5\u7BA1\u7406\u5458\u53EF\u8BBF\u95EE\u3002" } }, { status: 403 });
    let body = {};
    try { body = await request.json(); } catch {}
    const password = String(body.password || "");
    if (password.length < 8 || password.length > 128) return json({ ok: false, message: "\u5BC6\u7801\u957F\u5EA6\u9700\u4E3A 8\u2013128 \u4F4D\u3002" }, { status: 400 });
    await ensureUsersTable(env2);
    const salt = randomSalt();
    const passwordHash = await hashPassword(password, salt);
    const result = await env2.DB.prepare("UPDATE users SET password_hash = ?1, password_salt = ?2, updated_at = CURRENT_TIMESTAMP WHERE id = ?3").bind(passwordHash, salt, Number(passwordMatch[1])).run();
    if (!result.meta || result.meta.changes !== 1) return json({ ok: false, message: "\u8D26\u53F7\u4E0D\u5B58\u5728\u3002" }, { status: 404 });
    return json({ ok: true });
  }
  if (path === "page" && method === "GET") {
    return handlePage(url, env2);
  }
  if (path === "site" && method === "GET") {
    return handleSite(url, env2);
  }
  if (path === "check-urls" && method === "POST") {
    return handleCheckUrls(request, env2);
  }
  if (path === "snapshots" && method === "POST") {
    return handleSaveSnapshot(request, env2);
  }
  if (path === "history" && method === "GET") {
    return handleHistory(url, env2);
  }
  if (path === "psi" && method === "GET") {
    return handlePsi(url, env2);
  }
  if (path === "backlinks" && method === "GET") {
    return handleBacklinks(url, env2);
  }
  if (path === "llm" && method === "POST") {
    return handleLlm(request, env2);
  }
  const snapshotMatch = /^snapshot\/([A-Za-z0-9_-]+)$/.exec(path);
  if (snapshotMatch) {
    if (method === "GET") return handleGetSnapshot(snapshotMatch[1], env2);
    if (method === "DELETE") return handleDeleteSnapshot(snapshotMatch[1], env2);
  }
  const exportMatch = /^export\/([A-Za-z0-9_-]+)\.(md|json)$/.exec(path);
  if (exportMatch && method === "GET") {
    return handleExport(exportMatch[1], env2, exportMatch[2]);
  }
  return json({ error: { stage: "route", message: `\u672A\u77E5\u63A5\u53E3\uFF1A${path}` } }, { status: 404 });
}
__name(route, "route");
async function handlePage(url, env2) {
  const target = url.searchParams.get("url");
  const timeoutMs = Number(env2.FETCH_TIMEOUT_MS || 15e3);
  const maxRedirects = Number(env2.MAX_REDIRECTS || 10);
  const maxBytes = Number(env2.MAX_HTML_BYTES || 2e6);
  let normalized;
  try {
    normalized = normalizeInputUrl(target);
  } catch (err) {
    const message = err instanceof FetchFailure ? err.message : String(err.message || err);
    return new Response("", {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "x-sgw-meta": b64encodeJson({ error: { stage: "blocked", message } }),
        "cache-control": "no-store"
      }
    });
  }
  const started = Date.now();
  const redirects = [];
  let current = normalized;
  let response = null;
  let method = "GET";
  const userAgent = url.searchParams.get("device") === "mobile"
    ? "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36"
    : "Mozilla/5.0 (compatible; SEOGEOWorkbench/1.0; +diagnostic-tool)";
  for (let hop = 0; hop <= maxRedirects; hop++) {
    let res;
    try {
      res = await fetch(current.toString(), {
        method,
        redirect: "manual",
        headers: {
          "user-agent": userAgent,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
          "cache-control": "no-cache"
        },
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (err) {
      const name = err && err.name ? err.name : "";
      const stage = name === "TimeoutError" || name === "AbortError" ? "timeout" : "connect";
      const message = stage === "timeout" ? `\u5728 ${timeoutMs} ms \u5185\u672A\u5B8C\u6210\u8BBF\u95EE\uFF08\u7B2C ${hop + 1} \u8DF3\uFF09\u3002` : `\u65E0\u6CD5\u8FDE\u63A5\u5230 ${current.host}\uFF1A${String(err && err.message || "\u7F51\u7EDC\u9519\u8BEF")}`;
      return new Response("", {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "x-sgw-meta": b64encodeJson({
            error: { stage, message, url: current.toString() },
            requestedUrl: normalized.toString(),
            redirects,
            timings: { totalMs: Date.now() - started }
          }),
          "cache-control": "no-store"
        }
      });
    }
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      let nextUrl;
      try {
        nextUrl = new URL(location, current);
      } catch {
        return new Response("", {
          status: 200,
          headers: {
            "x-sgw-meta": b64encodeJson({ error: { stage: "http", message: `\u91CD\u5B9A\u5411\u76EE\u6807\u65E0\u6CD5\u89E3\u6790\uFF1A${location}` }, requestedUrl: normalized.toString(), redirects }),
            "cache-control": "no-store"
          }
        });
      }
      try {
        normalizeInputUrl(nextUrl.toString());
      } catch (err) {
        return new Response("", {
          status: 200,
          headers: {
            "x-sgw-meta": b64encodeJson({ error: { stage: "blocked", message: `\u91CD\u5B9A\u5411\u6307\u5411\u88AB\u7981\u6B62\u7684\u5730\u5740\uFF1A${nextUrl.host}` }, requestedUrl: normalized.toString(), redirects }),
            "cache-control": "no-store"
          }
        });
      }
      redirects.push({ from: current.toString(), to: nextUrl.toString(), status: res.status, location });
      current = nextUrl;
      if (res.status !== 307 && res.status !== 308) method = "GET";
      continue;
    }
    response = res;
    break;
  }
  if (!response) {
    return new Response("", {
      status: 200,
      headers: {
        "x-sgw-meta": b64encodeJson({
          error: { stage: "http", message: `\u91CD\u5B9A\u5411\u6B21\u6570\u8D85\u8FC7\u4E0A\u9650\uFF08${maxRedirects} \u6B21\uFF09\uFF0C\u53EF\u80FD\u5B58\u5728\u91CD\u5B9A\u5411\u5FAA\u73AF\u3002` },
          requestedUrl: normalized.toString(),
          redirects
        }),
        "cache-control": "no-store"
      }
    });
  }
  const headers = {};
  for (const [k, v] of response.headers.entries()) {
    const key = k.toLowerCase();
    headers[key] = headers[key] ? `${headers[key]}, ${v}` : v;
  }
  const contentType = headers["content-type"] || "";
  const isHtml = !contentType || /text\/html|application\/xhtml|application\/xml|text\/plain|application\/json|text\/xml/i.test(contentType);
  const elapsed = Date.now() - started;
  const meta = {
    requestedUrl: normalized.toString(),
    finalUrl: current.toString(),
    redirects,
    status: response.status,
    statusText: response.statusText,
    headers: sanitizeHeaders(headers),
    contentType,
    isHtml,
    truncated: false,
    bytes: Number(headers["content-length"] || 0) || null,
    userAgent,
    fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
    timings: { requestMs: elapsed, totalMs: elapsed },
    maxBytes
  };
  if (!isHtml) {
    try {
      await response.body?.cancel();
    } catch {
    }
    meta.note = `\u8FD4\u56DE\u7684 Content-Type \u4E3A ${contentType || "\u672A\u77E5"}\uFF0C\u4E0D\u662F HTML\uFF0C\u56E0\u6B64\u672C\u5DE5\u5177\u4E0D\u89E3\u6790\u6B63\u6587\u3002`;
    return new Response("", {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "x-sgw-meta": b64encodeJson(meta),
        "cache-control": "no-store"
      }
    });
  }
  let seen = 0;
  let truncated = false;
  const limiter = new TransformStream({
    transform(chunk, controller) {
      seen += chunk.byteLength;
      if (seen > maxBytes) {
        const keep = chunk.byteLength - (seen - maxBytes);
        if (keep > 0) controller.enqueue(chunk.subarray(0, keep));
        truncated = true;
        controller.terminate();
        return;
      }
      controller.enqueue(chunk);
    }
  });
  const body = response.body ? response.body.pipeThrough(limiter) : new Uint8Array(0);
  meta.truncated = null;
  meta.bytes = null;
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "x-sgw-meta": b64encodeJson(meta),
      "cache-control": "no-store",
      "x-sgw-max-bytes": String(maxBytes)
    }
  });
}
__name(handlePage, "handlePage");
async function handleSite(url, env2) {
  const target = url.searchParams.get("url");
  let finalUrl;
  try {
    finalUrl = normalizeInputUrl(target).toString();
  } catch (err) {
    return json({ error: { stage: "blocked", message: err instanceof FetchFailure ? err.message : String(err.message || err) } });
  }
  const site = await fetchSiteFiles(finalUrl, {
    timeoutMs: Math.min(8e3, Number(env2.FETCH_TIMEOUT_MS || 15e3))
  });
  return json({
    origin: site.origin,
    robots: {
      ok: site.robots.ok,
      status: site.robots.status,
      exists: site.robots.exists,
      bytes: site.robots.bytes,
      // 只回传匹配所需的内容，避免把大文件塞进响应体
      body: (site.robots.body || "").slice(0, 1e5),
      declaredSitemaps: site.robots.declaredSitemaps,
      error: site.robots.error
    },
    sitemap: { sitemaps: site.sitemap.sitemaps },
    llmsTxt: site.llmsTxt,
    errors: site.errors
  });
}
__name(handleSite, "handleSite");
async function handleCheckUrls(request, env2) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: { stage: "input", message: "\u8BF7\u6C42\u4F53\u4E0D\u662F\u5408\u6CD5 JSON\u3002" } }, { status: 400 });
  }
  const urls = Array.isArray(body.urls) ? body.urls.filter((u) => typeof u === "string" && u).slice(0, 20) : [];
  if (!urls.length) return json({ results: {} });
  const results = {};
  await Promise.all(urls.map(async (u) => {
    const res = await fetchSide(u, { method: body.method === "HEAD" ? "HEAD" : "GET", timeoutMs: 8e3, maxBytes: 3e3, accept: "*/*" });
    results[u] = res.ok ? {
      ok: true,
      status: res.status,
      // 审查 P2-13：fetchSide 现在手动逐跳跟随，url/finalUrl 是真实落地地址。
      // canonical.target-redirect 检查据此才能发现「canonical 目标自身重定向」。
      finalUrl: res.url,
      redirects: res.redirects || [],
      contentType: res.contentType
    } : { ok: false, error: res.error || "\u8BF7\u6C42\u5931\u8D25" };
  }));
  return json({ results });
}
__name(handleCheckUrls, "handleCheckUrls");
async function handleSaveSnapshot(request, env2) {
  if (!env2.DB) return json({ error: { stage: "db", message: "\u672A\u7ED1\u5B9A D1 \u6570\u636E\u5E93\uFF0C\u672C\u6B21\u7ED3\u679C\u4E0D\u4F1A\u4FDD\u5B58\u5230\u5386\u53F2\u8BB0\u5F55\u3002" } }, { status: 503 });
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: { stage: "input", message: "\u8BF7\u6C42\u4F53\u4E0D\u662F\u5408\u6CD5 JSON\u3002" } }, { status: 400 });
  }
  const id = body.id || newId();
  const issues = Array.isArray(body.issues) ? body.issues : [];
  const summary = body.summary || {};
  const facts = body.facts || {};
  const row = {
    id,
    url: String(body.url || "").slice(0, 2048),
    final_url: String(body.finalUrl || "").slice(0, 2048),
    device: body.device === "mobile" ? "mobile" : "desktop",
    status_code: Number.isFinite(body.statusCode) ? body.statusCode : null,
    fetched_at: body.fetchedAt || (/* @__PURE__ */ new Date()).toISOString(),
    elapsed_ms: Number.isFinite(body.elapsedMs) ? body.elapsedMs : null,
    first_result_ms: Number.isFinite(body.firstResultMs) ? body.firstResultMs : null,
    title: String(body.title || "").slice(0, 1e3),
    html_bytes: Number.isFinite(body.htmlBytes) ? body.htmlBytes : null,
    render_mode: String(body.renderMode || "").slice(0, 40),
    rule_version: String(body.ruleVersion || "").slice(0, 40),
    app_version: String(body.appVersion || "").slice(0, 40),
    summary_json: JSON.stringify(summary),
    issues_json: JSON.stringify(issues),
    facts_json: JSON.stringify(facts).slice(0, 2e5),
    note: String(body.note || "").slice(0, 1e3)
  };
  await env2.DB.prepare(`
    INSERT INTO snapshots (id, url, final_url, device, status_code, fetched_at, elapsed_ms,
      first_result_ms, title, html_bytes, render_mode, rule_version, app_version,
      summary_json, issues_json, facts_json, note)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
  `).bind(
    row.id,
    row.url,
    row.final_url,
    row.device,
    row.status_code,
    row.fetched_at,
    row.elapsed_ms,
    row.first_result_ms,
    row.title,
    row.html_bytes,
    row.render_mode,
    row.rule_version,
    row.app_version,
    row.summary_json,
    row.issues_json,
    row.facts_json,
    row.note
  ).run();
  const stmts = issues.slice(0, 400).map((it) => env2.DB.prepare(
    `INSERT OR REPLACE INTO snapshot_issues (snapshot_id, issue_key, rule_id, category, severity, confidence, title)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
  ).bind(row.id, String(it.issueKey || it.ruleId), String(it.ruleId || ""), String(it.category || ""), String(it.severity || ""), String(it.confidence || ""), String(it.title || "").slice(0, 300)));
  if (stmts.length) {
    try {
      await env2.DB.batch(stmts);
    } catch {
    }
  }
  try {
    await env2.DB.batch([
      env2.DB.prepare(`DELETE FROM snapshots WHERE id IN (
        SELECT id FROM snapshots ORDER BY fetched_at DESC LIMIT -1 OFFSET 200
      )`),
      env2.DB.prepare(`DELETE FROM snapshot_issues WHERE NOT EXISTS (
        SELECT 1 FROM snapshots WHERE snapshots.id = snapshot_issues.snapshot_id
      )`)
    ]);
  } catch {
  }
  return json({ ok: true, id });
}
__name(handleSaveSnapshot, "handleSaveSnapshot");
async function handleHistory(url, env2) {
  if (!env2.DB) return json({ items: [], note: "\u672A\u7ED1\u5B9A D1\uFF0C\u5386\u53F2\u8BB0\u5F55\u4E0D\u53EF\u7528\u3002" });
  const limit = Math.min(Number(url.searchParams.get("limit") || 40), 200);
  const target = url.searchParams.get("url");
  const stmt = target ? env2.DB.prepare(`SELECT id, url, final_url, device, status_code, fetched_at, elapsed_ms, title, html_bytes, rule_version, summary_json FROM snapshots WHERE final_url = ?1 OR url = ?1 ORDER BY fetched_at DESC LIMIT ?2`).bind(target, limit) : env2.DB.prepare(`SELECT id, url, final_url, device, status_code, fetched_at, elapsed_ms, title, html_bytes, rule_version, summary_json FROM snapshots ORDER BY fetched_at DESC LIMIT ?1`).bind(limit);
  const { results } = await stmt.all();
  return json({
    items: (results || []).map((r) => ({
      id: r.id,
      url: r.url,
      finalUrl: r.final_url,
      device: r.device,
      statusCode: r.status_code,
      fetchedAt: r.fetched_at,
      elapsedMs: r.elapsed_ms,
      title: r.title,
      htmlBytes: r.html_bytes,
      ruleVersion: r.rule_version,
      counts: (() => {
        try {
          return JSON.parse(r.summary_json || "{}").counts || null;
        } catch {
          return null;
        }
      })()
    }))
  });
}
__name(handleHistory, "handleHistory");
function snapshotDiff(row, previous, currentIssues, summary) {
  let previousIssues = [];
  try {
    previousIssues = JSON.parse(previous.issues_json || "[]");
  } catch {
  }
  const compatible = !!row.rule_version && row.rule_version === previous.rule_version && !!row.device && row.device === previous.device;
  const options = comparisonOptions(summary?.verification);
  const diff = diffIssues(previousIssues, currentIssues, compatible ? options : { ...options, collectFailed: true, ruleCoverage: /* @__PURE__ */ new Set() });
  if (!compatible) {
    diff.note = "\u4E24\u6B21\u8BB0\u5F55\u7684\u8BBE\u5907\u6216\u89C4\u5219\u7248\u672C\u4E0D\u4E00\u81F4\uFF0C\u6216\u7F3A\u5C11\u7248\u672C\u4FE1\u606F\uFF0C\u4E0D\u80FD\u636E\u6B64\u5224\u5B9A\u95EE\u9898\u5DF2\u89E3\u51B3\u3002\u8BF7\u4F7F\u7528\u76F8\u540C\u8BBE\u5907\u548C\u89C4\u5219\u7248\u672C\u91CD\u65B0\u68C0\u6D4B\u3002";
  }
  return diff;
}
__name(snapshotDiff, "snapshotDiff");
async function handleGetSnapshot(id, env2) {
  if (!env2.DB) return json({ error: { stage: "db", message: "\u672A\u7ED1\u5B9A D1\u3002" } }, { status: 503 });
  const row = await env2.DB.prepare(`SELECT * FROM snapshots WHERE id = ?1`).bind(id).first();
  if (!row) return json({ error: { stage: "db", message: "\u627E\u4E0D\u5230\u8BE5\u5FEB\u7167\u3002" } }, { status: 404 });
  const parse = /* @__PURE__ */ __name((s, fb) => {
    try {
      return JSON.parse(s || "");
    } catch {
      return fb;
    }
  }, "parse");
  const prev = await env2.DB.prepare(
    `SELECT id, fetched_at, issues_json, device, rule_version FROM snapshots
     WHERE final_url = ?1 AND device = ?2 AND fetched_at < ?3
     ORDER BY fetched_at DESC, id DESC LIMIT 1`
  ).bind(row.final_url, row.device, row.fetched_at).first();
  const currentIssues = parse(row.issues_json, []);
  const summary = parse(row.summary_json, {});
  const diff = prev ? snapshotDiff(row, prev, currentIssues, summary) : null;
  return json({
    id: row.id,
    url: row.url,
    finalUrl: row.final_url,
    device: row.device,
    statusCode: row.status_code,
    fetchedAt: row.fetched_at,
    elapsedMs: row.elapsed_ms,
    firstResultMs: row.first_result_ms,
    title: row.title,
    htmlBytes: row.html_bytes,
    renderMode: row.render_mode,
    ruleVersion: row.rule_version,
    appVersion: row.app_version,
    summary,
    issues: currentIssues,
    facts: parse(row.facts_json, {}),
    note: row.note,
    llm: parse(row.llm_json, null),
    previous: prev ? { id: prev.id, fetchedAt: prev.fetched_at } : null,
    diff
  });
}
__name(handleGetSnapshot, "handleGetSnapshot");
async function handleDeleteSnapshot(id, env2) {
  if (!env2.DB) return json({ error: { stage: "db", message: "\u672A\u7ED1\u5B9A D1\u3002" } }, { status: 503 });
  await env2.DB.prepare(`DELETE FROM snapshot_issues WHERE snapshot_id = ?1`).bind(id).run();
  const res = await env2.DB.prepare(`DELETE FROM snapshots WHERE id = ?1`).bind(id).run();
  return json({ ok: true, deleted: res.meta ? res.meta.changes : null });
}
__name(handleDeleteSnapshot, "handleDeleteSnapshot");
async function handleExport(id, env2, fmt = "md") {
  if (!env2.DB) return json({ error: { stage: "db", message: "\u672A\u7ED1\u5B9A D1\u3002" } }, { status: 503 });
  const row = await env2.DB.prepare(`SELECT * FROM snapshots WHERE id = ?1`).bind(id).first();
  if (!row) return new Response("\u627E\u4E0D\u5230\u8BE5\u5FEB\u7167\u3002", { status: 404 });
  const parse = /* @__PURE__ */ __name((s, fb) => {
    try {
      return JSON.parse(s || "");
    } catch {
      return fb;
    }
  }, "parse");
  const issues = parse(row.issues_json, []);
  const summary = parse(row.summary_json, {});
  const prev = await env2.DB.prepare(
    `SELECT id, fetched_at, issues_json, device, rule_version FROM snapshots
     WHERE final_url = ?1 AND device = ?2 AND fetched_at < ?3
     ORDER BY fetched_at DESC, id DESC LIMIT 1`
  ).bind(row.final_url, row.device, row.fetched_at).first();
  const diff = prev ? snapshotDiff(row, prev, issues, summary) : null;
  const safeBase = (row.final_url || row.url || "report").replace(/^https?:\/\//, "").replace(/[^\w.-]+/g, "_").slice(0, 80);
  if (fmt === "json") {
    const report2 = toJson({
      snapshot: {
        id: row.id,
        url: row.url,
        finalUrl: row.final_url,
        device: row.device,
        fetchedAt: row.fetched_at,
        ruleVersion: row.rule_version,
        statusCode: row.status_code,
        htmlBytes: row.html_bytes
      },
      issues,
      summary,
      diff,
      llm: parse(row.llm_json, null)
    });
    return new Response(JSON.stringify(report2, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="seo-geo-${safeBase}-${id.slice(-6)}.json"`,
        "cache-control": "no-store"
      }
    });
  }
  const md = toMarkdown({
    snapshot: {
      id: row.id,
      url: row.url,
      finalUrl: row.final_url,
      device: row.device,
      fetchedAt: row.fetched_at,
      ruleVersion: row.rule_version,
      statusCode: row.status_code,
      htmlBytes: row.html_bytes,
      summary
    },
    issues,
    summary,
    diff,
    // AI 分析随快照落库，导出时一并带上；未跑过 AI 分析则为 null
    llm: parse(row.llm_json, null)
  });
  const safeName = `seo-geo-${safeBase}-${id.slice(-6)}.md`;
  return new Response(md, {
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": `attachment; filename="${safeName}"`,
      "cache-control": "no-store"
    }
  });
}
__name(handleExport, "handleExport");
async function handlePsi(url, env2) {
  if (!env2.PSI_API_KEY) {
    return json({ error: { stage: "config", message: "\u670D\u52A1\u7AEF\u672A\u914D\u7F6E PSI_API_KEY\uFF0CPSI / CrUX \u5B9E\u6D4B\u6682\u4E0D\u53EF\u7528\u3002" } }, { status: 503 });
  }
  const strategy = url.searchParams.get("strategy") === "desktop" ? "desktop" : "mobile";
  let targetUrl;
  try {
    targetUrl = new URL(url.searchParams.get("url") || "");
  } catch {
    return json({ error: { stage: "input", message: "\u7F3A\u5C11\u6216\u975E\u6CD5\u7684 url \u53C2\u6570\u3002" } }, { status: 400 });
  }
  if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
    return json({ error: { stage: "input", message: "PSI \u53EA\u652F\u6301 http/https \u9875\u9762\u3002" } }, { status: 400 });
  }
  const psiUrl = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=" + encodeURIComponent(targetUrl.toString()) + "&strategy=" + strategy + "&category=performance&key=" + encodeURIComponent(env2.PSI_API_KEY);
  let upstream;
  try {
    upstream = await fetch(psiUrl, { signal: AbortSignal.timeout(11e4) });
  } catch (err) {
    const name = err && err.name || "";
    const stage = name === "TimeoutError" || name === "AbortError" ? "timeout" : "connect";
    return json({ error: { stage, message: "PSI \u4E0A\u6E38\u8BF7\u6C42\u5931\u8D25\uFF1A" + String(err && err.message || err) } }, { status: 502 });
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}
__name(handlePsi, "handlePsi");
var BING_API_BASE = "https://ssl.bing.com/webmaster/api.svc/json";
async function bingCall(env2, method, params) {
  const qs = new URLSearchParams({ apikey: env2.BING_API_KEY });
  for (const [k, v] of Object.entries(params || {})) qs.set(k, String(v));
  const res = await fetch(`${BING_API_BASE}/${method}?${qs.toString()}`, {
    signal: AbortSignal.timeout(3e4)
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
  }
  if (!res.ok) {
    const detail = data && (data.ErrorCode || data.Message) || text.slice(0, 200);
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  if (!data || !data.d) {
    const err = new Error(data && data.Message || "Bing \u8FD4\u56DE\u4E86\u65E0\u6CD5\u89E3\u6790\u7684\u7ED3\u6784");
    err.status = 502;
    throw err;
  }
  return data.d;
}
__name(bingCall, "bingCall");
function bingErrorResponse(err, method) {
  const status = err && err.status ? err.status : 502;
  const hint = status === 401 || status === 403 ? "API key \u65E0\u6548\u6216\u672A\u6388\u6743\u3002" : status === 400 ? "\u5E38\u89C1\u539F\u56E0\uFF1A\u8BE5\u7AD9\u70B9\u672A\u5728 Bing \u7AD9\u957F\u5DE5\u5177\u5B8C\u6210\u9A8C\u8BC1\uFF0C\u6216\u5C5E\u6027\u7F51\u5740\u4E0E\u586B\u5199\u7684\u4E0D\u4E00\u81F4\uFF08\u534F\u8BAE\u4E0E\u57DF\u540D\u9700\u5B8C\u5168\u76F8\u540C\uFF09\u3002" : "Bing \u4E0A\u6E38\u9519\u8BEF\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002";
  return json({
    error: { stage: "upstream", method, message: `Bing API \u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${status}\uFF09\uFF1A${String(err && err.message || err)}\u3002${hint}` }
  }, { status: 502 });
}
__name(bingErrorResponse, "bingErrorResponse");
async function handleBacklinks(url, env2) {
  if (!env2.BING_API_KEY) {
    return json({ error: { stage: "config", message: "\u670D\u52A1\u7AEF\u672A\u914D\u7F6E BING_API_KEY\uFF0CBing \u5916\u94FE\u62C9\u53D6\u6682\u4E0D\u53EF\u7528\u3002\u53EF\u5148\u5728 Search Console\u300C\u94FE\u63A5\u300D\u62A5\u544A\u5BFC\u51FA CSV \u624B\u52A8\u4E0A\u4F20\u5206\u6790\u3002" } }, { status: 503 });
  }
  let site;
  try {
    site = new URL(url.searchParams.get("url") || "");
  } catch {
    return json({ error: { stage: "input", message: "\u7F3A\u5C11\u6216\u975E\u6CD5\u7684 url \u53C2\u6570\u3002" } }, { status: 400 });
  }
  if (site.protocol !== "http:" && site.protocol !== "https:") {
    return json({ error: { stage: "input", message: "\u7AD9\u70B9\u9700\u8981\u662F http/https\u3002" } }, { status: 400 });
  }
  const siteUrl = site.origin + "/";
  let counts;
  try {
    counts = await bingCall(env2, "GetLinkCounts", { siteUrl, page: 0 });
  } catch (err) {
    return bingErrorResponse(err, "GetLinkCounts");
  }
  const pages = Array.isArray(counts && counts.Links) ? counts.Links.map((l) => ({ url: String(l && l.Url || "").trim(), count: Number(l && l.Count || 0) })).filter((p) => p.url) : [];
  const totalPagesSeen = Number(counts && counts.TotalPages || 1) || 1;
  const top = [...pages].sort((a, b) => b.count - a.count).slice(0, 6);
  const settled = await Promise.allSettled(
    top.map((p) => bingCall(env2, "GetUrlLinks", { siteUrl, link: p.url, page: 0 }))
  );
  const links = [];
  let detailFailures = 0;
  settled.forEach((r, i) => {
    if (r.status !== "fulfilled") {
      detailFailures++;
      return;
    }
    const details = Array.isArray(r.value && r.value.Details) ? r.value.Details : [];
    for (const it of details) {
      const source = String(it && it.Url || "").trim();
      if (!source) continue;
      links.push({ source, target: top[i].url, anchor: String(it && it.AnchorText || "").trim() });
    }
  });
  if (!pages.length && top.length && detailFailures === top.length) {
    return json({
      error: { stage: "upstream", message: "Bing \u672A\u8FD4\u56DE\u8BE5\u7AD9\u70B9\u7684\u4EFB\u4F55\u5916\u94FE\u6570\u636E\uFF1A\u8BF7\u786E\u8BA4\u7AD9\u70B9\u5DF2\u5728 Bing \u7AD9\u957F\u5DE5\u5177\u9A8C\u8BC1\uFF0C\u4E14\u5C5E\u6027\u7F51\u5740\u4E0E\u586B\u5199\u4E00\u81F4\u3002" }
    }, { status: 502 });
  }
  return json({
    site: siteUrl,
    fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
    totalDetailPages: totalPagesSeen,
    targetPages: pages,
    links,
    truncated: totalPagesSeen > 1 || pages.length > top.length,
    note: "Bing \u7AD9\u957F API \u62BD\u6837\u6570\u636E\uFF1A\u9875\u9762\u5206\u5E03\u53D6\u7B2C\u4E00\u9875\uFF0C\u6765\u6E90\u660E\u7EC6\u53EA\u62C9\u5165\u94FE\u524D 6 \u4E2A\u76EE\u6807\u9875\u3002\u7AD9\u70B9\u9700\u5DF2\u5728 Bing \u7AD9\u957F\u5DE5\u5177\u9A8C\u8BC1\u3002"
  }, {
    headers: { "cache-control": "no-store" }
  });
}
__name(handleBacklinks, "handleBacklinks");
async function handleLlm(request, env2) {
  if (!llmConfigured(env2)) {
    return json({ ok: false, reason: "not_configured", message: "\u672A\u914D\u7F6E AI \u5206\u6790\u3002\u8BF7\u8BBE\u7F6E LLM_API_KEY \u540E\u518D\u4F7F\u7528\u3002" }, { status: 400 });
  }
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, message: "\u8BF7\u6C42\u4F53\u4E0D\u662F\u5408\u6CD5 JSON\u3002" }, { status: 400 });
  }
  const doc = payload.doc;
  const page = payload.page;
  if (!doc || !page || typeof doc.text !== "string") {
    return json({ ok: false, message: "\u7F3A\u5C11\u9875\u9762\u5185\u5BB9\uFF0C\u65E0\u6CD5\u5206\u6790\u3002" }, { status: 400 });
  }
  const ctx = {
    inputUrl: String(payload.inputUrl || page.finalUrl || ""),
    page: {
      finalUrl: String(page.finalUrl || ""),
      status: page.status,
      redirects: Array.isArray(page.redirects) ? page.redirects.slice(0, 10).map((r) => ({
        to: String(r && r.to || "").slice(0, 2048),
        status: r && r.status
      })) : []
    },
    doc: {
      text: doc.text.slice(0, 2e4),
      textLength: doc.textLength || doc.text.length,
      head: { title: doc.title || null },
      headings: Array.isArray(doc.headings) ? doc.headings.slice(0, 60) : [],
      links: Array.isArray(doc.links) ? doc.links.slice(0, 200) : [],
      jsonld: Array.isArray(doc.jsonld) ? doc.jsonld.slice(0, 10).map((b) => ({ raw: String(b.raw || "").slice(0, 4e3) })) : [],
      stats: { lang: doc.lang || "", canonicalHref: doc.canonicalHref || null }
    },
    // 规则结论：只留判断优先级所需的字段并截断证据，
    // 不把整个问题数组原样塞进提示词
    issues: Array.isArray(payload.issues) ? payload.issues.slice(0, 400).map((it) => ({
      ruleId: String(it && it.ruleId || "").slice(0, 80),
      title: String(it && it.title || "").slice(0, 200),
      severity: String(it && it.severity || ""),
      categoryLabel: String(it && it.categoryLabel || "").slice(0, 60),
      evidence: String(it && it.evidence || "").slice(0, 400)
    })) : [],
    site: payload.site && typeof payload.site === "object" ? {
      robots: {
        exists: !!(payload.site.robots && payload.site.robots.exists),
        status: (payload.site.robots && payload.site.robots.status) ?? null,
        bytes: (payload.site.robots && payload.site.robots.bytes) ?? null,
        declaredSitemaps: Array.isArray(payload.site.robots && payload.site.robots.declaredSitemaps) ? payload.site.robots.declaredSitemaps.slice(0, 10) : []
      },
      sitemap: {
        sitemaps: Array.isArray(payload.site.sitemap && payload.site.sitemap.sitemaps) ? payload.site.sitemap.sitemaps.slice(0, 5).map((s) => ({
          url: String(s && s.url || "").slice(0, 2048),
          status: s && s.status,
          isIndex: !!(s && s.isIndex),
          urlCount: s && s.urlCount || 0
        })) : []
      },
      llmsTxt: { exists: !!(payload.site.llmsTxt && payload.site.llmsTxt.exists) }
    } : null
  };
  const result = await analyzeContentWithLLM(ctx, env2, { model: payload.model });
  let persisted = false;
  if (result.ok && payload.snapshotId && env2.DB) {
    try {
      await env2.DB.prepare("UPDATE snapshots SET llm_json = ?1 WHERE id = ?2").bind(JSON.stringify(result), String(payload.snapshotId)).run();
      persisted = true;
    } catch (err) {
      result.persistError = String(err && err.message || err).slice(0, 200);
    }
  }
  result.persisted = persisted;
  return json(result);
}
__name(handleLlm, "handleLlm");
export {
  handlePage, handleSite, handleLlm, handleCheckUrls, decodeB64url,
  index_default as default
};
export {
  createSession,
  hashPassword,
  validateCredentials,
  verifySession
};
//# sourceMappingURL=index.js.map
