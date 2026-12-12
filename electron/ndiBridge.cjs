const fs = require('node:fs');
const path = require('node:path');

// Official NDI FourCC constants from Processing.NDI.structs.h
const FOURCC_BGRA =
  ('B'.charCodeAt(0) |
    ('G'.charCodeAt(0) << 8) |
    ('R'.charCodeAt(0) << 16) |
    ('A'.charCodeAt(0) << 24)) >>>
  0;

const FOURCC_BGRX =
  ('B'.charCodeAt(0) |
    ('G'.charCodeAt(0) << 8) |
    ('R'.charCodeAt(0) << 16) |
    ('X'.charCodeAt(0) << 24)) >>>
  0;

const FRAME_FORMAT_PROGRESSIVE = 1;
const TIMECODE_SYNTHESIZE = BigInt('9223372036854775807'); // INT64_MAX

function getCandidateDllPaths(customPath) {
  const candidates = [];
  if (customPath) candidates.push(customPath);

  if (process.platform === 'win32') {
    const envVars = [
      'NDI_RUNTIME_DIR_V6',
      'NDI_RUNTIME_DIR_V5',
      'NDI_RUNTIME_DIR_V4',
      'NDI_RUNTIME_DIR_V3',
    ];
    for (const envKey of envVars) {
      const dir = process.env[envKey];
      if (dir) {
        candidates.push(path.join(dir, 'Processing.NDI.Lib.x64.dll'));
      }
    }

    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    candidates.push(
      path.join(pf, 'NDI', 'NDI 6 Runtime', 'v6', 'Processing.NDI.Lib.x64.dll'),
      path.join(pf, 'NDI', 'NDI 6 Tools', 'Runtime', 'Processing.NDI.Lib.x64.dll'),
      path.join(pf, 'NDI', 'NDI 6 SDK', 'Bin', 'x64', 'Processing.NDI.Lib.x64.dll'),
      path.join(pf, 'NDI', 'NDI 5 Runtime', 'v5', 'Processing.NDI.Lib.x64.dll'),
      path.join(pf, 'NDI', 'NDI 5 Tools', 'Runtime', 'Processing.NDI.Lib.x64.dll'),
      path.join(pf, 'NDI', 'NDI 5 SDK', 'Bin', 'x64', 'Processing.NDI.Lib.x64.dll'),
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/usr/local/lib/libndi.dylib',
      '/Library/NDI SDK for Apple/lib/macOS/libndi.dylib',
      '/Library/Application Support/NDI/libndi.dylib',
    );
  } else {
    candidates.push('/usr/lib/libndi.so', '/usr/local/lib/libndi.so');
  }

  return [...new Set(candidates)];
}

class NdiRuntimeBridge {
  constructor() {
    this.koffi = null;
    this.lib = null;
    this.dllPath = null;
    this.version = null;
    this.initialized = false;
    this.loadError = null;
    this.fns = null;
    this.structs = null;
  }

  ensureLoaded(customPath) {
    if (this.initialized && this.fns) {
      return {
        available: true,
        dllPath: this.dllPath,
        version: this.version,
        error: null,
      };
    }

    try {
      if (!this.koffi) {
        this.koffi = require('koffi');
      }
    } catch (err) {
      this.loadError = `FFI loader (koffi) unavailable: ${err.message}`;
      return { available: false, dllPath: null, version: null, error: this.loadError };
    }

    const candidates = getCandidateDllPaths(customPath);
    const foundPath = candidates.find((p) => fs.existsSync(p));
    if (!foundPath) {
      this.loadError =
        'NDI Runtime was not found on this computer. Install the free NDI Tools or NDI Runtime from ndi.video to enable NDI screens.';
      return { available: false, dllPath: null, version: null, error: this.loadError };
    }

    try {
      const koffi = this.koffi;
      const lib = koffi.load(foundPath);

      const NDIlib_send_create_t = koffi.struct('NDIlib_send_create_t', {
        p_ndi_name: 'const char *',
        p_groups: 'const char *',
        clock_video: 'bool',
        clock_audio: 'bool',
      });

      const NDIlib_video_frame_v2_t = koffi.struct('NDIlib_video_frame_v2_t', {
        xres: 'int',
        yres: 'int',
        FourCC: 'uint32',
        frame_rate_N: 'int',
        frame_rate_D: 'int',
        picture_aspect_ratio: 'float',
        frame_format_type: 'uint32',
        timecode: 'int64',
        p_data: 'uint8 *',
        line_stride_in_bytes: 'int',
        p_metadata: 'const char *',
        timestamp: 'int64',
      });

      const NDIlib_send_instance_t = koffi.pointer('NDIlib_send_instance_type', koffi.opaque());

      const fns = {
        initialize: lib.func('bool NDIlib_initialize()'),
        destroy: lib.func('void NDIlib_destroy()'),
        version: lib.func('const char * NDIlib_version()'),
        sendCreate: lib.func('NDIlib_send_create', NDIlib_send_instance_t, [
          koffi.pointer(NDIlib_send_create_t),
        ]),
        sendDestroy: lib.func('NDIlib_send_destroy', 'void', [NDIlib_send_instance_t]),
        sendVideoV2: lib.func('NDIlib_send_send_video_v2', 'void', [
          NDIlib_send_instance_t,
          koffi.pointer(NDIlib_video_frame_v2_t),
        ]),
        sendVideoAsyncV2: lib.func('NDIlib_send_send_video_async_v2', 'void', [
          NDIlib_send_instance_t,
          koffi.pointer(NDIlib_video_frame_v2_t),
        ]),
        getNoConnections: lib.func('NDIlib_send_get_no_connections', 'int', [
          NDIlib_send_instance_t,
          'uint32',
        ]),
      };

      const ok = fns.initialize();
      if (!ok) {
        this.loadError = 'NDIlib_initialize() returned false on this CPU/system.';
        return { available: false, dllPath: foundPath, version: null, error: this.loadError };
      }

      this.lib = lib;
      this.dllPath = foundPath;
      this.version = fns.version() || 'NDI Runtime';
      this.fns = fns;
      this.structs = { NDIlib_send_create_t, NDIlib_video_frame_v2_t };
      this.initialized = true;
      this.loadError = null;

      return {
        available: true,
        dllPath: this.dllPath,
        version: this.version,
        error: null,
      };
    } catch (err) {
      this.loadError = `Failed to load NDI Runtime (${foundPath}): ${err.message}`;
      return { available: false, dllPath: foundPath, version: null, error: this.loadError };
    }
  }

  createSender(ndiName, groups = null) {
    const status = this.ensureLoaded();
    if (!status.available || !this.fns) {
      throw new Error(status.error || 'NDI Runtime not available');
    }

    const instance = this.fns.sendCreate({
      p_ndi_name: ndiName,
      p_groups: groups,
      clock_video: false,
      clock_audio: false,
    });

    if (!instance) {
      throw new Error(`NDIlib_send_create failed for "${ndiName}"`);
    }

    return new NdiVideoSender(this.fns, instance, ndiName);
  }

  shutdown() {
    if (this.initialized && this.fns) {
      try {
        this.fns.destroy();
      } catch {
        // Ignore cleanup errors
      }
      this.initialized = false;
    }
  }
}

class NdiVideoSender {
  constructor(fns, instance, ndiName) {
    this.fns = fns;
    this.instance = instance;
    this.ndiName = ndiName;
    this.destroyed = false;
    // Keep the most recently submitted async buffer pinned in JS memory until next frame or flush
    this.inflightBuffer = null;
  }

  sendBgraFrame(bgraBuffer, width, height, fps = 30, alpha = false) {
    if (this.destroyed || !this.instance) return;
    const expectedBytes = width * height * 4;
    if (!bgraBuffer || bgraBuffer.byteLength < expectedBytes) return;

    const frame = {
      xres: width,
      yres: height,
      FourCC: alpha ? FOURCC_BGRA : FOURCC_BGRX,
      frame_rate_N: Math.round(fps) * 1000,
      frame_rate_D: 1000,
      picture_aspect_ratio: width / height,
      frame_format_type: FRAME_FORMAT_PROGRESSIVE,
      timecode: TIMECODE_SYNTHESIZE,
      p_data: bgraBuffer,
      line_stride_in_bytes: width * 4,
      p_metadata: null,
      timestamp: 0n,
    };

    this.fns.sendVideoAsyncV2(this.instance, frame);
    // Hold reference AFTER async submit so previous buffer can now safely be GC'd
    this.inflightBuffer = bgraBuffer;
  }

  getConnectionCount() {
    if (this.destroyed || !this.instance) return 0;
    try {
      return this.fns.getNoConnections(this.instance, 0);
    } catch {
      return 0;
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    try {
      // Synchronize/flush any in-flight async frame before freeing buffer & destroying sender
      this.fns.sendVideoAsyncV2(this.instance, null);
      this.fns.sendDestroy(this.instance);
    } catch {
      // Ignore cleanup errors
    } finally {
      this.inflightBuffer = null;
      this.instance = null;
    }
  }
}

const ndiBridge = new NdiRuntimeBridge();

module.exports = {
  ndiBridge,
  FOURCC_BGRA,
  FOURCC_BGRX,
};
