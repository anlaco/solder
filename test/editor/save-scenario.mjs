// The save questions of save-questions.mjs as a test drives them: what was asked and saved, by name.

import { askAboutEach } from "../../editor/electron/save-questions.mjs";

/** Items as the flow sees them; `replies` gives, by name, what the dialog answers. */
export function saveScenario(items, replies, { saveWorks = true } = {}) {
  const asked = [];
  const saved = [];
  const hooks = {
    isDirty: (item) => item.dirty,
    nameOf: (item) => item.name,
    ask: async (item, affected) => {
      asked.push([item.name, affected]);
      return replies[item.name];
    },
    save: async (item) => {
      saved.push(item.name);
      return saveWorks;
    },
  };
  return { run: () => askAboutEach(items, hooks), hooks, asked, saved };
}

export const dirty = (name) => ({ name, dirty: true });
export const clean = (name) => ({ name, dirty: false });
