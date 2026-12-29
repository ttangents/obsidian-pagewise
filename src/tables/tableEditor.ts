import type { Editor } from "obsidian";
import { isTableLine, parseTable, serializeTable, type TableModel } from "./tableModel";

export interface TableContext {
  column: number;
  columnEnd: number;
  bodyRow: number | null;
}

export interface LocatedTable {
  startLine: number;
  endLine: number;
  model: TableModel;
  context: TableContext;
}

export function locateTable(editor: Editor): LocatedTable | null {
  const cursor = editor.getCursor();
  if (!isTableLine(editor.getLine(cursor.line))) return null;
  let startLine = cursor.line;
  while (startLine > 0 && isTableLine(editor.getLine(startLine - 1))) startLine -= 1;
  let endLine = cursor.line;
  while (endLine < editor.lineCount() - 1 && isTableLine(editor.getLine(endLine + 1))) endLine += 1;
  const lines: string[] = [];
  for (let line = startLine; line <= endLine; line += 1) lines.push(editor.getLine(line));
  const model = parseTable(lines);
  if (!model) return null;
  const relative = cursor.line - startLine;
  const from = clampToBlock(editor.getCursor("from"), startLine, endLine, editor);
  const to = clampToBlock(editor.getCursor("to"), startLine, endLine, editor);
  const columnFrom = columnAt(editor.getLine(from.line), from.ch, model.header.length);
  const columnTo = columnAt(editor.getLine(to.line), to.ch, model.header.length);
  return {
    startLine,
    endLine,
    model,
    context: {
      column: Math.min(columnFrom, columnTo),
      columnEnd: Math.max(columnFrom, columnTo),
      bodyRow: relative >= 2 && relative - 2 < model.rows.length ? relative - 2 : null,
    },
  };
}

function clampToBlock(
  pos: { line: number; ch: number },
  startLine: number,
  endLine: number,
  editor: Editor
): { line: number; ch: number } {
  if (pos.line < startLine) return { line: startLine, ch: 0 };
  if (pos.line > endLine) return { line: endLine, ch: editor.getLine(endLine).length };
  return pos;
}

export function applyTableEdit(
  editor: Editor,
  transform: (model: TableModel, context: TableContext) => TableModel | null
): void {
  const located = locateTable(editor);
  if (!located) return;
  const next = transform(located.model, located.context);
  if (!next) return;
  replaceTable(editor, located, serializeTable(next));
}

export function deleteTable(editor: Editor): void {
  const located = locateTable(editor);
  if (!located) return;
  const afterEnd = located.endLine < editor.lineCount() - 1;
  editor.replaceRange(
    "",
    { line: located.startLine, ch: 0 },
    afterEnd
      ? { line: located.endLine + 1, ch: 0 }
      : { line: located.endLine, ch: editor.getLine(located.endLine).length }
  );
  editor.setCursor({ line: Math.min(located.startLine, editor.lineCount() - 1), ch: 0 });
}

function replaceTable(editor: Editor, located: LocatedTable, lines: string[]): void {
  const cursor = editor.getCursor();
  editor.replaceRange(
    lines.join("\n"),
    { line: located.startLine, ch: 0 },
    { line: located.endLine, ch: editor.getLine(located.endLine).length }
  );
  const line = Math.min(cursor.line, located.startLine + lines.length - 1);
  editor.setCursor({ line, ch: Math.min(cursor.ch, editor.getLine(line).length) });
}

function columnAt(lineText: string, ch: number, columnCount: number): number {
  const before = lineText.slice(0, ch);
  let pipes = 0;
  for (let i = 0; i < before.length; i += 1) {
    if (before[i] === "\\") {
      i += 1;
      continue;
    }
    if (before[i] === "|") pipes += 1;
  }
  const leadingPipe = /^\s*\|/.test(lineText) ? 1 : 0;
  return Math.max(0, Math.min(columnCount - 1, pipes - leadingPipe));
}
