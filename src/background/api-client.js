import { storageManager } from './storage-manager.js';
import { API_ENDPOINTS } from '../shared/constants.js';
import { ErrorCodes, handleApiError, AppError } from '../lib/error-handler.js';
import { validate } from '../lib/schema-validator.js';
import { resizeImage, dataUrlBytes, MAX_IMAGE_BYTES } from '../lib/image-utils.js';
import { ModelType, MessageType } from '../shared/types.js';

const GEMINI_FLASH_LITE = 'gemini-2.0-flash-lite';
const GEMINI_FLASH = 'gemini-2.0-flash';
const GROQ_MODEL = 'llama-3.3-70b-versatile';

const MODEL_HIERARCHY = [
  { type: ModelType.GEMINI_FLASH_LITE, name: GEMINI_FLASH_LITE, supportsImages: true, label: 'Flash-Lite' },
  { type: ModelType.GEMINI_FLASH, name: GEMINI_FLASH, supportsImages: true, label: 'Flash' },
  { type: ModelType.GROQ, name: GROQ_MODEL, supportsImages: false, label: 'Groq' }
];

const MAX_RETRIES = 3;
const TRANSIENT_RETRIES = 1;
const TRANSIENT_DELAY_MS = 400;
const REQUEST_TIMEOUT_MS = 30000;

const ERROR_PRIORITY = {
  [ErrorCodes.RATE_LIMITED]: 5,
  [ErrorCodes.QUOTA_EXCEEDED]: 4,
  [ErrorCodes.API_KEY_INVALID]: 3,
  [ErrorCodes.TIMEOUT]: 2,
  [ErrorCodes.NETWORK_ERROR]: 1
};

const DEFAULT_GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const DEFAULT_GROQ_API_KEY = process.env.GROQ_API_KEY || '';

class ApiClient {
  constructor() {
    this.currentModelIndex = 0;
    this.abortControllers = new Map();
    this.lastError = null;
    this.modelStatus = {
      current: MODEL_HIERARCHY[0].label,
      rateLimitedUntil: null,
      quotaExhausted: false,
      lastFailure: null
    };
  }

  async getApiKey() {
    const creds = await storageManager.getCredentials();
    return creds?.geminiApiKey || DEFAULT_GEMINI_API_KEY;
  }

  async getGroqKey() {
    const creds = await storageManager.getCredentials();
    return creds?.groqApiKey || DEFAULT_GROQ_API_KEY;
  }

  getCurrentModel() {
    return MODEL_HIERARCHY[this.currentModelIndex];
  }

  setModelIndex(index) {
    this.currentModelIndex = Math.max(0, Math.min(index, MODEL_HIERARCHY.length - 1));
    this.notifyModelStatus();
  }

  notifyModelStatus() {
    chrome.runtime.sendMessage({
      type: MessageType.MODEL_STATUS,
      status: {
        ...this.modelStatus,
        current: this.getCurrentModel().label
      }
    }).catch(() => {});
  }

  getStatus() {
    return {
      ...this.modelStatus,
      current: this.getCurrentModel().label,
      hierarchy: MODEL_HIERARCHY.map(m => m.label)
    };
  }

  updateModelStatus(patch) {
    this.modelStatus = { ...this.modelStatus, ...patch };
    this.notifyModelStatus();
  }

  isModelAvailable(index) {
    const model = MODEL_HIERARCHY[index];
    if (model.type === ModelType.GROQ) {
      return true;
    }
    if (this.modelStatus.quotaExhausted && model.type === ModelType.GEMINI_FLASH_LITE) {
      return false;
    }
    if (this.modelStatus.rateLimitedUntil && Date.now() < this.modelStatus.rateLimitedUntil) {
      return false;
    }
    return true;
  }

  async buildGenerationBody(prompt, imageData = null, schema = null) {
    /** @type {any[]} */
    const parts = [{ text: prompt }];
    if (imageData) {
      const compressed = await this.ensureImageSize(imageData);
      const base64 = compressed.includes(',') ? compressed.slice(compressed.indexOf(',') + 1) : compressed;
      const mimeMatch = compressed.match(/^data:([^;,]+)/);
      parts.push({ inline_data: { mime_type: mimeMatch ? mimeMatch[1] : 'image/jpeg', data: base64 } });
    }

    const body = {
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.2,
        topK: 32,
        topP: 0.95,
        maxOutputTokens: 4096,
        responseMimeType: schema ? 'application/json' : 'text/plain'
      }
    };

    if (schema) {
      body.generationConfig.responseSchema = this.toGeminiSchema(schema);
    }

    return body;
  }

  async callGemini(modelName, prompt, imageData = null, schema = null, controller = null) {
    const apiKey = await this.getApiKey();
    if (!apiKey) {
      throw new AppError('No Gemini API key configured', ErrorCodes.API_KEY_MISSING);
    }

    const body = await this.buildGenerationBody(prompt, imageData, schema);

    const response = await fetch(
      `${API_ENDPOINTS.GEMINI}/${modelName}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller?.signal
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      /** @type {any} */
      const error = new Error(errorText || `Gemini API error: ${response.status}`);
      error.status = response.status;
      error.headers = response.headers;
      throw error;
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

    if (!text) {
      const blockReason = data.promptFeedback?.blockReason || data.candidates?.[0]?.finishReason;
      if (blockReason) {
        throw new Error(`Request blocked by safety filters: ${blockReason}`);
      }
    }

    return text;
  }

  async callGroq(prompt, schema = null, controller = null) {
    const apiKey = await this.getGroqKey();
    if (!apiKey) {
      throw new AppError('No Groq API key configured', ErrorCodes.API_KEY_MISSING);
    }

    const body = {
      model: GROQ_MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
      max_tokens: 4096
    };

    if (schema) {
      body.response_format = { type: 'json_object' };
    }

    const response = await fetch(API_ENDPOINTS.GROQ, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify(body),
      signal: controller?.signal
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      /** @type {any} */
      const error = new Error(errorText || `Groq API error: ${response.status}`);
      error.status = response.status;
      error.headers = response.headers;
      throw error;
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || '';
  }

  async readSseStream(response, onEvent) {
    if (!response.body || typeof response.body.getReader !== 'function') {
      const text = await response.text();
      if (text.trim()) onEvent(text);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, '\n');

      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const raw = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        onEvent(raw);
        boundary = buffer.indexOf('\n\n');
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) onEvent(buffer);
  }

  parseSseEvent(raw) {
    const payload = raw
      .split('\n')
      .filter(line => line.startsWith('data:'))
      .map(line => line.slice(5).trim())
      .join('\n');

    if (!payload || payload === '[DONE]') return null;

    try {
      return JSON.parse(payload);
    } catch {
      return null;
    }
  }

  async callGeminiStream(modelName, prompt, imageData, onChunk, controller = null) {
    const apiKey = await this.getApiKey();
    if (!apiKey) {
      throw new AppError('No Gemini API key configured', ErrorCodes.API_KEY_MISSING);
    }

    const body = await this.buildGenerationBody(prompt, imageData, null);

    const response = await fetch(
      `${API_ENDPOINTS.GEMINI}/${modelName}:streamGenerateContent?alt=sse&key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller?.signal
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      /** @type {any} */
      const error = new Error(errorText || `Gemini API error: ${response.status}`);
      error.status = response.status;
      error.headers = response.headers;
      throw error;
    }

    await this.readSseStream(response, raw => {
      const event = this.parseSseEvent(raw);
      if (!event) return;

      const parts = event.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        if (part.text) onChunk(part.text);
      }
    });
  }

  async callGroqStream(prompt, onChunk, controller = null) {
    const apiKey = await this.getGroqKey();
    if (!apiKey) {
      throw new AppError('No Groq API key configured', ErrorCodes.API_KEY_MISSING);
    }

    const response = await fetch(API_ENDPOINTS.GROQ, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: 4096,
        stream: true
      }),
      signal: controller?.signal
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      /** @type {any} */
      const error = new Error(errorText || `Groq API error: ${response.status}`);
      error.status = response.status;
      error.headers = response.headers;
      throw error;
    }

    await this.readSseStream(response, raw => {
      const event = this.parseSseEvent(raw);
      if (!event) return;

      const text = event.choices?.[0]?.delta?.content;
      if (text) onChunk(text);
    });
  }

  async generateStream(prompt, onChunk, options = {}) {
    const { imageData = null, requireImages = false, abortTag = 'default' } = options;

    this.lastError = null;
    let emitted = false;

    const availableModels = MODEL_HIERARCHY
      .map((model, index) => ({ model, index }))
      .filter(({ model }) => !requireImages || model.supportsImages);

    for (const { model, index } of availableModels) {
      if (!this.isModelAvailable(index) && index !== this.currentModelIndex) {
        continue;
      }

      let attempt = 0;
      while (attempt <= MAX_RETRIES) {
        const controller = new AbortController();
        this.registerController(controller, abortTag);
        const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

        try {
          this.currentModelIndex = index;
          this.notifyModelStatus();

          const emit = chunk => {
            emitted = true;
            onChunk(chunk);
          };

          if (model.type === ModelType.GROQ) {
            await this.callGroqStream(prompt, emit, controller);
          } else {
            await this.callGeminiStream(model.name, prompt, imageData, emit, controller);
          }

          clearTimeout(timeoutId);
          this.unregisterController(controller, abortTag);
          this.updateModelStatus({ quotaExhausted: false, rateLimitedUntil: null, lastFailure: null });
          return true;
        } catch (error) {
          clearTimeout(timeoutId);
          this.unregisterController(controller, abortTag);
          const appError = handleApiError(error, model.name);
          this.recordError(appError);

          if (emitted) {
            throw appError;
          }

          if (appError.code === ErrorCodes.RATE_LIMITED) {
            const retryAfterMs = (appError.details.retryAfter ?? Math.pow(2, attempt)) * 1000;
            this.updateModelStatus({
              rateLimitedUntil: Date.now() + retryAfterMs,
              lastFailure: 'Rate limited'
            });

            if (attempt < MAX_RETRIES) {
              await this.delay(retryAfterMs + Math.random() * 200);
              attempt++;
              continue;
            }
            break;
          }

          if (appError.code === ErrorCodes.QUOTA_EXCEEDED) {
            this.updateModelStatus({ quotaExhausted: true, lastFailure: 'Quota exceeded' });
            break;
          }

          if (appError.code === ErrorCodes.API_KEY_INVALID || appError.code === ErrorCodes.API_KEY_MISSING) {
            this.updateModelStatus({ lastFailure: appError.message });
            break;
          }

          if (appError.code === ErrorCodes.NETWORK_ERROR || appError.code === ErrorCodes.TIMEOUT) {
            this.updateModelStatus({ lastFailure: appError.message });
            if (attempt < TRANSIENT_RETRIES) {
              await this.delay(TRANSIENT_DELAY_MS * Math.pow(2, attempt) + Math.random() * 100);
              attempt++;
              continue;
            }
            break;
          }

          break;
        }
      }
    }

    throw this.lastError || new Error('All models failed');
  }

  toGeminiSchema(zodSchema) {
    const shape = zodSchema.shape;
    const properties = {};
    const required = [];
    for (const [key, value] of Object.entries(shape)) {
      const type = value._def.typeName || 'string';
      let jsonType = 'string';
      if (type === 'ZodArray') jsonType = 'array';
      else if (type === 'ZodNumber') jsonType = 'number';
      else if (type === 'ZodBoolean') jsonType = 'boolean';
      else if (type === 'ZodObject') jsonType = 'object';
      properties[key] = { type: jsonType };
      if (!value.isOptional()) required.push(key);
    }
    return { type: 'object', properties, required };
  }

  async ensureImageSize(dataUrl) {
    if (!dataUrl || dataUrlBytes(dataUrl) <= MAX_IMAGE_BYTES) return dataUrl;
    return resizeImage(dataUrl, 1280, 1280, 0.8);
  }

  async generateWithFallback(prompt, imageData = null, schema = null, requireImages = false, options = {}) {
    this.lastError = null;
    const { abortTag = 'default' } = options;
    const availableModels = MODEL_HIERARCHY
      .map((model, index) => ({ model, index }))
      .filter(({ model }) => !requireImages || model.supportsImages);

    for (const { model, index } of availableModels) {
      if (!this.isModelAvailable(index) && index !== this.currentModelIndex) {
        continue;
      }

      let attempt = 0;
      while (attempt <= MAX_RETRIES) {
        const controller = new AbortController();
        this.registerController(controller, abortTag);
        const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

        try {
          this.currentModelIndex = index;
          this.notifyModelStatus();

          let result;
          if (model.type === ModelType.GROQ) {
            result = await this.callGroq(prompt, schema, controller);
          } else {
            result = await this.callGemini(model.name, prompt, imageData, schema, controller);
          }

          clearTimeout(timeoutId);
          this.unregisterController(controller, abortTag);
          this.updateModelStatus({ quotaExhausted: false, rateLimitedUntil: null, lastFailure: null });

          if (schema) {
            return await this.validateWithRetry(result, schema, prompt, imageData, requireImages);
          }
          return result;
        } catch (error) {
          clearTimeout(timeoutId);
          this.unregisterController(controller, abortTag);
          const appError = handleApiError(error, model.name);
          this.recordError(appError);

          if (appError.code === ErrorCodes.RATE_LIMITED) {
            const retryAfterMs = (appError.details.retryAfter ?? Math.pow(2, attempt)) * 1000;
            this.updateModelStatus({
              rateLimitedUntil: Date.now() + retryAfterMs,
              lastFailure: 'Rate limited'
            });

            if (attempt < MAX_RETRIES) {
              await this.delay(retryAfterMs + Math.random() * 200);
              attempt++;
              continue;
            }
            break;
          }

          if (appError.code === ErrorCodes.QUOTA_EXCEEDED) {
            this.updateModelStatus({ quotaExhausted: true, lastFailure: 'Quota exceeded' });
            break;
          }

          if (appError.code === ErrorCodes.API_KEY_INVALID || appError.code === ErrorCodes.API_KEY_MISSING) {
            this.updateModelStatus({ lastFailure: appError.message });
            break;
          }

          if (appError.code === ErrorCodes.NETWORK_ERROR || appError.code === ErrorCodes.TIMEOUT) {
            this.updateModelStatus({ lastFailure: appError.message });
            if (attempt < TRANSIENT_RETRIES) {
              await this.delay(TRANSIENT_DELAY_MS * Math.pow(2, attempt) + Math.random() * 100);
              attempt++;
              continue;
            }
            break;
          }

          break;
        }
      }
    }

    throw this.lastError || new Error('All models failed');
  }

  async validateWithRetry(rawResult, schema, prompt, imageData, requireImages) {
    try {
      return validate(schema, JSON.parse(rawResult));
    } catch (parseError) {
      const repairPrompt = `${prompt}

IMPORTANT: Your previous response was not valid JSON. Return ONLY valid JSON matching the exact structure requested. No markdown, no code fences, no explanation.`;
      const repaired = await this.callWithCurrentModel(repairPrompt, imageData, null, requireImages);
      return validate(schema, JSON.parse(repaired));
    }
  }

  async callWithCurrentModel(prompt, imageData, schema, requireImages) {
    const model = this.getCurrentModel();
    if (model.type === ModelType.GROQ) {
      if (requireImages) {
        throw new AppError('Current model does not support images', ErrorCodes.INVALID_RESPONSE);
      }
      return this.callGroq(prompt, schema);
    }
    return this.callGemini(model.name, prompt, imageData, schema);
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  recordError(error) {
    if (!this.lastError) {
      this.lastError = error;
      return;
    }
    const incoming = ERROR_PRIORITY[error.code] ?? 0;
    const current = ERROR_PRIORITY[this.lastError.code] ?? 0;
    if (incoming > current) {
      this.lastError = error;
    }
  }

  registerController(controller, tag = 'default') {
    const key = tag || 'default';
    if (!this.abortControllers.has(key)) {
      this.abortControllers.set(key, new Set());
    }
    this.abortControllers.get(key).add(controller);
  }

  unregisterController(controller, tag = 'default') {
    const key = tag || 'default';
    const bucket = this.abortControllers.get(key);
    if (!bucket) return;
    bucket.delete(controller);
    if (bucket.size === 0) this.abortControllers.delete(key);
  }

  abort(tag = null) {
    if (tag) {
      const bucket = this.abortControllers.get(tag);
      if (!bucket) return;
      for (const controller of bucket) {
        controller.abort();
      }
      this.abortControllers.delete(tag);
      return;
    }

    for (const bucket of this.abortControllers.values()) {
      for (const controller of bucket) {
        controller.abort();
      }
    }
    this.abortControllers.clear();
  }
}

export const apiClient = new ApiClient();