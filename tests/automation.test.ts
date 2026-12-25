import { describe, expect, it } from "vitest";
import {
  AUTOMATION_TEMPLATES,
  applyRuleToResult,
  automationRuleSchema,
  automationTestRequestSchema,
  createBlankRule,
  createRuleFromTemplate,
  formatRepeatSchedule,
  formatRuleActions,
  formatRuleIf,
  formatRuleOutputs,
  formatRuleSentence,
  formatRuleSports,
  formatRuleThen,
  formatTrigger,
  parseAutomationAiResult,
  parseStoredRules,
  ruleOutputIds,
  summarizeRule,
  type AutomationRule,
} from "@/lib/automation";

function validRule(overrides: Record<string, unknown> = {}): AutomationRule {
  const template = AUTOMATION_TEMPLATES[0]!;
  return { ...createRuleFromTemplate(template, "rule-1"), ...overrides };
}

describe("automation rule schema", () => {
  it("accepts every example template", () => {
    for (const template of AUTOMATION_TEMPLATES) {
      const rule = createRuleFromTemplate(template, `rule-${template.id}`);
      const parsed = automationRuleSchema.safeParse(rule);
      expect(parsed.success).toBe(true);
    }
  });

  it("rejects a blank rule", () => {
    const parsed = automationRuleSchema.safeParse(createBlankRule("rule-x"));
    expect(parsed.success).toBe(false);
    const messages = parsed.error?.issues.map((issue) => issue.message) ?? [];
    expect(messages).toContain("Give this rule a name.");
    expect(messages).toContain("Describe what the AI should do.");
  });

  it("requires at least one activity action or a repeat recap", () => {
    const noActions = automationRuleSchema.safeParse(
      validRule({
        actions: {
          autoName: false,
          autoDescription: false,
          addTag: false,
          tag: "",
          recap: false,
        },
      }),
    );
    expect(noActions.success).toBe(false);
    expect(noActions.error?.issues[0]?.message).toBe(
      "Turn on at least one action.",
    );

    const missingTag = automationRuleSchema.safeParse(
      validRule({
        actions: {
          autoName: false,
          autoDescription: false,
          addTag: true,
          tag: "",
          recap: false,
        },
      }),
    );
    expect(missingTag.success).toBe(false);
    expect(missingTag.error?.issues[0]?.message).toBe(
      "Enter the tag to add.",
    );

    const repeatNoRecap = automationRuleSchema.safeParse(
      validRule({
        trigger: {
          type: "repeat",
          frequency: "weekly",
          weekday: 1,
          dayOfMonth: 1,
          time: "07:00",
        },
        actions: {
          autoName: false,
          autoDescription: false,
          addTag: false,
          tag: "",
          recap: false,
        },
      }),
    );
    expect(repeatNoRecap.success).toBe(false);
    expect(repeatNoRecap.error?.issues[0]?.message).toBe(
      "Turn on the AI recap or add a planned activity for repeat rules.",
    );
  });

  it("accepts a planned-activity repeat rule with no AI instruction", () => {
    const planRule = createRuleFromTemplate(
      AUTOMATION_TEMPLATES.find((template) => template.id === "plan-tempo-run")!,
      "rule-plan",
    );
    expect(planRule.actions.addPlanned).toBe(true);
    expect(planRule.actions.recap).toBe(false);
    expect(planRule.instruction).toBe("");
    expect(automationRuleSchema.safeParse(planRule).success).toBe(true);
    expect(formatRuleActions(planRule)).toEqual(["Add planned Run: Tempo run"]);
  });

  it("validates planned-activity fields and trigger", () => {
    const planRule = createRuleFromTemplate(
      AUTOMATION_TEMPLATES.find((template) => template.id === "plan-strength")!,
      "rule-plan",
    );
    const missingName = automationRuleSchema.safeParse({
      ...planRule,
      actions: { ...planRule.actions, planName: "   " },
    });
    expect(missingName.success).toBe(false);
    expect(missingName.error?.issues[0]?.message).toBe(
      "Add a name for the planned activity.",
    );

    const badSport = automationRuleSchema.safeParse({
      ...planRule,
      actions: { ...planRule.actions, planSport: "NotASport" },
    });
    expect(badSport.success).toBe(false);
    expect(badSport.error?.issues[0]?.message).toBe(
      "Choose the sport for the planned activity.",
    );

    const activityTrigger = automationRuleSchema.safeParse({
      ...validRule(),
      actions: { ...validRule().actions, addPlanned: true, planName: "Tempo run" },
    });
    expect(activityTrigger.success).toBe(false);
    expect(
      activityTrigger.error?.issues.map((issue) => issue.message),
    ).toContain("Planned activities run on a repeat schedule.");
  });

  it("defaults planned-activity fields for rules saved before they existed", () => {
    const legacy = validRule();
    const parsed = automationRuleSchema.safeParse({
      ...legacy,
      actions: {
        autoName: true,
        autoDescription: false,
        addTag: false,
        tag: "",
        recap: false,
      },
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.actions.addPlanned).toBe(false);
    expect(parsed.data.actions.planName).toBe("");
    expect(parsed.data.actions.planSport).toBe("Run");
    expect(parsed.data.actions.planDurationMinutes).toBe(45);
    expect(parsed.data.actions.planDistanceKm).toBe(0);
    expect(parsed.data.actions.planLoad).toBe(0);
    expect(parsed.data.actions.planTime).toBe("07:00");
    expect(parsed.data.actions.planDayOffset).toBe(0);
  });

  it("accepts a shoe-only rule and validates the gear ID", () => {
    const actions = {
      autoName: false,
      autoDescription: false,
      addTag: false,
      tag: "",
      recap: false,
      autoShoe: true,
      shoeId: "g1234567",
      shoeName: "Pegasus 41",
    };
    expect(automationRuleSchema.safeParse(validRule({ actions })).success).toBe(
      true,
    );

    const missingGear = automationRuleSchema.safeParse(
      validRule({ actions: { ...actions, shoeId: "" } }),
    );
    expect(missingGear.success).toBe(false);
    expect(missingGear.error?.issues[0]?.message).toBe(
      "Choose a shoe or enter a Strava gear ID.",
    );

    const badGear = automationRuleSchema.safeParse(
      validRule({ actions: { ...actions, shoeId: "g 123" } }),
    );
    expect(badGear.success).toBe(false);
    expect(badGear.error?.issues[0]?.message).toBe(
      "Use letters, numbers, dashes, or underscores for the gear ID.",
    );
  });

  it("does not need an instruction for a shoe-only rule", () => {
    const shoeActions = {
      autoName: false,
      autoDescription: false,
      addTag: false,
      tag: "",
      recap: false,
      autoShoe: true,
      shoeId: "g1234567",
      shoeName: "Pegasus 41",
    };
    const shoeOnly = automationRuleSchema.safeParse(
      validRule({ instruction: "", actions: shoeActions }),
    );
    expect(shoeOnly.success).toBe(true);

    const aiWithEmptyInstruction = automationRuleSchema.safeParse(
      validRule({
        instruction: "   ",
        actions: { ...shoeActions, autoShoe: false, autoName: true },
      }),
    );
    expect(aiWithEmptyInstruction.success).toBe(false);
    expect(
      aiWithEmptyInstruction.error?.issues.map((issue) => issue.message),
    ).toContain("Describe what the AI should do.");

    const recapWithEmptyInstruction = automationRuleSchema.safeParse(
      validRule({
        instruction: "",
        trigger: {
          type: "repeat",
          frequency: "weekly",
          weekday: 1,
          dayOfMonth: 1,
          time: "07:00",
        },
        actions: { ...shoeActions, autoShoe: false, recap: true },
      }),
    );
    expect(recapWithEmptyInstruction.success).toBe(false);
  });

  it("defaults the shoe fields for rules saved before Strava existed", () => {
    const legacy = validRule();
    const parsed = automationRuleSchema.safeParse({
      ...legacy,
      actions: {
        autoName: true,
        autoDescription: false,
        addTag: false,
        tag: "",
        recap: false,
      },
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.actions.autoShoe).toBe(false);
    expect(parsed.data.actions.shoeId).toBe("");
    expect(parsed.data.actions.shoeName).toBe("");
  });

  it("describes a gear action in rule summaries", () => {
    const rule = validRule({
      actions: {
        autoName: false,
        autoDescription: false,
        addTag: false,
        tag: "",
        recap: false,
        autoShoe: true,
        shoeId: "g1234567",
        shoeName: "Pegasus 41",
      },
    });
    expect(formatRuleActions(rule)).toContain('Assign gear "Pegasus 41"');
  });

  it("validates the AI preview request body", () => {
    const rule = validRule();
    const parsed = automationTestRequestSchema.safeParse({
      rule,
      activity: {
        id: "demo-run-1",
        name: "Morning Run",
        type: "Run",
        date: "2026-12-17",
        startedAt: "2026-12-17T07:00:00",
        distanceMeters: 6000,
        movingTimeSeconds: 1800,
        averageSpeedMps: 3.33,
        averageHeartRate: 147,
        trainingLoad: 44,
      },
      units: "metric",
    });
    expect(parsed.success).toBe(true);
  });

  it("asks repeat rules for a period of activities instead of one activity", () => {
    const recapRule = createRuleFromTemplate(
      AUTOMATION_TEMPLATES.find((template) => template.id === "weekly-recap")!,
      "rule-recap",
    );
    const activity = {
      id: "demo-run-1",
      name: "Morning Run",
      type: "Run",
      date: "2026-12-17",
      startedAt: "2026-12-17T07:00:00",
      distanceMeters: 6000,
      movingTimeSeconds: 1800,
      averageSpeedMps: 3.33,
      averageHeartRate: 147,
      trainingLoad: 44,
    };

    const single = automationTestRequestSchema.safeParse({
      rule: recapRule,
      activity,
      units: "metric",
    });
    expect(single.success).toBe(false);
    expect(single.error?.issues[0]?.message).toBe(
      "Add at least one activity from the period to test this recap.",
    );

    const period = automationTestRequestSchema.safeParse({
      rule: recapRule,
      activities: [activity, { ...activity, id: "demo-run-2" }],
      periodStart: "2026-12-12",
      periodEnd: "2026-12-18",
      units: "metric",
    });
    expect(period.success).toBe(true);

    const activityRuleWithoutActivity = automationTestRequestSchema.safeParse({
      rule: validRule(),
      units: "metric",
    });
    expect(activityRuleWithoutActivity.success).toBe(false);
  });
});

describe("automation display helpers", () => {
  it("formats triggers, including weekly and monthly repeats", () => {
    expect(formatTrigger({ type: "activity" })).toBe(
      "When a new activity arrives",
    );
    expect(
      formatRepeatSchedule({
        type: "repeat",
        frequency: "weekly",
        weekday: 1,
        dayOfMonth: 1,
        time: "07:00",
      }),
    ).toBe("Every Monday at 07:00");
    expect(
      formatRepeatSchedule({
        type: "repeat",
        frequency: "monthly",
        weekday: 1,
        dayOfMonth: 15,
        time: "06:30",
      }),
    ).toBe("Every month on day 15 at 06:30");
    expect(formatRuleSports([])).toBe("Any sport");
    expect(formatRuleSports(["run", "ride"])).toBe("Run, Ride");
  });

  it("summarizes actions and whole rules", () => {
    const nameRule = createRuleFromTemplate(
      AUTOMATION_TEMPLATES.find((template) => template.id === "name-runs")!,
      "r1",
    );
    expect(formatRuleActions(nameRule)).toEqual(["Rename with AI"]);

    const tagRule = createRuleFromTemplate(
      AUTOMATION_TEMPLATES.find((template) => template.id === "tag-intervals")!,
      "r2",
    );
    expect(formatRuleActions(tagRule)).toEqual(['Add tag "intervals"']);

    const recapRule = createRuleFromTemplate(
      AUTOMATION_TEMPLATES.find((template) => template.id === "weekly-recap")!,
      "r3",
    );
    expect(formatRuleActions(recapRule)).toEqual(["Write an AI recap"]);
    expect(summarizeRule(recapRule)).toBe(
      "Every Monday at 07:00 · Any sport · Write an AI recap",
    );
  });
});

describe("automation storage parsing", () => {
  it("keeps valid rules and drops bad data", () => {
    const good = validRule();
    expect(parseStoredRules(null)).toEqual([]);
    expect(parseStoredRules("not json")).toEqual([]);
    expect(parseStoredRules('{"rules":[]}')).toEqual([]);

    const raw = JSON.stringify([
      good,
      { ...good, id: "", name: "No id" },
      { ...good, id: "bad-trigger", trigger: { type: "never" } },
      "nonsense",
    ]);
    const parsed = parseStoredRules(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.id).toBe("rule-1");
  });
});

describe("automation AI result parsing", () => {
  it("reads plain JSON and fenced JSON", () => {
    const plain = parseAutomationAiResult(
      '{"name":"Sunrise shakeout","description":null,"tag":null,"recap":null}',
    );
    expect(plain).toEqual({
      name: "Sunrise shakeout",
      description: null,
      tag: null,
      recap: null,
    });

    const fenced = parseAutomationAiResult(
      '```json\n{"name":"Tempo run","description":"Steady effort.","tag":"#tempo","recap":null}\n```',
    );
    expect(fenced?.tag).toBe("tempo");
    expect(fenced?.description).toBe("Steady effort.");

    const wrapped = parseAutomationAiResult(
      'Here you go: {"name":"Long run","description":null,"tag":null,"recap":null}',
    );
    expect(wrapped?.name).toBe("Long run");
  });

  it("returns null for unusable answers", () => {
    expect(parseAutomationAiResult("")).toBeNull();
    expect(parseAutomationAiResult("no json here")).toBeNull();
    expect(parseAutomationAiResult("[]")).toBeNull();
    expect(
      parseAutomationAiResult(
        '{"name":null,"description":null,"tag":null,"recap":null}',
      ),
    ).toBeNull();
  });

  it("applies the rule toggles to the parsed result", () => {
    const nameRule = createRuleFromTemplate(
      AUTOMATION_TEMPLATES.find((template) => template.id === "name-runs")!,
      "r1",
    );
    const applied = applyRuleToResult(nameRule, {
      name: "Sunrise 6K",
      description: "A nice run.",
      tag: "run",
      recap: "Best week yet.",
    });
    expect(applied).toEqual({
      name: "Sunrise 6K",
      description: null,
      tag: null,
      recap: null,
    });

    const tagRule = createRuleFromTemplate(
      AUTOMATION_TEMPLATES.find((template) => template.id === "tag-intervals")!,
      "r2",
    );
    const tagged = applyRuleToResult(tagRule, {
      name: null,
      description: null,
      tag: "workout",
      recap: null,
    });
    expect(tagged.tag).toBe("intervals");
    expect(tagged.name).toBeNull();
  });
});

describe("automation outputs and if/then summary", () => {
  function ruleFrom(id: string): AutomationRule {
    const rule = AUTOMATION_TEMPLATES.find((template) => template.id === id);
    if (!rule) throw new Error(`Missing template ${id}`);
    return createRuleFromTemplate(rule, id);
  }

  it("lists only the destinations a rule writes to", () => {
    expect(ruleOutputIds(ruleFrom("name-runs"))).toEqual([
      "strava",
      "intervals",
    ]);
    expect(ruleOutputIds(ruleFrom("mark-commutes"))).toEqual([
      "strava",
      "intervals",
    ]);
    expect(ruleOutputIds(ruleFrom("weekly-recap"))).toEqual(["zone2"]);
    expect(ruleOutputIds(ruleFrom("plan-tempo-run"))).toEqual([
      "zone2",
      "googleCalendar",
      "intervals",
    ]);
    expect(formatRuleOutputs(ruleFrom("plan-tempo-run"))).toEqual([
      "Zone2 calendar",
      "Google Calendar",
      "intervals.icu",
    ]);
  });

  it("covers switch-type rules on Strava and intervals.icu", () => {
    expect(formatRuleThen(ruleFrom("set-trail-type"))).toBe(
      "set the type to Trail run",
    );
    expect(formatRuleOutputs(ruleFrom("set-trail-type"))).toEqual([
      "Strava",
      "intervals.icu",
    ]);
  });

  it("builds a readable if/then sentence", () => {
    expect(formatRuleIf(ruleFrom("name-runs"))).toBe(
      "When a new run activity arrives",
    );
    expect(formatRuleThen(ruleFrom("name-runs"))).toBe("rename it with AI");
    expect(formatRuleSentence(ruleFrom("name-runs"))).toBe(
      "When a new run activity arrives, then rename it with AI.",
    );
    expect(formatRuleSentence(ruleFrom("weekly-recap"))).toBe(
      "Every Monday at 07:00, then write an AI recap.",
    );
    expect(formatRuleThen(ruleFrom("plan-tempo-run"))).toBe(
      "add a planned run called “Tempo run”",
    );
  });
});
