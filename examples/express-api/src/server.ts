import express from 'express';
import { requireViz402 } from '@viz402/express';

const app = express();
app.use(express.json());

const chain = {
  async getTransaction(txId: string): Promise<unknown> {
    // Replace with viz-js-lib/RPC lookup.
    throw new Error(`not implemented: ${txId}`);
  },
  async getAccountHistory(account: string, from: number, limit: number): Promise<unknown> {
    // Replace with viz-js-lib/RPC history scan.
    throw new Error(`not implemented: ${account} ${from} ${limit}`);
  },
};

app.post('/api/analyze', requireViz402({
  receiver: 'api-account',
  rewardAmount: '1.000 VIZ',
  chain,
}), (req, res) => {
  res.json({
    ok: true,
    payer: req.viz402?.payer,
    result: 'paid result here',
  });
});

app.listen(3000, () => {
  console.log('VIZ-402 example listening on http://localhost:3000');
});
