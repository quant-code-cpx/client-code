import { deleteReport } from '../report';
import { ApiError, apiClient, tokenStorage, setAuthCallbacks, authenticatedFetch } from '../client';

// ----------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------

function jsonResp(data: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (key: string) => (key === 'content-type' ? 'application/json' : null) },
    json: () => Promise.resolve(data),
  };
}

function textResp(status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (_key: string) => 'text/plain' },
    json: () => Promise.reject(new Error('not json')),
  };
}

const mockFetch = vi.fn();

function apiPath(input: unknown): string {
  return new URL(String(input), 'http://localhost').pathname;
}

// ----------------------------------------------------------------------

describe('tokenStorage', () => {
  afterEach(() => {
    tokenStorage.clear();
  });

  it('starts with null token', () => {
    expect(tokenStorage.get()).toBeNull();
  });

  it('stores and retrieves token', () => {
    tokenStorage.set('test-token-123');
    expect(tokenStorage.get()).toBe('test-token-123');
  });

  it('clears token', () => {
    tokenStorage.set('test-token-123');
    tokenStorage.clear();
    expect(tokenStorage.get()).toBeNull();
  });

  it('overwrites previous token', () => {
    tokenStorage.set('token-1');
    tokenStorage.set('token-2');
    expect(tokenStorage.get()).toBe('token-2');
  });

  it('keeps auth session identity across token rotation and changes it on clear', () => {
    const sessionEpoch = tokenStorage.getSessionEpoch();

    tokenStorage.set('token-1');
    tokenStorage.set('token-2');
    expect(tokenStorage.getSessionEpoch()).toBe(sessionEpoch);

    tokenStorage.clear();
    expect(tokenStorage.getSessionEpoch()).toBe(sessionEpoch + 1);
  });
});

// ----------------------------------------------------------------------

describe('apiClient.post', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch);
    mockFetch.mockReset();
    tokenStorage.clear();
    setAuthCallbacks({});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends POST with JSON body and Content-Type header', async () => {
    mockFetch.mockResolvedValueOnce(jsonResp({ data: 'ok' }));

    await apiClient.post('/api/test', { foo: 'bar' });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(apiPath(url)).toBe('/api/test');
    expect(options.method).toBe('POST');
    expect(options.body).toBe(JSON.stringify({ foo: 'bar' }));
    const headers = new Headers(options.headers);
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('includes Bearer Authorization header when token is set', async () => {
    tokenStorage.set('my-access-token');
    mockFetch.mockResolvedValueOnce(jsonResp({ data: 'ok' }));

    await apiClient.post('/api/test');

    const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(options.headers);
    expect(headers.get('Authorization')).toBe('Bearer my-access-token');
  });

  it('omits Authorization header when no token is stored', async () => {
    mockFetch.mockResolvedValueOnce(jsonResp({ data: 'ok' }));

    await apiClient.post('/api/test');

    const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(options.headers);
    expect(headers.has('Authorization')).toBe(false);
  });

  it('unwraps { data } wrapper in response body', async () => {
    mockFetch.mockResolvedValueOnce(jsonResp({ code: 0, data: { value: 42 } }));

    const result = await apiClient.post<{ value: number }>('/api/test');

    expect(result).toEqual({ value: 42 });
  });

  it('throws server business message when wrapped response code is non-zero', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResp({ code: 1004, data: null, message: '验证码有误或已过期' })
    );

    await expect(apiClient.post('/api/auth/login')).rejects.toThrow('验证码有误或已过期');
  });

  it('keeps compatibility with data-only JSON responses without business code', async () => {
    mockFetch.mockResolvedValueOnce(jsonResp({ data: { value: 7 } }));

    const result = await apiClient.post<{ value: number }>('/api/raw-data');

    expect(result).toEqual({ value: 7 });
  });

  it.each([
    [
      'HTML',
      () => new Response('<html>proxy</html>', { headers: { 'content-type': 'text/html' } }),
      'INVALID_RESPONSE',
    ],
    [
      'JSON 语法错误',
      () => new Response('{', { headers: { 'content-type': 'application/json' } }),
      'INVALID_RESPONSE',
    ],
    ['缺少 data', () => jsonResp({ code: 0 }), 'INVALID_RESPONSE'],
    ['错误码缺少 data', () => jsonResp({ code: 9001, message: '没有删除权限' }), 9001],
    ['错误码含 data', () => jsonResp({ code: 9001, message: '没有删除权限', data: null }), 9001],
  ] as const)('删除报告拒绝 HTTP 200 的 %s', async (_name, response, code) => {
    mockFetch.mockResolvedValueOnce(response());
    await expect(deleteReport({ reportId: 'report' })).rejects.toMatchObject({ status: 200, code });
  });

  it('保留 data:null，仅显式声明的接口接受 204', async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResp({ code: 0, data: null }))
      .mockResolvedValueOnce(textResp(204))
      .mockResolvedValueOnce(textResp(204));
    await expect(apiClient.post('/api/test')).resolves.toBeNull();
    await expect(apiClient.post('/api/test')).rejects.toMatchObject({
      status: 204,
      code: 'INVALID_RESPONSE',
    });
    await expect(
      apiClient.post<void>('/api/test', {}, undefined, { allowNoContent: true })
    ).resolves.toBeUndefined();
  });

  it('throws error with message from server on non-ok response', async () => {
    mockFetch.mockResolvedValueOnce(jsonResp({ message: 'not found' }, 404));

    await expect(apiClient.post('/api/test')).rejects.toThrow('not found');
  });

  it('preserves structured API error fields while remaining an Error', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResp(
        {
          code: 'TECHNICAL_SIGNAL_BENCHMARK_NOT_READY',
          details: { missing: ['INDEX_DAILY'] },
          message: '基准数据未就绪',
          requestId: 'req-001',
        },
        409
      )
    );

    const error = await apiClient.post('/api/test').catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: 'TECHNICAL_SIGNAL_BENCHMARK_NOT_READY',
      details: { missing: ['INDEX_DAILY'] },
      requestId: 'req-001',
    });
    expect((error as Error).message).toBe('基准数据未就绪');
  });

  it('reads validation details from the standard data.details envelope', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResp(
        {
          code: 9001,
          message: '请求参数校验失败',
          data: {
            details: [
              {
                field: 'modelId',
                code: 'MODEL_ID_INVALID',
                message: 'modelId 仅允许字母、数字及 . _ : / @ -',
              },
            ],
          },
        },
        400
      )
    );

    const error = await apiClient.post('/api/test').catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      details: [expect.objectContaining({ field: 'modelId', code: 'MODEL_ID_INVALID' })],
    });
  });

  it('joins array message from server on non-ok response', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResp({ message: ['field A is required', 'field B is required'] }, 400)
    );

    await expect(apiClient.post('/api/test')).rejects.toThrow(
      'field A is required；field B is required'
    );
  });

  it('falls back to generic message when server provides no message', async () => {
    mockFetch.mockResolvedValueOnce(jsonResp({}, 500));

    await expect(apiClient.post('/api/test')).rejects.toThrow('请求失败');
  });

  it('aborts a JSON request after the default timeout', async () => {
    vi.useFakeTimers();
    mockFetch.mockImplementationOnce(
      (_url: string, options: RequestInit) =>
        new Promise((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        })
    );

    const request = apiClient.post('/api/slow');
    const expectation = expect(request).rejects.toMatchObject({
      status: 408,
      code: 'REQUEST_TIMEOUT',
    });
    await vi.advanceTimersByTimeAsync(30_000);

    await expectation;
    vi.useRealTimers();
  });

  it('does not refresh a request that became unauthorized after local sign-out', async () => {
    tokenStorage.set('old-token');
    let resolveResponse: ((response: ReturnType<typeof jsonResp>) => void) | undefined;
    mockFetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveResponse = resolve;
        })
    );

    const request = apiClient.post('/api/protected');
    tokenStorage.clear();
    resolveResponse?.(jsonResp({}, 401));

    await expect(request).rejects.toMatchObject({ status: 401 });
    expect(mockFetch.mock.calls.some(([url]) => apiPath(url) === '/api/auth/refresh')).toBe(false);
  });

  it('切换会话后不再重试旧的 POST', async () => {
    tokenStorage.set('first');
    mockFetch
      .mockResolvedValueOnce(jsonResp({}, 401))
      .mockResolvedValueOnce(jsonResp({ data: 'wrong' }));
    const pending = apiClient.post('/api/test', { note: 'old' });
    tokenStorage.clear();
    tokenStorage.set('second');
    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(tokenStorage.get()).toBe('second');
  });

  it('旧刷新失败不能结束新会话', async () => {
    tokenStorage.set('first');
    let fail!: () => void;
    mockFetch.mockResolvedValueOnce(jsonResp({}, 401)).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          fail = () => reject(new Error('network'));
        })
    );
    const pending = apiClient.post('/api/test');
    await vi.waitFor(() => expect(fail).toBeDefined());
    tokenStorage.clear();
    tokenStorage.set('second');
    fail();
    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(tokenStorage.get()).toBe('second');
  });

  it.each([200, 500])('响应头已返回但仍在读正文时支持中断 %s', async (status) => {
    const controller = new AbortController();
    let bodySignal!: AbortSignal;
    let finish!: () => void;
    mockFetch.mockImplementationOnce((_url, options) => ({
      ...jsonResp({}, status),
      json: () =>
        new Promise((resolve, reject) => {
          bodySignal = options.signal;
          finish = () => resolve({ data: 'too late' });
          bodySignal.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError'))
          );
        }),
    }));
    const pending = apiClient.post('/api/test', {}, controller.signal);
    await vi.waitFor(() => expect(bodySignal).toBeDefined());
    controller.abort();
    finish();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(bodySignal.aborted).toBe(true);
  });

  it('does not let a stale refresh overwrite a newer token', async () => {
    tokenStorage.set('old-token');
    let resolveRefresh: ((response: ReturnType<typeof jsonResp>) => void) | undefined;
    let protectedRequestCount = 0;
    mockFetch.mockImplementation((url: string) => {
      if (apiPath(url) === '/api/protected') {
        protectedRequestCount += 1;
        return Promise.resolve(
          protectedRequestCount === 1 ? jsonResp({}, 401) : jsonResp({ data: 'retried' })
        );
      }
      if (apiPath(url) === '/api/auth/refresh') {
        return new Promise((resolve) => {
          resolveRefresh = resolve;
        });
      }
      return Promise.resolve(jsonResp({}));
    });

    const request = apiClient.post('/api/protected');
    await vi.waitFor(() => {
      expect(resolveRefresh).toBeDefined();
    });
    tokenStorage.set('newer-token');
    resolveRefresh?.(jsonResp({ data: { accessToken: 'stale-token' } }));

    await expect(request).resolves.toBe('retried');
    expect(tokenStorage.get()).toBe('newer-token');
    const retryCall = mockFetch.mock.calls.at(-1) as [string, RequestInit];
    expect(new Headers(retryCall[1].headers).get('Authorization')).toBe('Bearer newer-token');
  });

  it('refreshes token on 401 and retries with new token', async () => {
    tokenStorage.set('expired-token');
    mockFetch
      .mockResolvedValueOnce(jsonResp({}, 401))
      .mockResolvedValueOnce(jsonResp({ data: { accessToken: 'new-token' } }))
      .mockResolvedValueOnce(jsonResp({ data: 'success' }));

    const result = await apiClient.post('/api/protected');

    expect(result).toBe('success');
    // First call: original request
    // Second call: /api/auth/refresh
    // Third call: retry with new token
    expect(mockFetch).toHaveBeenCalledTimes(3);

    const retryCall = mockFetch.mock.calls[2] as [string, RequestInit];
    const retryHeaders = new Headers(retryCall[1].headers);
    expect(retryHeaders.get('Authorization')).toBe('Bearer new-token');
  });

  it('calls onTokenRefreshed callback after successful refresh', async () => {
    const onTokenRefreshed = vi.fn();
    setAuthCallbacks({ onTokenRefreshed });
    mockFetch
      .mockResolvedValueOnce(jsonResp({}, 401))
      .mockResolvedValueOnce(jsonResp({ data: { accessToken: 'refreshed-token' } }))
      .mockResolvedValueOnce(jsonResp({ data: null }));

    await apiClient.post('/api/protected');

    expect(onTokenRefreshed).toHaveBeenCalledWith('refreshed-token');
  });

  it('calls onUnauthorized callback when refresh fails and clears token', async () => {
    const onUnauthorized = vi.fn();
    setAuthCallbacks({ onUnauthorized });
    tokenStorage.set('expired-token');

    mockFetch
      .mockResolvedValueOnce(jsonResp({}, 401))
      .mockResolvedValueOnce(jsonResp({}, 401)) // refresh also fails
      .mockResolvedValueOnce(jsonResp({})); // logout fire-and-forget

    await expect(apiClient.post('/api/protected')).rejects.toThrow('登录已过期，请重新登录');

    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(tokenStorage.get()).toBeNull();
  });

  it('does not revoke the shared Refresh Cookie when only this tab refresh fails', async () => {
    setAuthCallbacks({ onUnauthorized: vi.fn() });
    tokenStorage.set('expired-token');

    mockFetch.mockResolvedValueOnce(jsonResp({}, 401)).mockResolvedValueOnce(jsonResp({}, 401)); // refresh fails

    await expect(apiClient.post('/api/protected')).rejects.toThrow();

    const calls = mockFetch.mock.calls.map(([url]) => apiPath(url));
    expect(calls).not.toContain('/api/auth/logout');
    expect(tokenStorage.get()).toBeNull();
  });

  it('does not send duplicate refresh requests for concurrent 401s', async () => {
    tokenStorage.set('expired-token');
    mockFetch
      .mockResolvedValueOnce(jsonResp({}, 401)) // request A - 401
      .mockResolvedValueOnce(jsonResp({}, 401)) // request B - 401
      .mockResolvedValueOnce(jsonResp({ data: { accessToken: 'new-token' } })) // single refresh
      .mockResolvedValueOnce(jsonResp({ data: 'result-a' })) // retry A
      .mockResolvedValueOnce(jsonResp({ data: 'result-b' })); // retry B

    const [resultA, resultB] = await Promise.all([
      apiClient.post('/api/a'),
      apiClient.post('/api/b'),
    ]);

    expect(resultA).toBe('result-a');
    expect(resultB).toBe('result-b');

    const refreshCalls = mockFetch.mock.calls.filter(
      ([url]) => apiPath(url) === '/api/auth/refresh'
    );
    // Only ONE refresh call should have been made despite two concurrent 401s
    expect(refreshCalls).toHaveLength(1);
  });

  it('reuses a token refreshed by another request when a late 401 arrives', async () => {
    tokenStorage.set('expired-token');
    let resolveLate401: ((response: ReturnType<typeof jsonResp>) => void) | undefined;
    const late401 = new Promise<ReturnType<typeof jsonResp>>((resolve) => {
      resolveLate401 = resolve;
    });
    let requestACount = 0;
    let requestBCount = 0;

    mockFetch.mockImplementation((url: string) => {
      if (apiPath(url) === '/api/a') {
        requestACount += 1;
        if (requestACount === 1) return Promise.resolve(jsonResp({}, 401));
        resolveLate401?.(jsonResp({}, 401));
        return Promise.resolve(jsonResp({ data: 'result-a' }));
      }
      if (apiPath(url) === '/api/b') {
        requestBCount += 1;
        return requestBCount === 1 ? late401 : Promise.resolve(jsonResp({ data: 'result-b' }));
      }
      if (apiPath(url) === '/api/auth/refresh') {
        return Promise.resolve(jsonResp({ data: { accessToken: 'fresh-token' } }));
      }
      return Promise.resolve(jsonResp({}));
    });

    await expect(
      Promise.all([apiClient.post('/api/a'), apiClient.post('/api/b')])
    ).resolves.toEqual(['result-a', 'result-b']);

    expect(
      mockFetch.mock.calls.filter(([url]) => apiPath(url) === '/api/auth/refresh')
    ).toHaveLength(1);
    const retryB = mockFetch.mock.calls.find(
      ([url], index) => apiPath(url) === '/api/b' && index > 1
    ) as [string, RequestInit] | undefined;
    expect(new Headers(retryB?.[1].headers).get('Authorization')).toBe('Bearer fresh-token');
  });

  it('expires the session only once when concurrent callers share a failed refresh', async () => {
    const onUnauthorized = vi.fn();
    setAuthCallbacks({ onUnauthorized });
    tokenStorage.set('expired-token');
    mockFetch.mockImplementation((url: string) => {
      if (apiPath(url) === '/api/auth/refresh') return Promise.resolve(jsonResp({}, 401));
      return Promise.resolve(jsonResp({}, apiPath(url) === '/api/auth/logout' ? 200 : 401));
    });

    const results = await Promise.allSettled([apiClient.post('/api/a'), apiClient.post('/api/b')]);

    expect(results.every((result) => result.status === 'rejected')).toBe(true);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(
      mockFetch.mock.calls.filter(([url]) => apiPath(url) === '/api/auth/logout')
    ).toHaveLength(0);
  });

  it('shares one refresh between JSON and raw streaming requests', async () => {
    tokenStorage.set('expired-token');
    const rawResponse = jsonResp({ data: 'raw' });
    mockFetch
      .mockResolvedValueOnce(jsonResp({}, 401))
      .mockResolvedValueOnce(jsonResp({}, 401))
      .mockResolvedValueOnce(jsonResp({ data: { accessToken: 'shared-token' } }))
      .mockResolvedValueOnce(jsonResp({ data: 'json' }))
      .mockResolvedValueOnce(rawResponse);

    const [jsonResult, streamResponse] = await Promise.all([
      apiClient.post('/api/json'),
      authenticatedFetch('/api/stream', { headers: { Accept: 'text/event-stream' } }),
    ]);

    expect(jsonResult).toBe('json');
    expect(streamResponse).toBe(rawResponse);
    expect(
      mockFetch.mock.calls.filter(([url]) => apiPath(url) === '/api/auth/refresh')
    ).toHaveLength(1);

    const replayHeaders = mockFetch.mock.calls
      .slice(-2)
      .map(([, init]) => new Headers(init.headers));
    expect(
      replayHeaders.every((headers) => headers.get('Authorization') === 'Bearer shared-token')
    ).toBe(true);
  });

  it('returns raw responses without parsing their body', async () => {
    const rawResponse = textResp(200);
    mockFetch.mockResolvedValueOnce(rawResponse);

    const result = await authenticatedFetch('/api/raw', {
      headers: { Accept: 'text/event-stream' },
    });

    expect(result).toBe(rawResponse);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});

// ----------------------------------------------------------------------

describe('setAuthCallbacks', () => {
  it('registers callbacks that are triggered by apiClient internals', () => {
    const onUnauthorized = vi.fn();
    setAuthCallbacks({ onUnauthorized });
    // The callback itself is just a reference; verifying it was stored is tested
    // indirectly in the 401 → refresh-failure tests above.
    // Here we verify the registration call itself does not throw.
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
