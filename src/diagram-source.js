// Compatibility is applied only to the rendering copy. The original code remains visible.
export function diagramSource(source) {
  let code=source.replace(/%%\{[\s\S]*?\}%%/g,'').replace(/^---\s*\n[\s\S]*?\n---\s*\n/,'');
  if (/^\s*(?:flowchart|graph)\b/.test(code)) {
    code=code.replace(/\{\s+"([^"\n]*)"\s*\}/g,'{"$1"}').replace(/\[(?!["\[])([^"\]\n]*[()][^"\]\n]*)\]/g,'["$1"]');
    if (/^\s*style\[/m.test(code)) code=code.replace(/\bstyle(?=\[|\s*--)/g,'study_style');
  }
  if (/^\s*erDiagram\b/.test(code)) code=code.replace(/(?<!["\w])CLASS(?!["\w])/g,'"CLASS"');
  return code;
}
