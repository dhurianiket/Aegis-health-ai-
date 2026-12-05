import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('geminiClient edge proxy + model normalization', () => {
  let getAI: typeof import('../geminiClient').getAI;
  let __setGeminiFetchForTests: (f: typeof fetch | null) => void;
  let normalizeModel: (m: string | undefined) => string;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.resetModules();
    vi.stubEnv('VITE_EDGE_API_URL', 'https://api.aegishealthai.co.in');

    mockFetch = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as { model?: string };
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: `ok:${body.model}` }] } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    const mod = await import('../geminiClient');
    getAI = mod.getAI;
    __setGeminiFetchForTests = mod.__setGeminiFetchForTests;
    normalizeModel = mod.normalizeModel;
    // Edge auth is Firebase ID token only (no shared bearer in the SPA).
    mod.setAuthTokenProvider(async () => 'test-firebase-id-token');
    __setGeminiFetchForTests(mockFetch as unknown as typeof fetch);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    __setGeminiFetchForTests(null);
  });

  it('reports edge configuration only from the Firebase auth token provider', async () => {
    const mod = await import('../geminiClient');
    expect(mod.isEdgeConfigured()).toBe(true);
    vi.resetModules();
    // A leftover VITE_ bearer must NOT enable the edge anymore.
    vi.stubEnv('VITE_AEGIS_EDGE_BEARER', 'legacy-value-must-be-ignored');
    const empty = await import('../geminiClient');
    expect(empty.isEdgeConfigured()).toBe(false);
    expect(() => empty.getAI()).toThrow(/Authentication required/);
  });

  it('throws when no signed-in user token provider is configured', async () => {
    vi.resetModules();
    const mod = await import('../geminiClient');
    mod.setAuthTokenProvider(null);
    expect(() => mod.getAI()).toThrow(/Authentication required/);
  });

  it('normalizeModel maps flash/pro aliases to Gemini 4 and passes Gemini 4 models through', () => {
    expect(normalizeModel('gemini-2.5-flash')).toBe('gemini-4-hydrogen');
    expect(normalizeModel('gemini-3.6-flash')).toBe('gemini-4-hydrogen');
    expect(normalizeModel('gemini-3.8-flash')).toBe('gemini-4-hydrogen');
    expect(normalizeModel('gemini-1.5-pro')).toBe('gemini-4-argon');
    expect(normalizeModel('gemini-3.1-pro-preview')).toBe('gemini-4-argon');
    expect(normalizeModel('gemini-4-hydrogen')).toBe('gemini-4-hydrogen');
    expect(normalizeModel('gemini-4-argon')).toBe('gemini-4-argon');
    expect(normalizeModel('gemini-4-neon')).toBe('gemini-4-neon');
    expect(normalizeModel('gemini-4-carbon')).toBe('gemini-4-carbon');
  });

  describe('Model Normalization via edge POST', () => {
    it.each([
      ['gemini-3-flash-preview', 'gemini-4-hydrogen'],
      ['gemini-3.5-flash', 'gemini-4-hydrogen'],
      ['gemini-3.6-flash', 'gemini-4-hydrogen'],
      ['gemini-3.8-flash', 'gemini-4-hydrogen'],
      ['gemini-2.0-flash', 'gemini-4-hydrogen'],
      ['gemini-1.5-flash', 'gemini-4-hydrogen'],
      ['gemini-2.5-flash', 'gemini-4-hydrogen'],
      ['gemini-2.5-flash-lite', 'gemini-4-hydrogen'],
      ['gemini-1.5-pro', 'gemini-4-argon'],
      ['gemini-2.5-pro', 'gemini-4-argon'],
      ['gemini-3.1-pro-preview', 'gemini-4-argon'],
      ['gemini-4-hydrogen', 'gemini-4-hydrogen'],
      ['gemini-4-argon', 'gemini-4-argon'],
      ['gemini-4-neon', 'gemini-4-neon'],
      ['gemini-4-carbon', 'gemini-4-carbon'],
    ])('maps model "%s" to "%s" for generateContent', async (inputModel, expectedModel) => {
      const ai = getAI();
      const res = await ai.models.generateContent({ model: inputModel, contents: 'hello' }) as { text: string };

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0];
      expect(url).toBe('https://api.aegishealthai.co.in/api/ai/generate');
      expect((init as RequestInit).headers).toMatchObject({
        Authorization: 'Bearer test-firebase-id-token',
      });
      const body = JSON.parse(String((init as RequestInit).body));
      expect(body.model).toBe(expectedModel);
      expect(body.contents).toBe('hello');
      expect(res.text).toBe(`ok:${expectedModel}`);
    });

    it.each([
      ['gemini-3-flash-preview', 'gemini-4-hydrogen'],
      ['gemini-1.5-pro', 'gemini-4-argon'],
    ])('maps model "%s" to "%s" for generateContentStream (non-stream polyfill)', async (inputModel, expectedModel) => {
      const ai = getAI();
      const stream = await ai.models.generateContentStream({ model: inputModel, contents: 'stream test' });
      const chunks: Array<{ text: string }> = [];
      for await (const chunk of stream) {
        chunks.push(chunk as { text: string });
      }
      expect(chunks).toHaveLength(1);
      expect(chunks[0].text).toBe(`ok:${expectedModel}`);
      const body = JSON.parse(String((mockFetch.mock.calls[0][1] as RequestInit).body));
      expect(body.model).toBe(expectedModel);
    });
  });

  describe('503 Error Resilience', () => {
    it('retries with gemini-4-hydrogen then succeeds', async () => {
      mockFetch
        .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Service Unavailable' }), { status: 503 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Fallback success' }] } }],
        }), { status: 200 }));

      const ai = getAI();
      const result = await ai.models.generateContent({ model: 'gemini-1.5-pro', contents: 'test prompt' }) as { text: string };
      expect(result.text).toBe('Fallback success');
      expect(mockFetch).toHaveBeenCalledTimes(2);
      const models = mockFetch.mock.calls.map((c) => JSON.parse(String((c[1] as RequestInit).body)).model);
      expect(models).toEqual(['gemini-4-argon', 'gemini-4-hydrogen']);
    });

    it('retries gemini-4-hydrogen then gemini-4-argon after primary model throws 503', async () => {
      mockFetch
        .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Overloaded' }), { status: 503 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'High demand' }), { status: 503 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Secondary fallback success' }] } }],
        }), { status: 200 }));

      const ai = getAI();
      const result = await ai.models.generateContent({ model: 'gemini-4-carbon', contents: 'test prompt' }) as { text: string };
      expect(result.text).toBe('Secondary fallback success');
      const models = mockFetch.mock.calls.map((c) => JSON.parse(String((c[1] as RequestInit).body)).model);
      expect(models).toEqual(['gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-4-argon']);
    });

    it('does NOT retry non-503 errors', async () => {
      mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Invalid argument provided' }), { status: 400 }));
      const ai = getAI();
      await expect(ai.models.generateContent({ model: 'gemini-1.5-pro', contents: 'test' })).rejects.toMatchObject({ status: 400 });
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('System Instruction Normalization', () => {
    it('normalizes string systemInstruction to Gemini Content object', async () => {
      const ai = getAI();
      await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: 'test',
        config: {
          systemInstruction: 'You are Aura AI.',
        },
      });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const body = JSON.parse(String((mockFetch.mock.calls[0][1] as RequestInit).body));
      expect(body.systemInstruction).toEqual({
        role: 'user',
        parts: [{ text: 'You are Aura AI.' }],
      });
    });

    it('normalizes string systemInstruction in chat sessions', async () => {
      const ai = getAI();
      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: {
          systemInstruction: 'You are Aura AI.',
        },
      });
      await chat.sendMessage('Hello doctor');

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const body = JSON.parse(String((mockFetch.mock.calls[0][1] as RequestInit).body));
      expect(body.systemInstruction).toEqual({
        role: 'user',
        parts: [{ text: 'You are Aura AI.' }],
      });
    });

    it('preserves pre-structured Content objects without mutation', async () => {
      const structuredSI = {
        role: 'user',
        parts: [{ text: 'Structured prompt' }],
      };
      const ai = getAI();
      await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'test',
        systemInstruction: structuredSI,
      });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const body = JSON.parse(String((mockFetch.mock.calls[0][1] as RequestInit).body));
      expect(body.systemInstruction).toEqual(structuredSI);
    });
  });


  describe('Chat contextParts (untrusted data as user-role parts)', () => {
    it('sends contextParts as separate user parts before the message, never in systemInstruction', async () => {
      const ai = getAI();
      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        history: [{ role: 'user', parts: [{ text: 'earlier q' }] }, { role: 'model', parts: [{ text: 'earlier a' }] }],
        config: { systemInstruction: 'SYSTEM RULES' },
      });
      await chat.sendMessage({ message: 'What is LDL?', contextParts: ['<patient_data>synthetic</patient_data>'] });
      const body = JSON.parse(String((mockFetch.mock.calls[0][1] as RequestInit).body));
      expect(body.contents).toHaveLength(3);
      expect(body.contents[2]).toEqual({
        role: 'user',
        parts: [{ text: '<patient_data>synthetic</patient_data>' }, { text: 'What is LDL?' }],
      });
      expect(JSON.stringify(body.systemInstruction)).not.toContain('patient_data');
    });
  });

  describe('Lounge limits, cancellation and model labelling', () => {
    it('passes maxOutputTokens + thinkingConfig through to the edge and the feature flag in the body', async () => {
      const ai = getAI();
      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: { systemInstruction: 'S', temperature: 0.1, maxOutputTokens: 1536, thinkingConfig: { thinkingLevel: 'low' } },
        feature: 'specialist',
      });
      await chat.sendMessage('hi');
      const init = mockFetch.mock.calls[0][1] as RequestInit;
      const body = JSON.parse(String(init.body));
      expect(body.model).toBe('gemini-4-hydrogen');
      expect(body.generationConfig).toEqual({ temperature: 0.1, maxOutputTokens: 1536, thinkingConfig: { thinkingLevel: 'low' } });
      expect(body.aegisFeature).toBe('specialist');
      // Flag travels in the body, not a custom header (no CORS preflight change).
      expect(Object.keys(init.headers as Record<string, string>)).not.toContain('X-Aegis-Feature');
    });

    it('reports modelUsed, modelVersion and finishReason', async () => {
      mockFetch.mockResolvedValueOnce(new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'MAX_TOKENS' }],
        modelVersion: 'gemini-4-hydrogen-001',
      }), { status: 200 }));
      const res = await getAI().models.generateContent({ model: 'gemini-4-hydrogen', contents: 'q' });
      expect(res.modelUsed).toBe('gemini-4-hydrogen');
      expect(res.modelVersion).toBe('gemini-4-hydrogen-001');
      expect(res.finishReason).toBe('MAX_TOKENS');
    });

    it('falls back from a pinned model that returns 404 and labels the fallback model', async () => {
      mockFetch
        .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'models/gemini-4-argon is not found for API version v1beta' }), { status: 404 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'fallback' }] } }] }), { status: 200 }));
      const res = await getAI().models.generateContent({ model: 'gemini-4-argon', contents: 'q' });
      expect(res.text).toBe('fallback');
      expect(res.modelUsed).toBe('gemini-4-hydrogen');
      const models = mockFetch.mock.calls.map((c) => JSON.parse(String((c[1] as RequestInit).body)).model);
      expect(models).toEqual(['gemini-4-argon', 'gemini-4-hydrogen']);
    });

    it('aborting the caller signal cancels the in-flight fetch with an AbortError (no retry, no fallback)', async () => {
      let seenSignal: AbortSignal | undefined;
      mockFetch.mockImplementationOnce((_url: string, init?: RequestInit) => {
        seenSignal = init?.signal ?? undefined;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        });
      });
      const controller = new AbortController();
      const chat = getAI().chats.create({ model: 'gemini-4-hydrogen', signal: controller.signal });
      // The single-chunk stream starts the request when first iterated.
      const stream = await chat.sendMessageStream('hi');
      const pending = stream.next();
      await vi.waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
      controller.abort();
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
      expect(seenSignal?.aborted).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('does not call the edge at all when the signal is already aborted', async () => {
      const controller = new AbortController();
      controller.abort();
      const chat = getAI().chats.create({ model: 'gemini-4-hydrogen', signal: controller.signal });
      await expect(chat.sendMessage('hi')).rejects.toMatchObject({ name: 'AbortError' });
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('Abort and request metadata', () => {
    it('does not PoP-retry when the request is aborted', async () => {
      const abortErr = new DOMException('The operation was aborted.', 'AbortError');
      mockFetch.mockRejectedValueOnce(abortErr);

      const ai = getAI();
      await expect(
        ai.models.generateContent({ model: 'gemini-4-hydrogen', contents: 'hello' }),
      ).rejects.toMatchObject({ name: 'EdgeGeminiError', status: 408 });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const headers = (mockFetch.mock.calls[0][1] as RequestInit).headers as Record<string, string>;
      expect(headers['X-Request-Id']).toBeTruthy();
    });

    it('does not treat clinical "location" prose as a routing error', async () => {
      const { isLocationRoutingError } = await import('../geminiClient');
      expect(
        isLocationRoutingError({ message: 'Pain location is the lower abdomen' }),
      ).toBe(false);
      expect(
        isLocationRoutingError({ message: 'User location is not supported for the API use.' }),
      ).toBe(true);
    });
  });

  describe('Anycast Location Routing and Network Failover Resilience', () => {
    it('seamlessly retries on primary edge URL when edge returns location error', async () => {
      mockFetch
        .mockResolvedValueOnce(new Response(JSON.stringify({
          error: 'User location is not supported for the API use.',
          status: 400,
        }), { status: 400 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'PoP retry success' }] } }],
        }), { status: 200 }));

      const ai = getAI();
      const result = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'hello nephrologist',
      }) as { text: string };

      expect(result.text).toBe('PoP retry success');
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch.mock.calls[0][0]).toBe('https://api.aegishealthai.co.in/api/ai/generate');
      expect(mockFetch.mock.calls[1][0]).toBe('https://api.aegishealthai.co.in/api/ai/generate');
    });

    it('retries on primary edge URL on network failure (Failed to fetch)', async () => {
      mockFetch
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(new Response(JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Network failover success' }] } }],
        }), { status: 200 }));

      const ai = getAI();
      const result = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'hello coach',
      }) as { text: string };

      expect(result.text).toBe('Network failover success');
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch.mock.calls[0][0]).toBe('https://api.aegishealthai.co.in/api/ai/generate');
      expect(mockFetch.mock.calls[1][0]).toBe('https://api.aegishealthai.co.in/api/ai/generate');
    });

    it('fails if network or location errors persist after all 3 retries', async () => {
      mockFetch
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockRejectedValueOnce(new TypeError('Failed to fetch'));

      const ai = getAI();
      await expect(ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'hello nephrologist',
      })).rejects.toThrow(/Failed to fetch/);
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });
  });

  describe('JWT Token Provider & Auth Isolation', () => {
    it('sends the Firebase ID token as the edge bearer', async () => {
      const mod = await import('../geminiClient');
      mod.setAuthTokenProvider(async () => 'user-firebase-id-token-xyz');

      const ai = mod.getAI();
      await ai.models.generateContent({ contents: 'test message' });

      expect(mockFetch).toHaveBeenCalled();
      const lastCallInit = mockFetch.mock.calls[0][1];
      expect(lastCallInit.headers.Authorization).toBe('Bearer user-firebase-id-token-xyz');
      expect(lastCallInit.headers['X-Aegis-Shared-Bearer']).toBeUndefined();

      mod.setAuthTokenProvider(null);
    });

    it('refuses to call the edge when the user has no ID token (no shared-bearer fallback)', async () => {
      vi.resetModules();
      vi.stubEnv('VITE_AEGIS_EDGE_BEARER', 'legacy-value-must-be-ignored');
      vi.stubEnv('VITE_EDGE_API_URL', 'https://api.aegishealthai.co.in');
      mockFetch.mockClear();
      const mod = await import('../geminiClient');
      mod.__setGeminiFetchForTests(mockFetch as unknown as typeof fetch);
      mod.setAuthTokenProvider(async () => null);

      const ai = mod.getAI();
      await expect(ai.models.generateContent({ contents: 'test message' })).rejects.toThrow(
        /Authentication required/,
      );
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('Turnstile Token Provider', () => {
    it('attaches X-Turnstile-Token header when Turnstile token is available', async () => {
      const mod = await import('../geminiClient');
      mod.setTurnstileTokenProvider(async () => 'turnstile-response-token-123');

      const ai = mod.getAI();
      await ai.models.generateContent({ contents: 'test turnstile protected message' });

      expect(mockFetch).toHaveBeenCalled();
      const lastCallInit = mockFetch.mock.calls[0][1];
      expect(lastCallInit.headers['X-Turnstile-Token']).toBe('turnstile-response-token-123');

      mod.setTurnstileTokenProvider(null);
    });

    it('omits X-Turnstile-Token header when Turnstile token is absent', async () => {
      const mod = await import('../geminiClient');
      mod.setTurnstileTokenProvider(null);

      const ai = mod.getAI();
      await ai.models.generateContent({ contents: 'test unverified message' });

      expect(mockFetch).toHaveBeenCalled();
      const lastCallInit = mockFetch.mock.calls[0][1];
      expect(lastCallInit.headers['X-Turnstile-Token']).toBeUndefined();
    });
  });

  describe('Grounding, ThinkingConfig, and Context Caching Forwarding', () => {
    it('forwards enableGoogleSearchGrounding, cachedContent, and returns groundingMetadata', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: { parts: [{ text: 'Grounded clinical insight' }] },
                finishReason: 'STOP',
                groundingMetadata: { webSearchQueries: ['ICMR diabetes'] },
              },
            ],
          }),
          { status: 200 },
        ),
      );

      const ai = getAI();
      const res = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'Explain HbA1c',
        enableGoogleSearchGrounding: true,
        cachedContent: 'projects/aegis-health-app-90697/locations/global/cachedContents/cache-1',
        config: {
          maxOutputTokens: 1024,
          thinkingConfig: { thinkingLevel: 'low' },
        },
      });

      expect(res.text).toBe('Grounded clinical insight');
      expect(res.groundingMetadata).toEqual({ webSearchQueries: ['ICMR diabetes'] });

      const sentBody = JSON.parse(mockFetch.mock.calls[0][1].body as string) as Record<string, unknown>;
      expect(sentBody.tools).toEqual([{ googleSearch: {} }]);
      expect(sentBody.cachedContent).toBe('projects/aegis-health-app-90697/locations/global/cachedContents/cache-1');
      expect((sentBody.generationConfig as Record<string, unknown>).thinkingConfig).toEqual({ thinkingLevel: 'low' });
    });

    it('consumes true token-by-token text/event-stream SSE chunks and honors aegisReplace', async () => {
      const encoder = new TextEncoder();
      const sseBody = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'First ' }] } }] })}\n\n`,
            ),
          );
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                candidates: [{ content: { parts: [{ text: 'Second' }] }, finishReason: 'STOP' }],
                usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 4 },
              })}\n\n`,
            ),
          );
          controller.close();
        },
      });

      mockFetch.mockResolvedValueOnce(
        new Response(sseBody, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
        }),
      );

      const ai = getAI();
      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents: 'Stream test',
      });
      const chunks: Array<{ text: string; finishReason?: string }> = [];
      for await (const chunk of stream) {
        chunks.push({ text: chunk.text, finishReason: chunk.finishReason });
      }
      expect(chunks).toHaveLength(2);
      expect(chunks.map((c) => c.text).join('')).toBe('First Second');
      expect(chunks[1].finishReason).toBe('STOP');
      const sentBody = JSON.parse(mockFetch.mock.calls[0][1].body as string) as Record<string, unknown>;
      expect(sentBody.stream).toBe(true);
    });
  });
});
