import { z } from 'zod';

export const SummarySchema = z.object({
  tldr: z.string().min(1).max(500),
  keyPoints: z.array(z.string().min(1).max(300)).length(5),
  nextSteps: z.array(z.string().min(1).max(200)).max(5)
});

export const ChatResponseSchema = z.object({
  answer: z.string().min(1),
  grounded: z.boolean()
});

export const ActionProposalSchema = z
  .object({
    action: z.enum(['click', 'type', 'select', 'scroll', 'done']),
    targetId: z.number().int().nonnegative().optional(),
    value: z.string().optional(),
    reason: z.string().min(1).max(200)
  })
  .superRefine((proposal, ctx) => {
    const needsTarget = proposal.action !== 'done';
    const needsValue = proposal.action === 'type' || proposal.action === 'select';

    if (needsTarget && (proposal.targetId === undefined || proposal.targetId === null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetId'],
        message: `targetId is required for action "${proposal.action}"`
      });
    }

    if (needsValue && (proposal.value === undefined || proposal.value === '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['value'],
        message: `value is required for action "${proposal.action}"`
      });
    }

    if (!needsValue && proposal.value !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['value'],
        message: `value is not allowed for action "${proposal.action}"`
      });
    }
  });

export const ElementSelectionSchema = z.object({
  targetId: z.number().int().positive(),
  reason: z.string().min(1).max(200)
});

export function validateTargetExists(actionMap, targetId) {
  const element = actionMap?.elements?.find(e => e.id === targetId);
  if (!element) {
    return { valid: false, reason: `Element ${targetId} is not present in the current action map` };
  }
  if (element.isSensitive) {
    return { valid: false, reason: 'Element is a restricted field' };
  }
  return { valid: true, element };
}

export const VisualQAResponseSchema = z.object({
  answer: z.string().min(1)
});

export const SkillSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(100),
  description: z.string().max(500),
  prompt: z.string().min(1),
  category: z.enum(['explain', 'translate', 'draft', 'summarize', 'custom']),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
});

export const ProfileSchema = z.object({
  name: z.string().max(100).optional(),
  email: z.string().max(200).optional(),
  phone: z.string().max(40).optional(),
  college: z.string().max(200).optional(),
  location: z.string().max(200).optional(),
  skills: z.array(z.string().max(100)).max(50).optional(),
  links: z.array(z.object({
    label: z.string().max(50),
    url: z.string().url()
  })).max(20).optional(),
  preferredLanguage: z.enum(['english', 'hinglish']).optional(),
  preferredTone: z.enum(['professional', 'casual', 'concise']).optional()
});

export function validate(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const errors = result.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('; ');
    throw new Error(`Validation failed: ${errors}`);
  }
  return result.data;
}

export function tryValidate(schema, data) {
  const result = schema.safeParse(data);
  return result.success ? { success: true, data: result.data } : { success: false, errors: result.error.errors };
}