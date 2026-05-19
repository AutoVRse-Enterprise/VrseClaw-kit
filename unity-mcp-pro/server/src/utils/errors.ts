export class UnityConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnityConnectionError";
  }
}

export class UnityCommandError extends Error {
  public code: number;
  public data?: Record<string, unknown>;

  constructor(code: number, message: string, data?: Record<string, unknown>) {
    super(message);
    this.name = "UnityCommandError";
    this.code = code;
    this.data = data;
  }
}

export class TimeoutError extends Error {
  constructor(method: string, timeoutMs: number) {
    super(`Command '${method}' timed out after ${timeoutMs}ms`);
    this.name = "TimeoutError";
  }
}

export function formatErrorForMcp(error: unknown): string {
  if (error instanceof UnityCommandError) {
    let msg = `Unity error (${error.code}): ${error.message}`;
    if (error.data?.suggestion) {
      msg += `\nSuggestion: ${error.data.suggestion}`;
    }
    return msg;
  }
  if (error instanceof UnityConnectionError) {
    return `Connection error: ${error.message}. Make sure the Unity MCP Pro plugin is enabled in your Unity editor.`;
  }
  if (error instanceof TimeoutError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
