import * as ts from "typescript5";

export function parseClass(source: string, fileName = "component.ts"): ts.ClassDeclaration {
  const sourceFile = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const cls = sourceFile.statements.find((statement): statement is ts.ClassDeclaration =>
    ts.isClassDeclaration(statement),
  );
  if (!cls) throw new Error("no class declaration in fixture");
  return cls;
}

export { ts };
