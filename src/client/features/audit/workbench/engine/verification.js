/** Persisted evidence about what this run actually verified, not merely invoked. */
export function createVerification(ctx, rules = {}) {
  const page = ctx.page;
  const pageComplete = !!(page && ctx.doc && page.status >= 200 && page.status < 300 && page.isHtml !== false && !page.truncated);
  const resources = Object.fromEntries(Object.entries(ctx.urlChecks || {}).map(([url, r]) => [url, {
    ok: r?.ok === true && Number.isInteger(r.status), status: r?.status ?? null
  }]));
  return { version: 1, pageComplete, url: page?.finalUrl || ctx.inputUrl || null,
    device: ctx.device || 'desktop', ruleVersion: ctx.ruleVersion || null,
    rules: { ...rules }, resources };
}

export function comparisonOptions(verification) {
  const known = verification?.version === 1 && verification.rules && typeof verification.rules === 'object';
  return {
    collectFailed: !known || verification.pageComplete !== true,
    ruleCoverage: new Set(known ? Object.keys(verification.rules).filter(id => verification.rules[id] === 'complete') : []),
    resources: known ? verification.resources || {} : {},
    reason: !known ? '历史快照没有保存验证范围，需重新检测建立基线。' : !verification.pageComplete ? '页面未完整采集，本次不能确认旧问题已解决。' : ''
  };
}

export function ruleStatus(id, ctx, produced, failed) {
  if (failed) return 'failed';
  if (!ctx.page || !ctx.doc) return 'failed';
  if (id === 'linkstate') {
    const checks = ctx.urlChecks;
    const expected = ctx.expectedUrls || Object.keys(checks || {});
    if (!checks && expected.length !== 0) return 'failed';
    if (!checks && ctx.expectedUrls == null) return 'skipped';
    if (expected.some(url => !checks?.[url]?.ok || !Number.isInteger(checks[url].status))) return 'partial';
  }
  if (id === 'index' && (!ctx.site?.robots?.ok || ctx.site.robots.status >= 500)) return 'partial';
  if (id === 'site' && (!ctx.site || !ctx.site.robots?.ok)) return 'partial';
  if (produced.some(i => i.confidence === 'insufficient')) return 'partial';
  return 'complete';
}
