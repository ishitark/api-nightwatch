import { createProviderFromModel, OmegaRuntime, ProviderRegistry, SkillRegistry, ToolRegistry, type AgentSpec } from "@future-agi/omega-core";
import agentJson from "./omega.agent.json" with { type: "json" };
import { apiNightwatchTools } from "./tools.js";
import { apiNightwatchSkills } from "./skills.js";

const agent = agentJson as AgentSpec;
const agentArgs = process.argv.slice(2);
const repairEnabled = agentArgs.includes("--repair");
process.env.NIGHTWATCH_REPAIR_ENABLED = repairEnabled ? "1" : "0";
if (!agent.model || agent.model === "echo") {
  throw new Error("Set a hosted model in omega.agent.json before running API Nightwatch.");
}

const providers = new ProviderRegistry().register(createProviderFromModel(agent.model));
const tools = new ToolRegistry();
for (const tool of apiNightwatchTools) {
  tools.register(tool);
}
// The spec's skills are registered too: a spec that declares a skill nothing registers is blocked
// by the agent contract, so the generated app must supply every capability its own spec names.
const skills = new SkillRegistry();
for (const skill of apiNightwatchSkills) {
  skills.register(skill);
}
const runBudgetUsd = Number(process.env.NIGHTWATCH_RUN_BUDGET_USD ?? "0.05");
if (!Number.isFinite(runBudgetUsd) || runBudgetUsd <= 0 || runBudgetUsd > 0.5) {
  throw new Error("NIGHTWATCH_RUN_BUDGET_USD must be greater than $0 and no more than $0.50.");
}
const runtime = new OmegaRuntime({
  providers,
  tools,
  skills,
  spendBudget: {
    maxRunUsd: runBudgetUsd,
    mode: "block",
    reserveOutputTokens: 1024,
    // Conservative reference rates for Gemini 3.5 Flash Lite; this estimates usage, not the invoice.
    priceTable: {
      [agent.model]: { inputPerMillionUsd: 0.3, outputPerMillionUsd: 2.5, cacheReadPerMillionUsd: 0.03 }
    }
  }
});

const output = await runtime.run(agent, {
  input: agentArgs.filter((arg) => arg !== "--repair").join(" ") || "Read-only status check: call audit_api_contract, list_sonar_issues, and verify_sonar_quality_gate. Report exact tool evidence and do not request a repair.",
  sessionId: `local-${Date.now()}`,
  userId: "local-user",
  workspaceId: "api-nightwatch"
});

console.log(output.content);
console.log(JSON.stringify({ toolResults: output.toolResults, usage: output.usage }, null, 2));
