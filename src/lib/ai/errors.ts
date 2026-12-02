export class ProviderError extends Error {
  status: number;
  retryAfterSec?: number;
  provider: string;
  constructor(provider: string, status: number, message: string, retryAfterSec?: number) {
    super(message);
    this.provider = provider;
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
  get isTimeout() {
    return this.status === 504;
  }
  /** Quota / overload: eligible for the fallback chain. */
  get isQuota() {
    return this.status === 429 || this.status === 503 || this.status === 500 && /overload|unavailable/i.test(this.message);
  }
}

export class ValidationFailure extends Error {}

export const QUOTA_MESSAGE = "Free quota reached — try again later.";
export const BUSY_MESSAGE = "The AI is overloaded right now. Try again in a minute.";
