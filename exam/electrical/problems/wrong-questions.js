(() => {
  const page = document.querySelector('.problem-chapter, .problem-home');
  const storageKey = 'kisscream.electrical.wrongQuestions';
  const questionId = /^q-(\d+)-(\d+)$/;
  let marked = readMarks();
  let onlyWrong = false;

  function readMarks(fallback = new Map()) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
      return new Map(Object.entries(saved).filter(([id, title]) =>
        questionId.test(id) && typeof title === 'string'));
    } catch {
      return new Map(fallback);
    }
  }

  function element(tag, className, content) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = content;
    return node;
  }

  const toolbar = element('div', 'wrong-toolbar', '');
  const filter = element('button', 'wrong-button', '只看错题');
  filter.type = 'button';
  const count = element('span', 'wrong-count', '');
  count.setAttribute('role', 'status');
  toolbar.append(filter, count);
  const empty = element('p', 'wrong-empty', '暂无错题。做题时可在题目旁点「标记错题」。');
  const jumps = page.querySelector('.problem-jumps');
  const chapters = page.querySelector('.chapter-cards');
  const list = element('ul', 'wrong-list', '');
  page.querySelector('.chapter-head').after(toolbar, empty);
  if (chapters) empty.after(list);

  const questions = [...page.querySelectorAll('.problem')].map(article => {
    const heading = article.querySelector('h3');
    const { id } = article;
    const title = heading.textContent.trim();
    const button = element('button', 'wrong-button', '标记错题');
    button.type = 'button';
    button.setAttribute('aria-label', '标记错题 ' + title);
    const row = element('div', 'problem-heading', '');
    heading.before(row);
    row.append(heading, button);
    button.addEventListener('click', () => {
      const wasMarked = marked.has(id);
      const updated = readMarks(marked);
      if (wasMarked) updated.delete(id);
      else updated.set(id, title);
      try {
        localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(updated)));
      } catch {
        // Keep the current page usable when browser storage is unavailable.
      }
      marked = updated;
      render();
      if (onlyWrong && wasMarked) filter.focus();
    });
    return { article, button, id };
  });

  function render() {
    filter.setAttribute('aria-pressed', String(onlyWrong));
    const total = chapters ? marked.size : questions.filter(({ id }) => marked.has(id)).length;
    count.textContent = (chapters ? '全课程错题 ' : '本章错题 ') + total + ' 道';
    empty.hidden = !onlyWrong || total !== 0;

    if (chapters) {
      chapters.hidden = onlyWrong;
      list.hidden = !onlyWrong || total === 0;
      list.replaceChildren();
      if (!list.hidden) {
        const entries = [...marked].sort(([a], [b]) => a.localeCompare(b, 'zh-CN', { numeric: true }));
        for (const [id, title] of entries) {
          const [, chapter] = id.match(questionId);
          const item = document.createElement('li');
          const link = element('a', 'wrong-link', title);
          link.href = './chapter-' + chapter + '.html#' + id;
          item.append(link);
          list.append(item);
        }
      }
      return;
    }

    for (const { article, button, id } of questions) {
      const isMarked = marked.has(id);
      button.textContent = isMarked ? '已标错题' : '标记错题';
      button.setAttribute('aria-pressed', String(isMarked));
      article.hidden = onlyWrong && !isMarked;
    }
    jumps.hidden = onlyWrong && total === 0;
    for (const link of jumps.querySelectorAll('a')) {
      link.parentElement.hidden = onlyWrong && !marked.has(link.hash.slice(1));
    }
  }

  filter.addEventListener('click', () => {
    onlyWrong = !onlyWrong;
    render();
  });
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) {
      marked = readMarks();
      render();
    }
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      marked = readMarks();
      render();
    }
  });
  render();
})();
