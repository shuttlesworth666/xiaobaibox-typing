export function sanitizeMaterialText(rawText) {
  if (!rawText) return "";
  // 将分号替换为逗号以便自然断句，然后严格只保留中英文字符、数字、百分号及指定的标点符号 ：:、，,。.（()）《》.?？！!
  const normalized = rawText.replace(/[；;]/g, "，");
  return normalized.replace(/[^\u4e00-\u9fa5\u3007a-zA-Z0-9%：:、，,。.（()）《》\.\?？!！]/g, "");
}
