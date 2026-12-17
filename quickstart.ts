import { EchoModelProvider, OmegaRuntime, ProviderRegistry, SkillRegistry, ToolRegistry, type AgentSpec } from "@future-agi/omega-core";
import agentJson from "./omega.agent.json" with { type: "json" };
import { apiNightwatchTools } from "./tools.js";
import { apiNightwatchSkills } from "./skills.js";

const agent = agentJson as AgentSpec;
const providers = new ProviderRegistry().register(new EchoModelProvider());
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
const runtime = new OmegaRuntime({ providers, tools, skills });

const output = await runtime.run(agent, {
  input: "Inspect the call-center API contract. If it has one reproducible drift finding, explain the evidence and request a bounded Tirion repair, then verify it.",
  sessionId: `local-${Date.now()}`,
  userId: "local-user",
  workspaceId: "api-nightwatch"
});

console.log(output.content);
console.error("Next: omega dev opens Studio, where you can run this agent and see each step.");
