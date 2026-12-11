import Resolver from "@forge/resolver";
import api, { route } from "@forge/api";
import { evaluateReleaseContext } from "./analyzer.js";
const resolver = new Resolver();
async function fetchContext(issueKey) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,priority,status,labels,issuelinks`);
  const issue = res.ok ? await res.json() : { key: issueKey, fields: { summary: "Release Candidate", priority: { name: "High" }, status: { name: "In Progress" }, labels: ["prod"], issuelinks: [] } };
  const kw = (issue.fields?.summary || "release").split(/\s+/).filter(w => w.length > 3).slice(0, 2).join(" ") || "runbook";
  const cRes = await api.asApp().requestJira(route`/rest/api/3/search/jql?jql=text~"${kw}"&maxResults=4&fields=summary`);
  const cData = cRes.ok ? await cRes.json() : { results: [] };
  const pages = (cData.issues || []).map(p => ({ id: p.id, title: p.fields?.summary || p.key, url: "/browse/" + p.key }));
  return evaluateReleaseContext(issue, pages);
}
async function postChecklist(issueKey, customText) {
  const ctx = await fetchContext(issueKey);
  const lines = ["ShipGuard Context AI - Release Readiness: " + ctx.score + "% (" + ctx.verdict + ")", ...(customText ? ["Action: " + customText] : []), ...ctx.risks.map(r => "- [" + r.level + "] " + r.title + " : " + r.action)];
  const body = { body: { type: "doc", version: 1, content: [{ type: "paragraph", content: [{ type: "text", text: lines.join("\n") }] }] } };
  const r = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, { method: "POST", headers: { "Accept": "application/json", "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: r.ok, status: r.status, context: ctx };
}
resolver.define("getContext", async ({ context }) => fetchContext(context.extension.issue.key));
resolver.define("postMitigation", async ({ context, payload }) => postChecklist(context.extension.issue.key, payload?.note || ""));
export const handler = resolver.getDefinitions();
export const rovoAssess = async ({ issueKey }) => fetchContext(issueKey);
export const rovoMitigate = async ({ issueKey, summary }) => postChecklist(issueKey, summary);