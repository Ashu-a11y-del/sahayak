export class AppError extends Error {
  constructor(message, code, statusCode = 500, details = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export const ErrorCodes = {
  API_KEY_INVALID: 'API_KEY_INVALID',
  API_KEY_MISSING: 'API_KEY_MISSING',
  RATE_LIMITED: 'RATE_LIMITED',
  QUOTA_EXCEEDED: 'QUOTA_EXCEEDED',
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT: 'TIMEOUT',
  INVALID_RESPONSE: 'INVALID_RESPONSE',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  SAFETY_BLOCKED: 'SAFETY_BLOCKED',
  ELEMENT_NOT_FOUND: 'ELEMENT_NOT_FOUND',
  EXECUTION_FAILED: 'EXECUTION_FAILED',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  CONTENT_SCRIPT_ERROR: 'CONTENT_SCRIPT_ERROR',
  STORAGE_ERROR: 'STORAGE_ERROR'
};

export function handleApiError(error, model) {
  if (error instanceof AppError) {
    return error;
  }
  if (error.status === 429) {
    const retryAfter = error.headers?.get('Retry-After');
    const isQuota = /quota|exceeded|insufficient|billing/i.test(error.message || '');
    return new AppError(
      isQuota ? 'Daily quota exceeded' : 'Rate limit exceeded',
      isQuota ? ErrorCodes.QUOTA_EXCEEDED : ErrorCodes.RATE_LIMITED,
      429,
      { model, retryAfter: retryAfter ? parseInt(retryAfter) : undefined }
    );
  }
  if (error.status === 403 || error.status === 401) {
    const isQuota = /quota|exceeded|insufficient/i.test(error.message || '');
    if (isQuota) {
      return new AppError('Daily quota exceeded', ErrorCodes.QUOTA_EXCEEDED, 403, { model });
    }
    return new AppError(
      'Invalid or expired API key',
      ErrorCodes.API_KEY_INVALID,
      error.status
    );
  }
  if (error.status === 400) {
    const isQuota = /quota|exceeded|insufficient/i.test(error.message || '');
    if (isQuota) {
      return new AppError('Daily quota exceeded', ErrorCodes.QUOTA_EXCEEDED, 400, { model });
    }
    return new AppError(
      'Invalid request to API',
      ErrorCodes.INVALID_RESPONSE,
      400,
      { model, details: error.message }
    );
  }
  if (error.status === 404) {
    return new AppError(
      'API endpoint not found',
      ErrorCodes.NETWORK_ERROR,
      404
    );
  }
  if (error.status >= 500) {
    return new AppError(
      'API server error',
      ErrorCodes.NETWORK_ERROR,
      error.status,
      { model }
    );
  }
  if (error.name === 'AbortError' || error.name === 'TimeoutError') {
    return new AppError(
      'Request timed out',
      ErrorCodes.TIMEOUT,
      408,
      { model }
    );
  }
  if (error instanceof TypeError && error.message.includes('fetch')) {
    return new AppError(
      'Network error - check connection',
      ErrorCodes.NETWORK_ERROR,
      0
    );
  }
  return new AppError(
    error.message || 'Unknown error',
    ErrorCodes.NETWORK_ERROR,
    500,
    { originalError: error }
  );
}

export function createUserMessage(error) {
  if (!(error instanceof AppError)) {
    return 'An unexpected error occurred. Please try again.';
  }
  switch (error.code) {
    case ErrorCodes.API_KEY_INVALID:
      return 'Your API key appears to be invalid. Please check and update it in Settings.';
    case ErrorCodes.API_KEY_MISSING:
      return 'No API key configured for this model. Add one in Settings or switch models.';
    case ErrorCodes.RATE_LIMITED:
      const wait = error.details.retryAfter || 5;
      return `Rate limit reached. Please wait ${wait} seconds and try again.`;
    case ErrorCodes.QUOTA_EXCEEDED:
      return 'Daily quota exceeded. Try again tomorrow or switch models in Settings.';
    case ErrorCodes.NETWORK_ERROR:
      return 'Network error. Check your internet connection and try again.';
    case ErrorCodes.TIMEOUT:
      return 'Request timed out. The model took too long to respond. Please try again.';
    case ErrorCodes.SAFETY_BLOCKED:
      return 'This action was blocked for safety reasons.';
    case ErrorCodes.ELEMENT_NOT_FOUND:
      return 'The target element was not found. The page may have changed.';
    case ErrorCodes.EXECUTION_FAILED:
      return 'Failed to execute the action. The element may no longer be interactable.';
    case ErrorCodes.PERMISSION_DENIED:
      return 'Permission denied. Please check extension permissions.';
    case ErrorCodes.INVALID_RESPONSE:
      return 'Received an invalid response from the AI. Please try again.';
    default:
      return error.message || 'An error occurred. Please try again.';
  }
}

export function withRetry(fn, maxRetries = 3, baseDelay = 1000) {
  return async (...args) => {
    let lastError;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn(...args);
      } catch (error) {
        lastError = error;
        if (attempt === maxRetries) break;
        if (error instanceof AppError && error.code === ErrorCodes.RATE_LIMITED) {
          const delay = error.details.retryAfter ? error.details.retryAfter * 1000 : baseDelay * Math.pow(2, attempt);
          await new Promise(r => setTimeout(r, delay + Math.random() * 200));
          continue;
        }
        if (error instanceof AppError && error.code === ErrorCodes.NETWORK_ERROR) {
          const delay = baseDelay * Math.pow(2, attempt);
          await new Promise(r => setTimeout(r, delay + Math.random() * 200));
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  };
}