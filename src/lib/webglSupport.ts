export interface WebGLCheckResult {
  supported: boolean;
  reason: string | null;
}

/**
 * Checks safely whether WebGL2 or WebGL1 is available and hardware-viable
 * before mounting the R3F canvas so unsupported devices drop cleanly into List View.
 */
export function detectWebGLSupport(): WebGLCheckResult {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: true, reason: null };
  }

  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });

    if (!gl) {
      return {
        supported: false,
        reason: 'Your browser does not have 3D graphics (WebGL) enabled right now.',
      };
    }

    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugExt) {
      const renderer = String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) ?? '');
      if (/SwiftShader|llvmpipe|WARP|Microsoft Basic Render/i.test(renderer)) {
        return {
          supported: false,
          reason:
            'Hardware 3D acceleration is paused on this device, so we opened the accessible List View for smooth reading.',
        };
      }
    }

    const loseExt = gl.getExtension('WEBGL_lose_context');
    void loseExt;
    return { supported: true, reason: null };
  } catch {
    return {
      supported: false,
      reason: '3D rendering is unavailable in this environment.',
    };
  }
}
