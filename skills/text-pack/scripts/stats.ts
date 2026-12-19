const { input } = await Bun.stdin.json();
const words = input.text.split(/\s+/).filter(Boolean).length;
const sentences = input.text.split(/[.!?]+/).filter((s: string) => s.trim()).length;
console.log(JSON.stringify({ words, sentences }));
