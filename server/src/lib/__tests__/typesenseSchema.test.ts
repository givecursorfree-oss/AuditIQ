import { afterEach, describe, expect, it, vi } from 'vitest';

describe('buildCollectionSchema', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('includes embedding field with File Brain model by default', async () => {
    process.env.SEMANTIC_SEARCH_ENABLED = 'true';
    process.env.TYPESENSE_EMBEDDING_MODEL = 'ts/paraphrase-multilingual-mpnet-base-v2';
    process.env.DATABASE_URL = 'mysql://root@localhost:3306/auditiq';
    process.env.JWT_SECRET = 'test-jwt-secret-at-least-32-characters-long';

    const { buildCollectionSchema, DEFAULT_EMBEDDING_MODEL } = await import('../typesense.js');
    const schema = buildCollectionSchema('firm-uuid-1234');
    const embedding = schema.fields.find((f) => f.name === 'embedding');
    expect(embedding).toBeDefined();
    expect(embedding?.type).toBe('float[]');
    expect(embedding?.embed).toMatchObject({
      from: ['original_name', 'content', 'folder', 'category'],
      model_config: { model_name: DEFAULT_EMBEDDING_MODEL },
    });
  });

  it('omits embedding when semantic search disabled', async () => {
    process.env.SEMANTIC_SEARCH_ENABLED = 'false';
    process.env.DATABASE_URL = 'mysql://root@localhost:3306/auditiq';
    process.env.JWT_SECRET = 'test-jwt-secret-at-least-32-characters-long';

    const { buildCollectionSchema } = await import('../typesense.js');
    const schema = buildCollectionSchema('firm-uuid-1234');
    expect(schema.fields.some((f) => f.name === 'embedding')).toBe(false);
  });
});

describe('Typesense index fallback', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('creates a keyword index when the configured model fails', async () => {
    process.env = {
      ...originalEnv,
      SEMANTIC_SEARCH_ENABLED: 'true',
      DATABASE_URL: 'mysql://root@localhost:3306/auditiq',
      JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long',
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response('Model not found', { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ fields: [{ name: 'content' }] }));
    vi.stubGlobal('fetch', fetchMock);

    const { ensureCollection, firmHasEmbeddings } = await import('../typesense.js');
    expect(await ensureCollection('firm')).toEqual({ ready: true, created: true });
    expect(firmHasEmbeddings('firm')).toBe(false);
    expect(JSON.parse(fetchMock.mock.calls[2][1].body).fields).not.toContainEqual(
      expect.objectContaining({ name: 'embedding' }),
    );
  });

  it('preserves the existing keyword index when an in-place embedding upgrade fails', async () => {
    process.env = {
      ...originalEnv,
      SEMANTIC_SEARCH_ENABLED: 'true',
      DATABASE_URL: 'mysql://root@localhost:3306/auditiq',
      JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long',
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ fields: [{ name: 'content' }] }))
      .mockResolvedValueOnce(new Response('Model not found', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    const { ensureCollection, firmHasEmbeddings } = await import('../typesense.js');
    expect(await ensureCollection('firm', true)).toEqual({ ready: true, created: false });
    expect(firmHasEmbeddings('firm')).toBe(false);
    expect(fetchMock.mock.calls.map(([, options]) => options.method)).toEqual([undefined, 'PATCH']);
  });
});
