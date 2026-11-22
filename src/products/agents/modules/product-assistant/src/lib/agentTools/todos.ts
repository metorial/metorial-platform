import { tool } from 'ai';
import { z } from 'zod';
import type { Todo } from '../../types';

let maxTodos = 20;
let maxTodoContentLength = 200;

export let validateTodos = (todos: Todo[]) => {
  if (todos.length > maxTodos) {
    throw new Error(`A todo list can have at most ${maxTodos} items.`);
  }

  let ids = new Set<string>();
  for (let todo of todos) {
    if (ids.has(todo.id)) throw new Error(`Duplicate todo id "${todo.id}".`);
    ids.add(todo.id);

    if (!todo.content.trim()) throw new Error(`Todo "${todo.id}" has no content.`);
    if (todo.content.length > maxTodoContentLength) {
      throw new Error(
        `Todo "${todo.id}" is longer than ${maxTodoContentLength} characters. Keep todos short.`
      );
    }
  }

  let inProgress = todos.filter(todo => todo.status == 'in_progress');
  if (inProgress.length > 1) {
    throw new Error('Only one todo can be in_progress at a time.');
  }

  return todos.map(todo => ({ ...todo, content: todo.content.trim() }));
};

export let updateTodosTool = () =>
  tool({
    title: 'Update todos',
    description:
      'Replace the task list shown to the user. Always send the full list, not just the changes.',
    inputSchema: z.object({
      todos: z
        .array(
          z.object({
            id: z.string().describe('A short stable id for the task, e.g. "1".'),
            content: z.string().describe('What the task is, in a few words.'),
            status: z.enum(['pending', 'in_progress', 'completed', 'cancelled'])
          })
        )
        .describe('The complete task list in order.')
    }),
    execute: async input => ({ todos: validateTodos(input.todos) })
  });

export let todosPrompt = `
<task_list>
For work that takes three or more distinct steps, keep a task list with the updateTodos tool.
Create the list before you start, mark exactly one task in_progress while you work on it, and mark tasks completed as soon as they are done.
Always send the full list. Skip the task list for quick questions and single-step requests.
</task_list>
`;
