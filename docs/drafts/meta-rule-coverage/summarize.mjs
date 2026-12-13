// coverage.mjs --json の出力を集計する。語彙を A (前版の基本語彙) / B (前版で追加を見込んだ語彙: months・cycle・interval) /
// P (期間分割・不規則な月集合) に分け、秩父広域 5 市町 (巡回型) を別に数える。
// 使い方: node summarize.mjs out.json
import fs from 'node:fs';
const { results } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const CHI = new Set(['chichibu','minano-town','nagatoro-town','ogano-town','yokoze-town']);
const A = new Set(['weekly','monthly_nth','eligible_nth','weekno_nth(日起点)','weekno_nth(月起点)']);
const B = (k) => !k.includes('不規則') && !k.startsWith('periods') && !A.has(k);
const g = { main: { units:0, A:0, B:0, P:0, small:0, res:0, munis:0, fullA:0, fullAB:0 }, chi: { units:0, A:0, B:0, P:0, small:0, res:0, munis:0 } };
const bk = {};
for (const r of results) {
  const t = CHI.has(r.handle) ? g.chi : g.main; t.munis++; t.units += r.units; t.small += r.small; t.res += r.residual;
  let a=0,b=0,p=0;
  for (const [k, v] of Object.entries(r.kinds)) { if (A.has(k)) a+=v; else if (B(k)) b+=v; else p+=v; bk[k]=(bk[k]||0)+v; }
  t.A+=a; t.B+=b; t.P+=p;
  if (!CHI.has(r.handle)) { if (a===r.units) t.fullA++; if (a+b===r.units) t.fullAB++; }
}
const pct=(x,u)=>(100*x/u).toFixed(1)+'%';
for (const [n,t] of Object.entries(g)) console.log(n, t, 'A', pct(t.A,t.units), 'A+B', pct(t.A+t.B,t.units), 'A+B+P', pct(t.A+t.B+t.P,t.units), '+small', pct(t.A+t.B+t.P+t.small,t.units), 'res', pct(t.res,t.units));
console.log(bk);
