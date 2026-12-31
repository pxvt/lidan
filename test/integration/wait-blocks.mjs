import { JsonRpcProvider } from 'ethers';

const url = process.env.CHAIN_RPC;
for (let i = 0; i < 90; i++) {
  try {
    const res = await fetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
    });
    const { result } = await res.json();
    if (Number(result) > 0) { console.log(`chain ready at block ${Number(result)}`); process.exit(0); }
  } catch { /* not up yet */ }
  await new Promise((r) => setTimeout(r, 2000));
}
console.error('no blocks after 180 s');
process.exit(1);
