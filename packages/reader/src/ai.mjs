// The instructions that this module gives to the AI (see `ai` in @spectrail/core).
export const ai = {
  rules: {
    specs: [
      'Describe what the product does, not how the code does it.',
      'Write every scenario so that a test can check it.',
      'If the behavior is not defined, ask the user or list it under "## Open Questions" in the main spec. Never invent behavior.',
    ],
  },
};
