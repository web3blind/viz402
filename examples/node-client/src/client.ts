import viz from 'viz-js-lib';
import { fetchWithViz402 } from '@viz402/client';

const response = await fetchWithViz402('https://api.example.com/api/analyze', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ text: 'hello' }),
}, {
  payer: 'alice',
  regularWif: '[REDACTED]',
  maxEnergy: 500,
  viz,
});

console.log(await response.text());
