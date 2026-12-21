import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { expect, it, vi } from 'vitest';

const { info, warn } = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn() }));
vi.mock('../logger.js', () => ({ default: { info, warn, error: vi.fn() } }));

import { requestLogger } from '../../middleware/requestLogger.js';

it.each([200, 400])('omits email action query data for HTTP %s', (statusCode) => {
  const req = {
    method: 'GET',
    originalUrl: '/api/leave-mail/action?token=sensitive&other=value',
    get: () => undefined,
  } as unknown as Request;
  const res = Object.assign(new EventEmitter(), { statusCode });

  requestLogger(req, res as unknown as Response, vi.fn());
  res.emit('finish');

  const log = statusCode === 200 ? info : warn;
  expect(log).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({
    url: '/api/leave-mail/action',
  }));
});

it.each(['access', 'info'])('redacts share bearer values from %s paths', (route) => {
  const req = {
    method: 'GET',
    originalUrl: '/api/document-shares/' + route + '/opaque-value',
    get: () => undefined,
  } as unknown as Request;
  const res = Object.assign(new EventEmitter(), { statusCode: 200 });

  requestLogger(req, res as unknown as Response, vi.fn());
  res.emit('finish');

  expect(info).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({
    url: '/api/document-shares/' + route + '/[redacted]',
  }));
});
