import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Viz402VerifiedPayment } from '@viz402/core';
import {
  createPaymentRequiredResponse,
  MemoryInvoiceStore,
  verifyPayment,
  type ChainReader,
  type InvoiceStore,
} from '@viz402/server';

declare global {
  namespace Express {
    interface Request {
      viz402?: Viz402VerifiedPayment;
    }
  }
}

export interface RequireViz402Options {
  receiver: string;
  rewardAmount: string;
  chain: ChainReader;
  store?: InvoiceStore;
  ttlSeconds?: number;
  historyLimit?: number;
  now?: () => Date;
}

export function requireViz402(options: RequireViz402Options): RequestHandler {
  const store = options.store ?? new MemoryInvoiceStore();
  return async function viz402Middleware(req: Request, res: Response, next: NextFunction) {
    try {
      const header = req.header('X-VIZ402-PAYMENT');
      if (!header) {
        const { response } = await createPaymentRequiredResponse({
          receiver: options.receiver,
          rewardAmount: options.rewardAmount,
          ttlSeconds: options.ttlSeconds,
          now: options.now?.(),
          resource: { method: req.method, url: req.originalUrl },
          store,
        });
        res.status(402).json(response);
        return;
      }

      req.viz402 = await verifyPayment({
        paymentHeader: header,
        store,
        chain: options.chain,
        now: options.now?.(),
        historyLimit: options.historyLimit,
      });
      next();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'VIZ-402 verification failed';
      res.status(402).json({
        x402Version: 1,
        error: message,
      });
    }
  };
}
