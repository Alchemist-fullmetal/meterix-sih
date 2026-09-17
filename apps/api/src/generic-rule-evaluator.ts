export type GenericRuleOperator =
  | "BOOLEAN_REQUIRED" | "ENUM_MATCH" | "RANGE" | "MIN" | "MAX"
  | "ABS_ERROR_LE" | "PERCENT_ERROR_LE" | "LOOKUP_TABLE" | "PIECEWISE_LIMIT"
  | "FORMULA" | "REPEATABILITY_LIMIT" | "MANUAL_OBSERVATION" | "MANUAL_REVIEW"
  | "DEDICATED_EVALUATOR";

export interface GenericEvaluationRule {
  code: string;
  operator: GenericRuleOperator;
  config?: Record<string, unknown>;
  reviewStatus?: "STRUCTURED" | "REVIEWED" | "ACTIVE" | string;
  sourceLocator?: string | null;
}

export interface GenericEvaluationResult {
  status: "PASS" | "FAIL" | "MANUAL_REVIEW" | "UNSUPPORTED";
  calculatedValue?: number | string | boolean | null;
  limit?: unknown;
  explanation: string;
}

function finite(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function evaluateGenericRule(rule: GenericEvaluationRule, inputs: Record<string, unknown>): GenericEvaluationResult {
  const cfg = rule.config ?? {};
  const inputKey = String(cfg.input ?? cfg.valueInput ?? "value");
  const value = inputs[inputKey];
  switch (rule.operator) {
    case "MANUAL_OBSERVATION":
    case "MANUAL_REVIEW":
      return { status: "MANUAL_REVIEW", explanation: "This source-derived check requires an authorized Officer/human decision." };
    case "DEDICATED_EVALUATOR":
      return { status: "UNSUPPORTED", explanation: "This rule is handled by a dedicated instrument evaluator." };
    case "BOOLEAN_REQUIRED": {
      const expected = cfg.expected == null ? true : Boolean(cfg.expected);
      return { status: value === expected ? "PASS" : "FAIL", calculatedValue: Boolean(value), limit: expected, explanation: `Expected ${inputKey}=${expected}.` };
    }
    case "ENUM_MATCH": {
      const allowed = Array.isArray(cfg.allowed) ? cfg.allowed.map(String) : [];
      return { status: allowed.includes(String(value)) ? "PASS" : "FAIL", calculatedValue: String(value), limit: allowed, explanation: `Value must match one of the configured source-reviewed values.` };
    }
    case "MIN": {
      const n = finite(value), min = finite(cfg.min);
      if (n == null || min == null) return { status: "UNSUPPORTED", explanation: "Numeric MIN rule is missing a numeric input or limit." };
      return { status: n >= min ? "PASS" : "FAIL", calculatedValue: n, limit: min, explanation: `${inputKey} must be at least ${min}.` };
    }
    case "MAX": {
      const n = finite(value), max = finite(cfg.max);
      if (n == null || max == null) return { status: "UNSUPPORTED", explanation: "Numeric MAX rule is missing a numeric input or limit." };
      return { status: n <= max ? "PASS" : "FAIL", calculatedValue: n, limit: max, explanation: `${inputKey} must not exceed ${max}.` };
    }
    case "RANGE": {
      const n = finite(value), min = finite(cfg.min), max = finite(cfg.max);
      if (n == null || min == null || max == null) return { status: "UNSUPPORTED", explanation: "Numeric RANGE rule is missing an input or bound." };
      return { status: n >= min && n <= max ? "PASS" : "FAIL", calculatedValue: n, limit: { min, max }, explanation: `${inputKey} must be within the configured source-reviewed range.` };
    }
    case "ABS_ERROR_LE": {
      const observed = finite(inputs[String(cfg.observedInput ?? "observed")]);
      const reference = finite(inputs[String(cfg.referenceInput ?? "reference")]);
      const limit = finite(cfg.limit);
      if (observed == null || reference == null || limit == null) return { status: "UNSUPPORTED", explanation: "ABS_ERROR_LE requires observed, reference and limit values." };
      const error = Math.abs(observed - reference);
      return { status: error <= limit ? "PASS" : "FAIL", calculatedValue: error, limit, explanation: "Absolute error evaluated against the configured source-reviewed limit." };
    }
    case "PERCENT_ERROR_LE": {
      const observed = finite(inputs[String(cfg.observedInput ?? "observed")]);
      const reference = finite(inputs[String(cfg.referenceInput ?? "reference")]);
      const limit = finite(cfg.limitPercent ?? cfg.limit);
      if (observed == null || reference == null || reference === 0 || limit == null) return { status: "UNSUPPORTED", explanation: "PERCENT_ERROR_LE requires non-zero reference, observed and percentage limit values." };
      const error = Math.abs((observed - reference) / reference * 100);
      return { status: error <= limit ? "PASS" : "FAIL", calculatedValue: error, limit, explanation: "Percentage error evaluated against the configured source-reviewed limit." };
    }
    default:
      return { status: "UNSUPPORTED", explanation: `Operator ${rule.operator} is represented but requires a reviewed adapter before automatic execution.` };
  }
}
