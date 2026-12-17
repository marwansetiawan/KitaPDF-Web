export function getPositionedLines(items) {
  const positioned = items
    .filter(item => item.str?.trim())
    .map((item, index) => {
      const transform = item.transform || [];
      return {
        text: item.str.trim(),
        x: Number.isFinite(transform[4]) ? transform[4] : 0,
        y: Number.isFinite(transform[5]) ? transform[5] : -index * 12,
        fontSize: Math.max(6, Number(item.height) || 12)
      };
    })
    .sort((left, right) => right.y - left.y || left.x - right.x);

  const lines = [];
  for (const item of positioned) {
    let line = lines.find(candidate =>
      Math.abs(candidate.y - item.y) <= Math.max(2, Math.min(candidate.fontSize, item.fontSize) * 0.45)
    );
    if (!line) {
      line = { y: item.y, fontSize: item.fontSize, items: [] };
      lines.push(line);
    }
    line.items.push(item);
    line.fontSize = Math.max(line.fontSize, item.fontSize);
  }

  return lines
    .sort((left, right) => right.y - left.y)
    .map(line => ({
      text: line.items
        .sort((left, right) => left.x - right.x)
        .map(item => item.text)
        .join(' '),
      fontSize: line.fontSize
    }));
}
