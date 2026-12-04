import { POST } from './route';

// Mock external SDKs used by the route
vi.mock('@/lib/db', () => ({
  default: {
    query: vi.fn().mockResolvedValue({
      rows: [
        { page_content: 'Project A' },
        { page_content: 'Project B' },
      ],
    }),
  },
}));

vi.mock('@openrouter/ai-sdk-provider', () => ({
  createOpenRouter: vi.fn().mockReturnValue(
    Object.assign(() => ({ id: 'mock-model' }), {
      textEmbeddingModel: vi.fn().mockReturnValue({ id: 'mock-embedding-model' }),
    })
  ),
}));

vi.mock('ai', async () => {
  const actual = await vi.importActual<typeof import('ai')>('ai');
  return {
    ...actual,
    embed: vi.fn().mockResolvedValue({ embedding: [0.1, 0.2, 0.3] }),
    streamText: vi.fn().mockImplementation(({ messages }) => {
      // Return a minimal mock that provides toUIMessageStreamResponse()
      return {
        toUIMessageStreamResponse: () => new Response('mock-stream', { status: 200 }),
      } as any;
    }),
  };
});

// Mock contentlayer data the route consumes
vi.mock('contentlayer/generated', () => ({
  allPortfolios: [
    { title: 'X', description: 'Dx', skills: ['ts'] },
    { title: 'Y', description: 'Dy', skills: ['react'] },
  ],
}));

describe('POST /api/chat', () => {
  it('returns a Response and status 200', async () => {
    const req = new Request('http://localhost/api/chat', {
      method: 'POST',
      body: JSON.stringify({
        messages: [{ id: '1', role: 'user', parts: [{ type: 'text', text: 'hi' }] }],
      }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res).toBeInstanceOf(Response);
    expect(res.status).toBe(200);
  });
});


