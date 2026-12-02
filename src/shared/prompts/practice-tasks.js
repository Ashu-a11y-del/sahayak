export const PRACTICE_TASKS = [
  {
    id: 'internship-form',
    title: 'Fill the internship application form',
    fixture: 'tests/fixtures/internship-form.html',
    summary: 'A three step internship application: personal details, role details, review and submit.',
    instruction:
      'Fill the internship application form on this page with my profile details, then stop at the review step and wait for me.',
    goal: 'Type my name, email and college, pick the internship type, duration and work mode, write a short cover note, and leave the submit button for me.',
    expectedActions: ['type', 'select', 'click'],
    maxSteps: 12
  },
  {
    id: 'shop-filters',
    title: 'Filter the shop and add one item to the cart',
    fixture: 'tests/fixtures/shop.html',
    summary: 'A catalogue with category, price and sort filters plus add-to-cart buttons.',
    instruction:
      'Filter this shop to accessories under 50, sort by price low to high, then add the cheapest matching product to the cart. Do not check out.',
    goal: 'Use the category and price filters, apply the sort order, then add exactly one matching product to the cart without checking out.',
    expectedActions: ['select', 'click'],
    maxSteps: 8
  },
  {
    id: 'event-signup',
    title: 'Complete the two page event signup',
    fixture: 'tests/fixtures/page-a.html',
    summary: 'Two pages: personal details on page one, session details and finish on page two.',
    instruction:
      'Sign me up for the developer summit. Fill in my details on this page, continue to the next page, fill in the session details and finish the registration.',
    goal: 'Collect the attendee details on page one, follow the link to page two, choose a session type and t-shirt size, then finish the registration.',
    expectedActions: ['type', 'select', 'click'],
    maxSteps: 12
  }
];

export function listPracticeTasks() {
  return PRACTICE_TASKS.map(task => ({ ...task }));
}

export function getPracticeTask(taskId) {
  const task = PRACTICE_TASKS.find(entry => entry.id === taskId);
  return task ? { ...task } : null;
}

export function buildPracticeTaskPrompt(taskId) {
  const task = getPracticeTask(taskId);
  if (!task) return null;

  return `PRACTICE TASK: ${task.title}
GOAL: ${task.goal}

Work one small action at a time.
- Fill only the fields that belong to the task, using the user profile for personal details.
- Use the "select" action for dropdowns and the "type" action for text fields.
- Click "Next" or "Continue" only when the current step is filled in.
- Never click a submit, pay, send or delete control unless the task explicitly asks for it.
- Stop with the "done" action as soon as the goal is reached.`;
}

export function buildPracticeTaskInstruction(taskId, profile = null) {
  const task = getPracticeTask(taskId);
  if (!task) return null;

  const details = [];
  if (profile?.name) details.push(`my name is ${profile.name}`);
  if (profile?.college) details.push(`I study at ${profile.college}`);
  if (profile?.skills?.length) details.push(`my skills are ${profile.skills.join(', ')}`);

  const suffix = details.length ? ` (${details.join(', ')})` : '';
  return `${task.instruction}${suffix}`;
}
