/** A bounded work list derived from observed issues, never model-invented tasks. */
export function nextActions(issues) {
  return [...(issues || [])].filter(i => ['blocking', 'warning'].includes(i.severity) && i.confidence !== 'insufficient' && i.fix && i.verify)
    .sort((a, b) => (a.severity === 'blocking' ? 0 : 1) - (b.severity === 'blocking' ? 0 : 1) || (a.confidence === 'confirmed' ? 0 : 1) - (b.confidence === 'confirmed' ? 0 : 1))
    .slice(0, 3);
}

export function verificationLabel(summary) {
  const v = summary?.verification;
  if (!v) return '此记录缺少验证范围，请重新检测建立可复检的基线。';
  if (!v.pageComplete) return '未取得完整的正常页面；数据不足不代表通过，请先恢复采集。';
  const statuses = Object.values(v.rules || {});
  const complete = statuses.filter(s => s === 'complete').length;
  return `已完成 ${complete}/${statuses.length} 类检查。其余检查尚有数据缺口；通过项仅适用于本次已采集范围。`;
}
