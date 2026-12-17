import { defineSkill } from "@future-agi/omega-core";

export const apiNightwatchSkills = [
  defineSkill({
    name: "contract-drift-triage",
    version: "1.0.0",
    description: "Use reproducible OpenAPI and HTTP evidence to classify one contract mismatch.",
    instructions: "Start with audit_api_contract. Cite the exact method, path, status, and mismatched field. Do not infer a fix from a vague symptom; use the contract and live response. If there are no findings, report that and do not edit code.",
    metadata: { project: "api-nightwatch" }
  }),
  defineSkill({
    name: "bounded-tirion-repair",
    version: "1.0.0",
    description: "Delegate one verified API drift fix to Tirion without publishing it.",
    instructions: "Pass only one concrete finding to ask_tirion_to_repair. The tool may edit only src/api.ts. Never commit, push, merge, or broaden the scope. If Tirion asks for permissions or cannot safely proceed, stop and report the blocker.",
    metadata: { project: "api-nightwatch" }
  }),
  defineSkill({
    name: "checkpoint-and-morning-report",
    version: "1.0.0",
    description: "Keep work resumable and give a truthful, evidence-linked handoff.",
    instructions: "Report each completed stage and its result. After a repair, call verify_api_contract and do not mark the issue resolved unless it returns passed=true. Preserve unresolved work as pending for the next run. The report must distinguish model claims from tool evidence and say what needs human review.",
    metadata: { project: "api-nightwatch" }
  }),
  defineSkill({
    name: "sonar-gate-triage",
    version: "1.0.0",
    description: "Use live SonarQube issues, analysis revisions, and the unchanged main-branch quality gate as evidence.",
    instructions: "Call list_sonar_issues and verify_sonar_quality_gate. Treat their output as authoritative evidence only for the reported project and revision. A gate pass is current only when the Sonar analysis revision equals local HEAD and sourceTreeClean is true; the reader excludes generated run artifacts and the untracked assessment copy. Never edit quality gate conditions, mark issues resolved manually, or claim that an older analysis verifies uncommitted source changes.",
    metadata: { project: "api-nightwatch" }
  })
];
