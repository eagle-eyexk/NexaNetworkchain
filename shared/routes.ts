import { z } from 'zod';
import { insertUserSchema, insertTransactionSchema, transactions, blocks, wallets, contracts } from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
  unauthorized: z.object({
    message: z.string(),
  }),
};

export const api = {
  chain: {
    stats: {
      method: 'GET' as const,
      path: '/api/chain/stats',
      responses: {
        200: z.object({
          height: z.number(),
          circulatingSupply: z.number(),
          transactionCount: z.number(),
          lastBlockTime: z.string().nullable(),
          tps: z.number(),
        }),
      },
    },
    blocks: {
      method: 'GET' as const,
      path: '/api/chain/blocks',
      input: z.object({
        limit: z.coerce.number().optional().default(10),
        cursor: z.coerce.number().optional(),
      }).optional(),
      responses: {
        200: z.array(z.custom<typeof blocks.$inferSelect>()),
      },
    },
    block: {
      method: 'GET' as const,
      path: '/api/chain/blocks/:hash',
      responses: {
        200: z.custom<typeof blocks.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
  },
  wallet: {
    me: {
      method: 'GET' as const,
      path: '/api/wallet/me',
      responses: {
        200: z.custom<typeof wallets.$inferSelect>(),
        401: errorSchemas.unauthorized,
        404: errorSchemas.notFound, // Wallet not created yet
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/wallet/create',
      responses: {
        201: z.custom<typeof wallets.$inferSelect>(),
        401: errorSchemas.unauthorized,
        409: z.object({ message: z.string() }), // Already exists
      },
    },
    transfer: {
      method: 'POST' as const,
      path: '/api/wallet/transfer',
      input: z.object({
        toAddress: z.string(),
        amount: z.number().min(0.000001),
        data: z.any().optional(),
      }),
      responses: {
        201: z.custom<typeof transactions.$inferSelect>(),
        400: errorSchemas.validation,
        401: errorSchemas.unauthorized,
      },
    },
    transactions: {
      method: 'GET' as const,
      path: '/api/wallet/transactions',
      responses: {
        200: z.array(z.custom<typeof transactions.$inferSelect>()),
        401: errorSchemas.unauthorized,
      },
    },
  },
  faucet: {
    drip: {
      method: 'POST' as const,
      path: '/api/faucet/drip',
      responses: {
        200: z.object({ amount: z.number(), txHash: z.string() }),
        400: z.object({ message: z.string() }),
      },
    },
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}

export type ChainStats = z.infer<typeof api.chain.stats.responses[200]>;
