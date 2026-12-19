const { steps } = await Bun.stdin.json();
const s: string = steps.summary.summary;
if (s.length > 120) console.log(JSON.stringify({ retry: `summary is ${s.length} chars, limit is 120` }));
else console.log(JSON.stringify({ summary: s, ...steps.stats }));
