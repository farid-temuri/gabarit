import { builtinModules } from "node:module";

const NODE_BUILTINS = new Set(builtinModules);
const SCREAMING = /^[A-Z][A-Z0-9_]*$/;

export default {
  meta: { name: "gabarit" },
  rules: {
    "no-comments": {
      create(context: any) {
        return {
          Program() {
            for (const c of context.sourceCode.getAllComments()) {
              if (c.type === "Shebang") continue;
              context.report({ loc: c.loc, message: "Comments are only allowed in utils.ts, consts.ts and *.d.ts." });
            }
          },
        };
      },
    },
    "bun-only": {
      create(context: any) {
        return {
          ImportDeclaration(node: any) {
            const from: string = node.source.value;
            if (from.startsWith("node:") || NODE_BUILTINS.has(from)) {
              context.report({ node, message: `Use Bun APIs instead of "${from}".` });
            }
          },
        };
      },
    },
    "types-in-dts": {
      create(context: any) {
        const report = (node: any) =>
          context.report({ node, message: "Declare types in the part's types.d.ts, not here." });
        return { TSTypeAliasDeclaration: report, TSInterfaceDeclaration: report };
      },
    },
    "consts-in-consts": {
      create(context: any) {
        return {
          VariableDeclaration(node: any) {
            const top = node.parent.type === "Program" || node.parent.parent?.type === "Program";
            if (node.kind !== "const" || !top) return;
            for (const d of node.declarations) {
              if (d.id.type === "Identifier" && SCREAMING.test(d.id.name)) {
                context.report({ node: d, message: `Move ${d.id.name} to the part's consts.ts.` });
              }
            }
          },
        };
      },
    },
  },
};
