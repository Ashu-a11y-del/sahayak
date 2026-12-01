import { storageManager } from './storage-manager.js';
import { ErrorCodes, handleApiError, createUserMessage } from '../lib/error-handler.js';
import { validate, SummarySchema, ChatResponseSchema, ActionProposalSchema, ElementSelectionSchema, VisualQAResponseSchema } from '../lib/schema-validator.js';

const PUTER_MODEL = 'gpt-4o-mini';
const PUTER_VISION_MODEL = 'gpt-4o';

class ApiClient {
  constructor() {
    this.abortController = null;
    this.puter = null;
  }

  async init() {
    if (typeof puter !== 'undefined') {
      this.puter = puter;
    }
  }

  getPuter() {
    if (!this.puter) {
      throw new Error('Puter.js not loaded. Make sure to include <script src="https://js.puter.com/v2/"></script> in your HTML');
    }
    return this.puter;
  }

  async chat(prompt, options = {}) {
    const puter = this.getPuter();
    const model = options.model || PUTER_MODEL;
    const stream = options.stream || false;
    const temperature = options.temperature || 0.2;

    this.abortController = new AbortController();
    const timeoutId = setTimeout(() => this.abortController.abort(), 60000);

    try {
      const response = await puter.ai.chat(prompt, {
        model,
        stream,
        temperature,
        max_tokens: options.maxTokens || 4096
      });

      clearTimeout(timeoutId);

      if (stream) {
        return response;
      }

      if (options.schema) {
        const text = response?.text || response?.content || JSON.stringify(response);
        return validate(options.schema, JSON.parse(text));
      }

      return response?.text || response?.content || JSON.stringify(response);
    } catch (error) {
      clearTimeout(timeoutId);
      throw this.handlePuterError(error);
    }
  }

  async chatWithImage(prompt, imageData, options = {}) {
    const puter = this.getPuter();
    const model = options.model || PUTER_VISION_MODEL;

    this.abortController = new AbortController();
    const timeoutId = setTimeout(() => this.abortController.abort(), 60000);

    try {
      const response = await puter.ai.chat(prompt, imageData, {
        model,
        temperature: options.temperature || 0.2,
        max_tokens: options.maxTokens || 4096
      });

      clearTimeout(timeoutId);

      if (options.schema) {
        const text = response?.text || response?.content || JSON.stringify(response);
        return validate(options.schema, JSON.parse(text));
      }

      return response?.text || response?.content || JSON.stringify(response);
    } catch (error) {
      clearTimeout(timeoutId);
      throw this.handlePuterError(error);
    }
  }

  handlePuterError(error) {
    const message = error?.message || String(error);
    
    if (message.includes('rate limit') || message.includes('429')) {
      return new Error('Rate limit exceeded. Please wait a moment and try again.');
    }
    if (message.includes('quota') || message.includes('limit exceeded')) {
      return new Error('Usage limit exceeded. Please try again later.');
    }
    if (message.includes('network') || message.includes('fetch')) {
      return new Error('Network error. Check your connection and try again.');
    }
    if (message.includes('timeout') || message.includes('Timeout')) {
      return new Error('Request timed out. Please try again.');
    }
    if (message.includes('auth') || message.includes('sign in')) {
      return new Error('Please sign in to Puter to use AI features.');
    }
    
    return new Error(`AI error: ${message}`);
  }

  abort() {
    if (this.abortController) {
      this.abortController.abort();
    }
  }
}

export const apiClient = new ApiClient();