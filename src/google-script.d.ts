export interface GoogleScriptApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface GoogleScriptRunner {
  withSuccessHandler<T>(handler: (value: T) => void): GoogleScriptRunner;
  withFailureHandler(handler: (error: { message?: string } | string) => void): GoogleScriptRunner;
  apiRequest(payload: Record<string, unknown>): void;
}

declare global {
  interface Window {
    google?: {
      script?: {
        run?: GoogleScriptRunner;
      };
    };
  }
}

export {};
