export function evaluateReleaseContext(issue, confluencePages = []) {
  const fields = issue?.fields || {};
  const summary = fields.summary || "Untitled Issue";
  const priority = fields.priority?.name || "Medium";
  const status = fields.status?.name || "In Progress";
  const labels = Array.isArray(fields.labels) ? fields.labels : [];
  const links = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
  const blockers = links.filter(l => (l.type?.inward || "").toLowerCase().includes("block") && l.inwardIssue && l.inwardIssue.fields?.status?.statusCategory?.key !== "done");
  const hasRunbook = confluencePages.some(p => /runbook|deploy|rollback|architecture|spec/i.test(p.title || ""));
  let score = 96;
  const risks = [];
  if (blockers.length > 0) { score -= blockers.length * 22; risks.push({ level: "HIGH", title: blockers.length + " unresolved blocking Jira issue(s)", action: "Resolve or decouple " + blockers.map(b => b.inwardIssue.key).join(", ") + " before release." }); }
  if (!hasRunbook) { score -= 18; risks.push({ level: "MEDIUM", title: "No linked Confluence deployment runbook or rollback spec found", action: "Attach or generate a rollback checklist before promoting to production." }); }
  if (/high|highest|critical/i.test(priority) && status.toLowerCase() !== "done") { score -= 12; risks.push({ level: "MEDIUM", title: "High-severity work item still active (" + priority + ")", action: "Require peer sign-off and canary telemetry check." }); }
  if (!risks.length) { risks.push({ level: "LOW", title: "All cross-product context checks passed", action: "Safe to ship with standard canary monitoring." }); }
  score = Math.max(15, Math.min(99, score));
  const verdict = score >= 80 ? "READY TO SHIP" : (score >= 55 ? "CAUTION · REVIEW CONTEXT" : "HOLD RELEASE · BLOCKERS ACTIVE");
  return { key: issue?.key || "PROJ-1", summary, priority, status, labels, score, verdict, blockerCount: blockers.length, runbookCount: confluencePages.length, hasRunbook, risks, confluencePages: confluencePages.slice(0, 4) };
}