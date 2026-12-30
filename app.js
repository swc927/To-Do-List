/* GlowFlow Tasks main script ENHANCED */
(function(){
  const el = sel => document.querySelector(sel);
  const listEl = el('#taskList');
  const formEl = el('#taskForm');
  const titleInput = el('#titleInput');
  const dateInput = el('#dateInput');
  const priorityInput = el('#priorityInput');
  const tagsInput = el('#tagsInput');
  const searchInput = el('#searchInput');
  const exportBtn = el('#exportBtn');
  const importInput = el('#importInput');
  const clearDoneBtn = el('#clearDoneBtn');
  const template = el('#taskItemTemplate');

  // Progress elements
  const progressBar = el('#progressBar');
  const progressCount = el('#progressCount');
  const progressTotal = el('#progressTotal');
  const progressPercent = el('#progressPercent');

  // Filter pills
  const filterBar = document.querySelector('.filters');

  const STORAGE_KEY = 'glowflow_tasks_v1';
  const FILTER_KEY = 'glowflow_filter_v1';

  /** Model **/
  let tasks = loadTasks();
  let currentFilter = loadFilter();

  function uid(){
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function loadTasks(){
    try{
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    }catch(e){ return []; }
  }
  function saveTasks(){
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }

  function loadFilter(){
    try{
      return localStorage.getItem(FILTER_KEY) || 'all';
    }catch(e){ return 'all'; }
  }
  function saveFilter(){
    localStorage.setItem(FILTER_KEY, currentFilter);
  }

  function addTask(data){
    const task = {
      id: uid(),
      title: data.title.trim(),
      due: data.due || '',
      priority: data.priority || 'medium',
      tags: parseTags(data.tags || ''),
      done: false,
      order: tasks.length ? Math.max(...tasks.map(t=>t.order||0))+1 : 1
    };
    tasks.push(task);
    saveTasks();
    render();
    return task;
  }

  function parseTags(str){
    return str.split(',').map(s=>s.trim()).filter(Boolean);
  }

  function updateTask(id, patch){
    const t = tasks.find(t => t.id === id);
    if(!t) return;
    Object.assign(t, patch);
    saveTasks();
  }
  function removeTask(id){
    tasks = tasks.filter(t => t.id !== id);
    saveTasks();
  }
  function duplicateTask(id){
    const t = tasks.find(t => t.id === id);
    if(!t) return;
    const copy = {...t, id: uid(), title: t.title + ' copy', done: false, order: (t.order||0)+0.1};
    tasks.push(copy);
    saveTasks();
    render();
  }

  /** Helpers **/
  function localDay(){
    const d = new Date();
    return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0,10);
  }
  function isTodayISO(iso){
    if(!iso) return false;
    const today = localDay();
    return iso === today;
  }
  function isOverdue(iso){
    if(!iso) return false;
    const today = localDay();
    return iso < today;
  }

  function matchesQuery(t, q){
    if(!q) return true;
    q = q.toLowerCase();
    if(t.title.toLowerCase().includes(q)) return true;
    return t.tags.some(tag => tag.toLowerCase().includes(q));
  }

  function passesFilter(t){
    switch(currentFilter){
      case 'active': return !t.done;
      case 'done': return !!t.done;
      case 'high': return t.priority === 'high';
      case 'today': return isTodayISO(t.due);
      case 'all':
      default: return true;
    }
  }

  /** Render **/
  function render(){
    const q = searchInput.value.trim().toLowerCase();
    const frag = document.createDocumentFragment();
    listEl.innerHTML = '';

    let total = 0;
    let completed = 0;

    tasks
      .slice()
      .sort((a,b) => (a.order||0) - (b.order||0))
      .forEach(task => {
        total += 1;
        if(task.done) completed += 1;
      });

    tasks
      .slice()
      .sort((a,b) => (a.order||0) - (b.order||0))
      .filter(t => matchesQuery(t, q) && passesFilter(t))
      .forEach(task => {
        const li = template.content.firstElementChild.cloneNode(true);
        li.dataset.id = task.id;

        if(task.done) li.classList.add('done');
        if(isOverdue(task.due) && !task.done) li.classList.add('overdue');
        if(isTodayISO(task.due) && !task.done) li.classList.add('duetoday');

        const check = li.querySelector('.completeToggle');
        const title = li.querySelector('.title');
        const priority = li.querySelector('.badge.priority');
        const due = li.querySelector('.due');
        const tags = li.querySelector('.tags');
        const delBtn = li.querySelector('.del');
        const dupBtn = li.querySelector('.dup');

        check.checked = !!task.done;
        title.value = task.title;
        due.value = task.due || '';
        tags.value = task.tags.join(', ');

        priority.textContent = task.priority;
        priority.classList.add(task.priority);

        // Events
        check.addEventListener('change', () => {
          updateTask(task.id, {done: check.checked});
          li.classList.toggle('done', check.checked);
          updateProgress(); // reflect immediately
        });

        title.addEventListener('change', () => {
          const v = title.value.trim();
          if(!v) { title.value = task.title; return; }
          updateTask(task.id, {title: v});
        });
        due.addEventListener('change', () => {
          updateTask(task.id, {due: due.value});
          li.classList.toggle('overdue', isOverdue(due.value) && !check.checked);
          li.classList.toggle('duetoday', isTodayISO(due.value) && !check.checked);
        });
        tags.addEventListener('change', () => {
          updateTask(task.id, {tags: parseTags(tags.value)});
        });

        delBtn.addEventListener('click', () => {
          removeTask(task.id);
          render();
        });
        dupBtn.addEventListener('click', () => duplicateTask(task.id));

        // Drag and drop
        li.addEventListener('dragstart', e => {
          e.dataTransfer.setData('text/plain', task.id);
          li.classList.add('dragging');
        });
        li.addEventListener('dragend', () => li.classList.remove('dragging'));
        li.addEventListener('dragover', e => {
          e.preventDefault();
          li.classList.add('dragover');
        });
        li.addEventListener('dragleave', () => li.classList.remove('dragover'));
        li.addEventListener('drop', e => {
          e.preventDefault();
          li.classList.remove('dragover');
          const sourceId = e.dataTransfer.getData('text/plain');
          if(sourceId === task.id) return;
          reorder(sourceId, task.id);
        });

        frag.appendChild(li);
      });

    listEl.appendChild(frag);

    // Update filter pill active state
    if(filterBar){
      filterBar.querySelectorAll('.pill').forEach(p => {
        const on = p.dataset.filter === currentFilter;
        p.classList.toggle('active', on);
        p.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }

    // Update progress
    updateProgress();
  }

  function updateProgress(){
    const total = tasks.length;
    const completed = tasks.reduce((acc, t) => acc + (t.done ? 1 : 0), 0);
    const pct = total ? Math.round((completed / total) * 100) : 0;

    if(progressBar){
      progressBar.style.width = pct + '%';
    }
    if(progressCount) progressCount.textContent = String(completed);
    if(progressTotal) progressTotal.textContent = String(total);
    if(progressPercent) progressPercent.textContent = pct + '%';
  }

  function reorder(sourceId, targetId){
    const src = tasks.find(t => t.id === sourceId);
    const tgt = tasks.find(t => t.id === targetId);
    if(!src || !tgt) return;
    const srcIdx = tasks.indexOf(src);
    const tgtIdx = tasks.indexOf(tgt);
    tasks.splice(srcIdx, 1);
    const newIdx = tasks.indexOf(tgt) + (srcIdx < tgtIdx ? 1 : 0);
    tasks.splice(newIdx, 0, src);
    tasks.forEach((t, i) => t.order = i + 1);
    saveTasks();
    render();
  }

  /** Events **/
  formEl.addEventListener('submit', e => {
    e.preventDefault();
    const data = {
      title: titleInput.value,
      due: dateInput.value,
      priority: priorityInput.value,
      tags: tagsInput.value
    };
    if(!data.title.trim()) return;
    addTask(data);
    formEl.reset();
    titleInput.focus();
  });

  searchInput.addEventListener('keydown', e => {
    if(e.key === 'Escape'){ searchInput.value=''; render(); }
  });
  document.addEventListener('keydown', e => {
    if(e.key === '/'){
      e.preventDefault();
      searchInput.focus();
    }
  });

  exportBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(tasks, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'glowflow-tasks.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  importInput.addEventListener('change', async () => {
    const file = importInput.files[0];
    if(!file) return;
    const text = await file.text();
    try{
      const imported = JSON.parse(text);
      if(!Array.isArray(imported)) throw new Error('Invalid file');
      // Normalise
      tasks = imported.map(t => ({
        id: t.id || uid(),
        title: String(t.title || '').slice(0,140),
        due: t.due || '',
        priority: ['low','medium','high'].includes(t.priority) ? t.priority : 'medium',
        tags: Array.isArray(t.tags) ? t.tags.map(s=>String(s)) : [],
        done: !!t.done,
        order: Number(t.order) || 0
      }));
      saveTasks();
      render();
    }catch(err){
      alert('Import failed');
    }finally{
      importInput.value = '';
    }
  });

  clearDoneBtn.addEventListener('click', () => {
    if(!confirm('Remove all done tasks')) return;
    tasks = tasks.filter(t => !t.done);
    saveTasks();
    render();
  });

  // Filter interactions
  if(filterBar){
    filterBar.addEventListener('click', e => {
      const btn = e.target.closest('.pill');
      if(!btn) return;
      currentFilter = btn.dataset.filter || 'all';
      saveFilter();
      render();
    });
  }

  // Initial paint
  render();
})();