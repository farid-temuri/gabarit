import { parseSkill } from "../src/orchestrator/orchestrator.ts";

const dir = Bun.argv[2];
if (!dir) throw new Error("usage: bun scripts/build-pack.ts skills/<pack>");
const entries = new Set<string>();
for (const rel of new Bun.Glob("*.rails.yaml").scanSync({ cwd: dir })) {
  for (const step of (await parseSkill(`${dir}/${rel}`, dir)).steps)
    if (step.kind === "script")
      for (const arg of step.run)
        if (/^dist\/[\w-]+\.js$/.test(arg)) entries.add(`${dir}/scripts/${arg.slice(5, -3)}.ts`);
}
if (entries.size) {
  const r = await Bun.build({
    entrypoints: [...entries],
    outdir: `${dir}/dist`,
    target: "bun",
    minify: true,
    splitting: true,
  });
  if (!r.success) throw new AggregateError(r.logs, `build of ${dir} failed`);
  console.log(`built ${entries.size} scripts into ${dir}/dist`);
}
