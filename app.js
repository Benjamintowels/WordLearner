// ===== GLOBAL STATE =====
let bothMode = false;

// ===== SESSION / STUDENT =====
let studentName = '';

// Per-activity tracking — reset when a new student logs in, NOT on replay
const sessionData = {
  a1: { correct: 0, wrong: 0, problemWords: [] },
  a2: { correct: 0, wrong: 0, problemWords: [] },
  a3: { correct: 0, wrong: 0, problemWords: [] },
  a4: { correct: 0, wrong: 0, problemWords: [] },
  a5: { correct: 0, wrong: 0, problemWords: [] },
};

function addProblemWord(actKey, word) {
  const list = sessionData[actKey].problemWords;
  if (word && !list.includes(word)) list.push(word);
}

function submitName() {
  const input = document.getElementById('student-name-input');
  const name  = input.value.trim();
  if (!name) {
    input.classList.add('name-error');
    input.addEventListener('animationend', () => input.classList.remove('name-error'), { once: true });
    return;
  }
  studentName = name;
  // Reset scores for the new student session
  Object.keys(sessionData).forEach(k => {
    sessionData[k].correct = 0;
    sessionData[k].wrong   = 0;
    sessionData[k].problemWords = [];
  });
  document.getElementById('badge-name').textContent = name;
  // Close score panel in case it was left open
  const panel = document.getElementById('score-panel');
  if (panel) { panel.classList.remove('open'); document.getElementById('score-icon-btn').classList.remove('active'); }
  bothMode = false;
  showScreen('rhyming');
}

function toggleScores() {
  const panel = document.getElementById('score-panel');
  const btn   = document.getElementById('score-icon-btn');
  const isOpen = panel.classList.contains('open');
  if (isOpen) {
    panel.classList.remove('open');
    btn.classList.remove('active');
  } else {
    renderScorePanel();
    panel.classList.add('open');
    btn.classList.add('active');
  }
}

function renderScorePanel() {
  const activities = [
    { key: 'a1', emoji: '🖼️', name: 'Picture Match' },
    { key: 'a2', emoji: '🔊', name: 'Sound Match'   },
    { key: 'a3', emoji: '🤔', name: 'Odd One Out'   },
    { key: 'a4', emoji: '🃏', name: 'Flip & Match'  },
    { key: 'a5', emoji: '🎴', name: 'Card Deal'     },
  ];

  let html = `<div class="score-panel-inner">`;
  html += `<div class="score-student-header">${studentName}'s Scores</div>`;

  activities.forEach(act => {
    const d      = sessionData[act.key];
    const played = d.correct + d.wrong > 0;
    html += `<div class="score-activity-row">`;
    html += `<div class="score-act-name">${act.emoji} ${act.name}</div>`;
    if (!played) {
      html += `<div class="score-not-played">Not played yet</div>`;
    } else {
      html += `<div class="score-counts">`;
      html += `<span class="score-correct-pill">✅ ${d.correct} correct</span>`;
      html += `<span class="score-wrong-pill">❌ ${d.wrong} wrong</span>`;
      html += `</div>`;
      if (d.problemWords.length > 0) {
        html += `<div class="score-problems">`;
        html += `<span class="problems-label">Tricky words: </span>`;
        html += d.problemWords.map(w => `<span class="problem-word">${w}</span>`).join('');
        html += `</div>`;
      }
    }
    html += `</div>`;
  });

  html += `</div>`;
  document.getElementById('score-panel').innerHTML = html;
}

// ===== AUDIO =====
let audioCtx = null;
let menuSelectBuffer = null;
let menuSelectRaw = null;

// Fetch the raw bytes immediately (no AudioContext needed yet)
fetch('Sounds/MenuSelect.wav').then(r => r.arrayBuffer()).then(b => { menuSelectRaw = b; });

function playWordSound(word) {
  const audio = new Audio(`Images/${word}.wav`);
  audio.play().catch(() => {
    new Audio(`Images/${word}.mp3`).play().catch(() => {
      playAugmentedSound();
    });
  });
}

async function playAugmentedSound() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    if (!menuSelectBuffer && menuSelectRaw) {
      // slice() so the original ArrayBuffer isn't consumed
      menuSelectBuffer = await audioCtx.decodeAudioData(menuSelectRaw.slice(0));
    }
    if (!menuSelectBuffer) return;

    const source = audioCtx.createBufferSource();
    source.buffer = menuSelectBuffer;
    source.playbackRate.value = 0.8 + Math.random() * 0.6; // 0.8× – 1.4× pitch

    const gain = audioCtx.createGain();
    gain.gain.value = 0.75 + Math.random() * 0.25;         // 75% – 100% volume

    source.connect(gain);
    gain.connect(audioCtx.destination);
    source.start();
  } catch (e) { /* audio not critical */ }
}

// Activity 1 — round state
let a1Round = 0;
let a1UsedPrompts = [];
let a1CorrectWord = null;
let a1PromptWord = null;
let a1Locked = false;
let a1TimerId = null;

// Desktop HTML5 drag state
let draggedCard = null;
let draggedWord = null;

// Touch drag state
let touchDragCard = null;
let touchDragGhost = null;
let touchDragOriginRect = null;
let touchDragWord = null;
let touchOffsetX = 0;
let touchOffsetY = 0;

// ===== UTILITIES =====
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function clearA1Timer() {
  if (a1TimerId !== null) { clearTimeout(a1TimerId); a1TimerId = null; }
}

function isOver(touch, rect) {
  return touch.clientX >= rect.left && touch.clientX <= rect.right &&
         touch.clientY >= rect.top  && touch.clientY <= rect.bottom;
}

// ===== NAVIGATION =====
function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById('screen-' + screenId);
  if (target) target.classList.add('active');
  // Always close the score panel when navigating (prevents stale open state)
  if (screenId !== 'rhyming') {
    const panel = document.getElementById('score-panel');
    const btn   = document.getElementById('score-icon-btn');
    if (panel) panel.classList.remove('open');
    if (btn)   btn.classList.remove('active');
  }
}

// ===== SCREEN 1 & 2 HANDLERS =====
function goRhyming() {
  bothMode = false;
  showScreen('rhyming');
}

function startActivity2() {
  a2Round = 0;
  a2UsedPrompts = [];
  a2Locked = false;
  clearA2Timer();

  if (touchDragGhost) { touchDragGhost.remove(); touchDragGhost = null; }
  touchDragCard = null;
  draggedCard = null;
  draggedWord = null;

  document.getElementById('a2-complete').style.display = 'none';
  hideHUD();

  showScreen('activity2');
  setupA2Round();
}

// ===== ACTIVITY 1 — ENTRY POINTS =====
function startActivity1() {
  // Reset all game state
  a1Round = 0;
  a1UsedPrompts = [];
  a1Locked = false;
  clearA1Timer();

  // Clean up any leftover drag state
  if (touchDragGhost) { touchDragGhost.remove(); touchDragGhost = null; }
  touchDragCard = null;
  draggedCard = null;
  draggedWord = null;

  // Hide overlays
  document.getElementById('a1-complete').style.display = 'none';
  hideHUD();

  showScreen('activity1');
  setupRound();
}

function startBoth() {
  bothMode = true;
  startActivity1();
}

function backFromActivity1() {
  clearA1Timer();
  if (touchDragGhost) { touchDragGhost.remove(); touchDragGhost = null; }
  if (touchDragCard) { touchDragCard.style.opacity = '1'; touchDragCard = null; }
  a1Locked = false;
  hideHUD();
  document.getElementById('a1-complete').style.display = 'none';
  document.getElementById('a1-dropzone').classList.remove('drag-over');
  showScreen('rhyming');
}

// ===== ACTIVITY 1 — ROUND SETUP =====
function setupRound() {
  a1Locked = false;

  document.getElementById('a1-round-counter').textContent = `Round ${a1Round + 1} / 5`;

  // Build full word list
  const groupKeys = Object.keys(rhymingGroups);
  const allWords = groupKeys.flatMap(k => rhymingGroups[k]);

  // Pick a prompt word not yet used this session
  let available = allWords.filter(w => !a1UsedPrompts.includes(w));
  if (available.length === 0) { a1UsedPrompts = []; available = allWords; }
  const prompt = available[Math.floor(Math.random() * available.length)];
  a1PromptWord = prompt;
  a1UsedPrompts.push(prompt);

  // Find the prompt's rhyming group
  let promptGroup = null;
  for (const key of groupKeys) {
    if (rhymingGroups[key].includes(prompt)) { promptGroup = rhymingGroups[key]; break; }
  }

  // Pick 1 correct rhyme (not the prompt itself)
  const rhymeCandidates = promptGroup.filter(w => w !== prompt);
  const correctWord = rhymeCandidates[Math.floor(Math.random() * rhymeCandidates.length)];
  a1CorrectWord = correctWord;

  // Pick 2 distractors from OTHER rhyming groups
  const otherWords = allWords.filter(w => !promptGroup.includes(w));
  const distractors = shuffle(otherWords).slice(0, 2);

  // Shuffle and render
  const choices = shuffle([correctWord, ...distractors]);
  renderPrompt(prompt);
  renderChoices(choices);

  // Reset drop zone
  const dz = document.getElementById('a1-dropzone');
  dz.innerHTML = '<span class="drop-label">Drop Here!</span>';
  dz.classList.remove('drag-over', 'has-card');
}

// ===== ACTIVITY 1 — RENDERING =====
function renderPrompt(word) {
  const card = document.getElementById('a1-prompt-card');
  card.innerHTML = `
    <img src="Images/${word}.png" alt="${word}" draggable="false" />
    <div class="card-label">${word}</div>
  `;
}

function renderChoices(words) {
  const container = document.getElementById('a1-choices');
  container.innerHTML = '';
  words.forEach(word => container.appendChild(createChoiceCard(word)));
}

function createChoiceCard(word) {
  const card = document.createElement('div');
  card.className = 'card choice-card';
  card.dataset.word = word;
  card.draggable = true;
  card.innerHTML = `
    <img src="Images/${word}.png" alt="${word}" draggable="false" />
    <div class="card-label">${word}</div>
  `;

  // Desktop HTML5 drag-and-drop
  card.addEventListener('dragstart', onDragStart);
  card.addEventListener('dragend', onDragEnd);

  // Touch drag (tablet support)
  card.addEventListener('touchstart', onTouchStart, { passive: false });

  return card;
}

// ===== DESKTOP DRAG & DROP =====
function onDragStart(e) {
  if (a1Locked || a2Locked) { e.preventDefault(); return; }
  draggedCard = e.currentTarget;
  draggedWord = draggedCard.dataset.word;
  draggedCard.style.opacity = '0.5';
  e.dataTransfer.effectAllowed = 'move';
}

function onDragEnd(e) {
  // Restore opacity if card wasn't accepted (wrong drop or no drop)
  if (draggedCard) draggedCard.style.opacity = '1';
  draggedCard = null;
  draggedWord = null;
}

function onDrop(e) {
  e.preventDefault();
  const dz = document.getElementById('a1-dropzone');
  dz.classList.remove('drag-over');
  if (a1Locked || !draggedCard) return;

  // Capture and clear before async work
  const word = draggedWord;
  const card = draggedCard;
  draggedCard = null;
  draggedWord = null;

  if (word === a1CorrectWord) {
    handleCorrect(card);
  } else {
    handleWrong(card);
  }
}

// ===== TOUCH DRAG =====
function onTouchStart(e) {
  if (a1Locked || a2Locked) return;
  e.preventDefault();

  const card = e.currentTarget;
  const touch = e.touches[0];
  const rect = card.getBoundingClientRect();

  // Create a floating ghost that follows the finger
  const ghost = card.cloneNode(true);
  ghost.style.cssText = `
    position: fixed;
    width: ${rect.width}px;
    height: ${rect.height}px;
    left: ${rect.left}px;
    top: ${rect.top}px;
    opacity: 0.85;
    pointer-events: none;
    z-index: 500;
    transition: none;
    margin: 0;
    box-sizing: border-box;
  `;
  document.body.appendChild(ghost);

  card.style.opacity = '0.3';

  touchDragCard = card;
  touchDragGhost = ghost;
  touchDragWord = card.dataset.word;
  touchDragOriginRect = rect;
  touchOffsetX = touch.clientX - rect.left;
  touchOffsetY = touch.clientY - rect.top;

  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('touchend', onTouchEnd);
}

function onTouchMove(e) {
  if (!touchDragGhost) return;
  e.preventDefault();

  const touch = e.touches[0];
  touchDragGhost.style.left = (touch.clientX - touchOffsetX) + 'px';
  touchDragGhost.style.top  = (touch.clientY - touchOffsetY) + 'px';

  // Highlight whichever drop zone is on screen
  ['a1-dropzone', 'a2-dropzone'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('drag-over', isOver(touch, el.getBoundingClientRect()));
  });
}

function onTouchEnd(e) {
  document.removeEventListener('touchmove', onTouchMove);
  document.removeEventListener('touchend', onTouchEnd);
  if (!touchDragGhost) return;

  const touch = e.changedTouches[0];

  // ── Activity 1: check the single drop zone ──
  const dz = document.getElementById('a1-dropzone');
  if (dz) {
    dz.classList.remove('drag-over');
    if (isOver(touch, dz.getBoundingClientRect())) {
      const word = touchDragWord;
      const card = touchDragCard;
      touchDragGhost.remove(); touchDragGhost = null; touchDragCard = null;
      if (word === a1CorrectWord) {
        handleCorrect(card);
      } else {
        card.style.opacity = '1';
        handleWrong(card);
      }
      return;
    }
  }

  // ── Activity 2: check drop zone ──
  const a2dz = document.getElementById('a2-dropzone');
  if (a2dz) {
    a2dz.classList.remove('drag-over');
    if (isOver(touch, a2dz.getBoundingClientRect())) {
      const word = touchDragWord;
      const card = touchDragCard;
      touchDragGhost.remove(); touchDragGhost = null; touchDragCard = null;
      if (word === a2CorrectRhyme) {
        handleA2Correct(card);
      } else {
        card.style.opacity = '1';
        handleA2Wrong(card);
      }
      return;
    }
  }

  // No drop zone hit — animate ghost back
  animateGhostBack(() => {
    if (touchDragCard) { touchDragCard.style.opacity = '1'; touchDragCard = null; }
  });
}

function animateGhostBack(callback) {
  if (!touchDragGhost) { if (callback) callback(); return; }
  const ghost = touchDragGhost;
  const origin = touchDragOriginRect;
  ghost.style.transition = 'left 0.4s ease, top 0.4s ease, opacity 0.4s ease';
  ghost.style.left    = origin.left + 'px';
  ghost.style.top     = origin.top  + 'px';
  ghost.style.opacity = '0';
  a1TimerId = setTimeout(() => {
    ghost.remove();
    if (touchDragGhost === ghost) touchDragGhost = null;
    if (callback) callback();
    a1TimerId = null;
  }, 420);
}

// ===== ANSWER FEEDBACK =====
function handleCorrect(card) {
  a1Locked = true;
  clearA1Timer();
  sessionData.a1.correct++;

  // Snap a clone of the card into the drop zone
  const dz = document.getElementById('a1-dropzone');
  dz.innerHTML = '';
  dz.classList.add('has-card');
  const snap = card.cloneNode(true);
  snap.style.opacity = '1';
  snap.style.cursor = 'default';
  snap.draggable = false;
  dz.appendChild(snap);
  card.style.visibility = 'hidden';   // hide original in choices row

  playWordSound(a1CorrectWord);
  showHUD('HUD/Correct.png', false);

  a1TimerId = setTimeout(() => {
    hideHUD();
    a1Round++;
    if (a1Round >= 5) {
      showCompletion();
    } else {
      setupRound();
    }
  }, 1500);
}

function handleWrong(card) {
  a1Locked = true;
  clearA1Timer();
  sessionData.a1.wrong++;
  addProblemWord('a1', a1PromptWord);

  showHUD('HUD/Incorrect.png', true);

  a1TimerId = setTimeout(() => {
    hideHUD();
    a1Locked = false;
    card.style.opacity = '1';
  }, 1500);
}

// ===== HUD =====
// Creates a fresh img element each call — avoids all display/stacking/flex issues.
function showHUD(src, fadeOut) {
  hideHUD(); // remove any existing HUD image first

  const img = document.createElement('img');
  img.id = 'hud-img-dynamic';
  img.src = src;
  img.alt = '';

  // Reliable fixed centering regardless of parent layout
  img.style.position   = 'fixed';
  img.style.top        = '50%';
  img.style.left       = '50%';
  img.style.transform  = 'translate(-50%, -50%)';
  img.style.maxWidth   = 'min(300px, 80vw)';
  img.style.maxHeight  = 'min(300px, 80vh)';
  img.style.objectFit  = 'contain';
  img.style.zIndex     = '10000';
  img.style.pointerEvents = 'none';
  img.style.filter     = 'drop-shadow(0 8px 24px rgba(0,0,0,0.3))';

  if (fadeOut) {
    img.style.animation = 'fadeOutAnim 1.5s ease forwards';
  }

  document.body.appendChild(img);
}

function hideHUD() {
  const existing = document.getElementById('hud-img-dynamic');
  if (existing) existing.remove();
}

// ===== COMPLETION =====
function showCompletion() {
  const overlay = document.getElementById('a1-complete');
  const buttonsDiv = document.getElementById('a1-complete-buttons');
  overlay.style.display = 'flex';

  if (bothMode) {
    // Auto-advance to Activity 2 after 2 seconds
    buttonsDiv.style.display = 'none';
    a1TimerId = setTimeout(() => {
      overlay.style.display = 'none';
      bothMode = false;
      startActivity2();
    }, 2000);
  } else {
    buttonsDiv.style.display = 'flex';
  }
}

// ===== ACTIVITY 2 STATE =====
let a2Round = 0;
let a2UsedPrompts = [];
let a2CorrectRhyme = null;
let a2PromptWord   = null;
let a2Locked = false;
let a2TimerId = null;

function clearA2Timer() {
  if (a2TimerId !== null) { clearTimeout(a2TimerId); a2TimerId = null; }
}

function backFromActivity2() {
  clearA2Timer();
  if (touchDragGhost) { touchDragGhost.remove(); touchDragGhost = null; }
  if (touchDragCard) { touchDragCard.style.opacity = '1'; touchDragCard = null; }
  a2Locked = false;
  hideHUD();
  document.getElementById('a2-complete').style.display = 'none';
  document.getElementById('a2-dropzone').classList.remove('drag-over');
  showScreen('rhyming');
}

// ===== ACTIVITY 2 — ROUND SETUP =====
function setupA2Round() {
  a2Locked = false;
  document.getElementById('a2-round-counter').textContent = `Round ${a2Round + 1} / 5`;

  const groupKeys = Object.keys(rhymingGroups);
  const allWords = groupKeys.flatMap(k => rhymingGroups[k]);

  // Pick a prompt word not yet used this session
  let available = allWords.filter(w => !a2UsedPrompts.includes(w));
  if (available.length === 0) { a2UsedPrompts = []; available = allWords; }
  const prompt = available[Math.floor(Math.random() * available.length)];
  a2PromptWord = prompt;
  a2UsedPrompts.push(prompt);

  // Find prompt's rhyming group
  let promptGroup = null;
  for (const key of groupKeys) {
    if (rhymingGroups[key].includes(prompt)) { promptGroup = rhymingGroups[key]; break; }
  }

  // Correct rhyme: the other word in the same group
  const correctRhyme = promptGroup.filter(w => w !== prompt)[0];
  a2CorrectRhyme = correctRhyme;

  // 2 distractor image cards from other groups
  const otherWords = allWords.filter(w => !promptGroup.includes(w));
  const distractors = shuffle(otherWords).slice(0, 2);

  renderA2Prompt(prompt);
  renderA2Choices(shuffle([correctRhyme, ...distractors]));

  // Reset drop zone
  const dz = document.getElementById('a2-dropzone');
  dz.innerHTML = '<span class="drop-label">Drop Here!</span>';
  dz.classList.remove('drag-over', 'has-card');
}

// ===== ACTIVITY 2 — RENDERING =====
function renderA2Prompt(word) {
  const card = document.getElementById('a2-prompt-card');
  card.textContent = word;
  card.onclick = () => { if (!a2Locked) playWordSoundS(word); };
}

function renderA2Choices(words) {
  const container = document.getElementById('a2-choices');
  container.innerHTML = '';
  words.forEach(word => {
    const card = document.createElement('div');
    card.className = 'card choice-card';
    card.dataset.word = word;
    card.draggable = true;
    card.innerHTML = `
      <img src="Images/${word}.png" alt="${word}" draggable="false" />
      <div class="card-label">${word}</div>
    `;
    card.addEventListener('dragstart', onDragStart);
    card.addEventListener('dragend', onDragEnd);
    card.addEventListener('touchstart', onTouchStart, { passive: false });
    container.appendChild(card);
  });
}

// ===== ACTIVITY 2 — ANSWER FEEDBACK =====
function handleA2Correct(card) {
  a2Locked = true;
  clearA2Timer();
  sessionData.a2.correct++;

  const dz = document.getElementById('a2-dropzone');
  dz.innerHTML = '';
  dz.classList.add('has-card');
  const snap = card.cloneNode(true);
  snap.style.opacity = '1';
  snap.style.cursor = 'default';
  snap.draggable = false;
  dz.appendChild(snap);
  card.style.visibility = 'hidden';

  playWordSoundS(a2CorrectRhyme);
  showHUD('HUD/Correct.png', false);

  a2TimerId = setTimeout(() => {
    hideHUD();
    a2Round++;
    if (a2Round >= 5) {
      document.getElementById('a2-complete').style.display = 'flex';
    } else {
      setupA2Round();
    }
  }, 1500);
}

function handleA2Wrong(card) {
  a2Locked = true;
  clearA2Timer();
  sessionData.a2.wrong++;
  addProblemWord('a2', a2PromptWord);

  showHUD('HUD/Incorrect.png', true);

  a2TimerId = setTimeout(() => {
    hideHUD();
    a2Locked = false;
    card.style.opacity = '1';
  }, 1500);
}

// ===== WORD SOUNDS =====
function playWordSoundS(word) {
  new Audio(`Images/${word}S.wav`).play().catch(() => {});
}

// ===== ACTIVITY 3 — ODD ONE OUT =====
let a3Round = 0;
let a3UsedGroups = [];
let a3OddWord = null;
let a3Locked = false;
let a3TimerId = null;

function clearA3Timer() {
  if (a3TimerId !== null) { clearTimeout(a3TimerId); a3TimerId = null; }
}

function startActivity3() {
  a3Round = 0;
  a3UsedGroups = [];
  a3OddWord = null;
  a3Locked = false;
  clearA3Timer();
  hideHUD();
  document.getElementById('a3-complete').style.display = 'none';
  showScreen('activity3');
  setupA3Round();
}

function backFromActivity3() {
  clearA3Timer();
  a3Locked = false;
  hideHUD();
  document.getElementById('a3-complete').style.display = 'none';
  showScreen('rhyming');
}

function setupA3Round() {
  a3Locked = false;
  document.getElementById('a3-round-counter').textContent = `Round ${a3Round + 1} / 5`;

  const groupKeys = Object.keys(rhymingGroups);

  // Pick a rhyme-pair group not yet used this session
  let availGroups = groupKeys.filter(k => !a3UsedGroups.includes(k));
  if (availGroups.length === 0) { a3UsedGroups = []; availGroups = groupKeys; }
  const pairKey = availGroups[Math.floor(Math.random() * availGroups.length)];
  a3UsedGroups.push(pairKey);

  // Both words from the rhyming pair
  const pairWords = [...rhymingGroups[pairKey]];

  // Pick one odd-one-out word from a different group
  const otherKeys = groupKeys.filter(k => k !== pairKey);
  const oddKey = otherKeys[Math.floor(Math.random() * otherKeys.length)];
  const oddPool = rhymingGroups[oddKey];
  a3OddWord = oddPool[Math.floor(Math.random() * oddPool.length)];

  // Render shuffled trio
  const cards = shuffle([...pairWords, a3OddWord]);
  const container = document.getElementById('a3-choices');
  container.innerHTML = '';
  cards.forEach(word => {
    const card = document.createElement('div');
    card.className = 'card a3-card';
    card.dataset.word = word;
    card.innerHTML = `
      <img src="Images/${word}.png" alt="${word}" draggable="false" />
      <div class="card-label">${word}</div>
    `;
    card.addEventListener('click', () => onA3CardClick(card, word));
    container.appendChild(card);
  });
}

function onA3CardClick(card, word) {
  if (a3Locked) return;
  a3Locked = true;
  clearA3Timer();
  playWordSound(word);

  if (word === a3OddWord) {
    sessionData.a3.correct++;
    card.classList.add('correct');
    showHUD('HUD/Correct.png', false);
    a3TimerId = setTimeout(() => {
      hideHUD();
      a3Round++;
      if (a3Round >= 5) {
        document.getElementById('a3-complete').style.display = 'flex';
      } else {
        setupA3Round();
      }
    }, 1500);
  } else {
    sessionData.a3.wrong++;
    addProblemWord('a3', a3OddWord);
    card.classList.add('wrong');
    showHUD('HUD/Incorrect.png', true);
    a3TimerId = setTimeout(() => {
      hideHUD();
      card.classList.remove('wrong');
      a3Locked = false;
    }, 1500);
  }
}

// ===== ACTIVITY 4 — FLIP & MATCH =====
const A4_PAIRS = 3; // rhyming pairs per round

let a4Round = 0;
let a4UsedGroupKeys = [];
let a4FlippedCards = [];
let a4MatchedPairs = 0;
let a4Locked = false;
let a4TimerId = null;

function clearA4Timer() {
  if (a4TimerId !== null) { clearTimeout(a4TimerId); a4TimerId = null; }
}

function doWordsRhyme(w1, w2) {
  for (const key of Object.keys(rhymingGroups)) {
    const g = rhymingGroups[key];
    if (g.includes(w1) && g.includes(w2)) return true;
  }
  return false;
}

function startActivity4() {
  a4Round = 0;
  a4UsedGroupKeys = [];
  a4FlippedCards = [];
  a4MatchedPairs = 0;
  a4Locked = false;
  clearA4Timer();
  hideHUD();
  document.getElementById('a4-complete').style.display = 'none';
  showScreen('activity4');
  setupA4Round();
}

function backFromActivity4() {
  clearA4Timer();
  a4Locked = false;
  a4FlippedCards = [];
  hideHUD();
  document.getElementById('a4-complete').style.display = 'none';
  showScreen('rhyming');
}

function setupA4Round() {
  a4Locked = false;
  a4FlippedCards = [];
  a4MatchedPairs = 0;
  document.getElementById('a4-round-counter').textContent = `Round ${a4Round + 1} / 5`;
  document.getElementById('a4-pairs-display').textContent = `Pairs Found: 0 / ${A4_PAIRS}`;

  const groupKeys = Object.keys(rhymingGroups);

  // Pick A4_PAIRS groups not yet used; reset pool if running low
  let available = groupKeys.filter(k => !a4UsedGroupKeys.includes(k));
  if (available.length < A4_PAIRS) { a4UsedGroupKeys = []; available = groupKeys; }
  const chosen = shuffle(available).slice(0, A4_PAIRS);
  chosen.forEach(k => a4UsedGroupKeys.push(k));

  // One card per word in each chosen pair = A4_PAIRS * 2 cards total
  const words = shuffle(chosen.flatMap(k => rhymingGroups[k]));

  const grid = document.getElementById('a4-grid');
  grid.innerHTML = '';
  words.forEach(word => {
    const fc = document.createElement('div');
    fc.className = 'flip-card';
    fc.dataset.word = word;
    fc.innerHTML = `
      <div class="flip-card-inner">
        <div class="flip-card-front">🎵</div>
        <div class="flip-card-back">
          <img src="Images/${word}.png" alt="${word}" />
          <div class="flip-label">${word}</div>
        </div>
      </div>
    `;
    fc.addEventListener('click', () => onA4CardClick(fc, word));
    grid.appendChild(fc);
  });
}

function onA4CardClick(fc, word) {
  if (a4Locked) return;
  if (fc.classList.contains('flipped') || fc.classList.contains('matched')) return;

  fc.classList.add('flipped');
  playWordSound(word);
  a4FlippedCards.push(fc);

  if (a4FlippedCards.length < 2) return;

  // Second card flipped — evaluate the pair
  a4Locked = true;
  const [c1, c2] = a4FlippedCards;
  const w1 = c1.dataset.word;
  const w2 = c2.dataset.word;

  if (doWordsRhyme(w1, w2)) {
    // Rhyming match — leave flipped, then mark matched
    sessionData.a4.correct++;
    a4TimerId = setTimeout(() => {
      c1.classList.replace('flipped', 'matched');
      c2.classList.replace('flipped', 'matched');
      a4FlippedCards = [];
      a4MatchedPairs++;
      document.getElementById('a4-pairs-display').textContent =
        `Pairs Found: ${a4MatchedPairs} / ${A4_PAIRS}`;

      if (a4MatchedPairs >= A4_PAIRS) {
        // All pairs found — round complete
        showHUD('HUD/Correct.png', false);
        a4TimerId = setTimeout(() => {
          hideHUD();
          a4Round++;
          a4Locked = false;
          if (a4Round >= 5) {
            document.getElementById('a4-complete').style.display = 'flex';
          } else {
            setupA4Round();
          }
        }, 1500);
      } else {
        a4Locked = false;
      }
    }, 700);
  } else {
    // No rhyme — track and flip both back after a short pause
    sessionData.a4.wrong++;
    addProblemWord('a4', w1);
    addProblemWord('a4', w2);
    a4TimerId = setTimeout(() => {
      c1.classList.remove('flipped');
      c2.classList.remove('flipped');
      a4FlippedCards = [];
      a4Locked = false;
    }, 1100);
  }
}

// ===== ACTIVITY 5 — CARD DEAL =====
// Four word+image cards fly in from the four screen corners (spring tween).
// Tap the one that rhymes with the prompt. Correct card launches upward;
// wrong cards scatter back; new round deals in fresh.

const A5_CORNERS = [
  { x: '-280px', y: '-220px' },  // top-left
  { x:  '280px', y: '-220px' },  // top-right
  { x: '-280px', y:  '220px' },  // bottom-left
  { x:  '280px', y:  '220px' },  // bottom-right
];

let a5Round = 0;
let a5UsedPrompts = [];
let a5CorrectWord = null;
let a5PromptWord = null;
let a5Locked = false;
let a5TimerId = null;

function clearA5Timer() {
  if (a5TimerId !== null) { clearTimeout(a5TimerId); a5TimerId = null; }
}

function startActivity5() {
  a5Round = 0;
  a5UsedPrompts = [];
  a5CorrectWord = null;
  a5PromptWord  = null;
  a5Locked = false;
  clearA5Timer();
  hideHUD();
  document.getElementById('a5-complete').style.display = 'none';
  showScreen('activity5');
  setupA5Round();
}

function backFromActivity5() {
  clearA5Timer();
  a5Locked = false;
  hideHUD();
  document.getElementById('a5-complete').style.display = 'none';
  showScreen('rhyming');
}

function setupA5Round() {
  a5Locked = true;   // lock during deal animation
  document.getElementById('a5-round-counter').textContent = `Round ${a5Round + 1} / 5`;

  const groupKeys = Object.keys(rhymingGroups);
  const allWords  = groupKeys.flatMap(k => rhymingGroups[k]);

  // Pick prompt word not yet used this session
  let available = allWords.filter(w => !a5UsedPrompts.includes(w));
  if (available.length === 0) { a5UsedPrompts = []; available = allWords; }
  const prompt = available[Math.floor(Math.random() * available.length)];
  a5PromptWord = prompt;
  a5UsedPrompts.push(prompt);

  // Find rhyming group
  let promptGroup = null;
  for (const key of groupKeys) {
    if (rhymingGroups[key].includes(prompt)) { promptGroup = rhymingGroups[key]; break; }
  }

  // One correct rhyme + three distractors
  const rhymeCandidates = promptGroup.filter(w => w !== prompt);
  a5CorrectWord = rhymeCandidates[Math.floor(Math.random() * rhymeCandidates.length)];
  const otherWords  = allWords.filter(w => !promptGroup.includes(w));
  const distractors = shuffle(otherWords).slice(0, 3);
  const choices     = shuffle([a5CorrectWord, ...distractors]);

  // — Prompt card — fly in from above
  const promptCard = document.getElementById('a5-prompt-card');
  promptCard.style.transition = 'none';
  promptCard.style.opacity   = '0';
  promptCard.style.transform = 'translateY(-120px) scale(0.4) rotate(-8deg)';
  promptCard.innerHTML = `
    <img src="Images/${prompt}.png" alt="${prompt}" draggable="false" />
    <div class="card-label">${prompt}</div>
  `;
  promptCard.onclick = () => playWordSound(prompt);

  // — Choice cards — start at corner origins
  const grid = document.getElementById('a5-grid');
  grid.innerHTML = '';
  const cardEls = choices.map((word, i) => {
    const card = document.createElement('div');
    card.className  = 'card a5-card';
    card.dataset.word   = word;
    card.dataset.corner = i;
    card.innerHTML = `
      <img src="Images/${word}.png" alt="${word}" draggable="false" />
      <div class="card-label">${word}</div>
    `;
    const rot = (Math.random() * 36 - 18).toFixed(1);
    card.style.transition = 'none';
    card.style.opacity    = '0';
    card.style.transform  = `translate(${A5_CORNERS[i].x}, ${A5_CORNERS[i].y}) scale(0.25) rotate(${rot}deg)`;
    card.addEventListener('click', () => onA5CardClick(card, word));
    grid.appendChild(card);
    return card;
  });

  // Hint GPU layers only while animating
  promptCard.style.willChange = 'transform, opacity';
  cardEls.forEach(c => { c.style.willChange = 'transform, opacity'; });

  // Double rAF: first frame commits the initial (off-screen) paint,
  // second frame starts transitions so the browser sees a real delta to animate.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

      // Prompt flies in from above
      promptCard.style.transition = `transform 0.55s ${SPRING}, opacity 0.55s ${SPRING}`;
      promptCard.style.opacity    = '1';
      promptCard.style.transform  = 'translateY(0) scale(1) rotate(0deg)';

      // Each choice card deals in from its corner
      cardEls.forEach((card, i) => {
        setTimeout(() => {
          card.style.transition = `transform 0.58s ${SPRING}, opacity 0.58s ${SPRING}`;
          card.style.transform  = 'translate(0,0) scale(1) rotate(0deg)';
          card.style.opacity    = '1';

          if (i === cardEls.length - 1) {
            // After the last card finishes (580 ms) + small buffer, clean up all
            // inline styles so CSS rules and hover effects work cleanly.
            a5TimerId = setTimeout(() => {
              cardEls.forEach(c => {
                c.style.transition  = '';
                c.style.transform   = '';  // back to CSS default (none)
                c.style.opacity     = '';  // back to CSS default (1)
                c.style.willChange  = '';  // release GPU layer
              });
              promptCard.style.transition = '';
              promptCard.style.transform  = '';
              promptCard.style.opacity    = '';
              promptCard.style.willChange = '';
              a5Locked = false;
            }, 640);   // 580 ms transition + 60 ms safety margin
          }
        }, 220 + i * 160);
      });
    });
  });
}

function onA5CardClick(card, word) {
  if (a5Locked) return;
  a5Locked = true;
  clearA5Timer();
  playWordSound(word);

  if (word === a5CorrectWord) {
    sessionData.a5.correct++;
    // ✅ Correct — card launches upward (border/shadow set instantly, only transform+opacity tweened)
    card.style.willChange  = 'transform, opacity';
    card.style.borderColor = '#2ecc71';
    card.style.boxShadow   = '0 0 50px rgba(46, 204, 113, 0.95)';
    card.style.transition  = 'transform 0.65s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 0.65s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
    card.style.transform   = 'translateY(-350px) scale(1.6) rotate(12deg)';
    card.style.opacity     = '0';

    // Other cards scatter back to their origin corners
    document.querySelectorAll('#a5-grid .a5-card').forEach((c, i) => {
      if (c === card) return;
      const ci  = parseInt(c.dataset.corner);
      const rot = (Math.random() * 50 - 25).toFixed(1);
      setTimeout(() => {
        c.style.willChange = 'transform, opacity';
        c.style.transition = 'transform 0.48s ease, opacity 0.48s ease';
        c.style.transform  = `translate(${A5_CORNERS[ci].x}, ${A5_CORNERS[ci].y}) scale(0.25) rotate(${rot}deg)`;
        c.style.opacity    = '0';
      }, 80 + i * 55);
    });

    showHUD('HUD/Correct.png', false);

    a5TimerId = setTimeout(() => {
      hideHUD();
      a5Round++;
      if (a5Round >= 5) {
        document.getElementById('a5-complete').style.display = 'flex';
      } else {
        setupA5Round();
      }
    }, 1900);

  } else {
    sessionData.a5.wrong++;
    addProblemWord('a5', a5PromptWord);
    // ❌ Wrong — shake and flash red, then let the player try again
    card.classList.add('shaking');
    showHUD('HUD/Incorrect.png', true);
    card.addEventListener('animationend', () => {
      card.classList.remove('shaking');
      a5Locked = false;
    }, { once: true });
  }
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  showScreen('start');

  // Wire A1 drop zone
  const dz1 = document.getElementById('a1-dropzone');
  dz1.addEventListener('dragover', e => { e.preventDefault(); if (!a1Locked) dz1.classList.add('drag-over'); });
  dz1.addEventListener('dragleave', () => dz1.classList.remove('drag-over'));
  dz1.addEventListener('drop', onDrop);

  // Wire A2 drop zone
  const dz2 = document.getElementById('a2-dropzone');
  dz2.addEventListener('dragover', e => { e.preventDefault(); if (!a2Locked) dz2.classList.add('drag-over'); });
  dz2.addEventListener('dragleave', () => dz2.classList.remove('drag-over'));
  dz2.addEventListener('drop', e => {
    e.preventDefault();
    dz2.classList.remove('drag-over');
    if (a2Locked || !draggedCard) return;
    const word = draggedWord;
    const card = draggedCard;
    draggedCard = null;
    draggedWord = null;
    if (word === a2CorrectRhyme) {
      handleA2Correct(card);
    } else {
      handleA2Wrong(card);
    }
  });
});
