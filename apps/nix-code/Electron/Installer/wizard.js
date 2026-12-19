'use strict';

const root = document.documentElement;
const native = location.origin === 'https://setup.nix.local' ? window.chrome?.webview : undefined;
const sections = [...document.querySelectorAll('[data-step]')];
const steps = [...document.querySelectorAll('.steps li')];
const themes = [...document.querySelectorAll('[data-theme-pick]')];
const next = document.getElementById('next');
const back = document.getElementById('back');
const footerInfo = document.getElementById('footer-info');
const desktop = document.getElementById('desktop');
const destination = document.getElementById('destination');
const reviewDestination = document.getElementById('review-destination');
const browse = document.getElementById('browse');
const folderError = document.getElementById('folder-error');
const folderPreview = document.getElementById('folder-preview');
const previewPath = document.getElementById('preview-path');
const progressTrack = document.getElementById('progress');
const progressFill = document.getElementById('progress-fill');
const progressPercent = document.getElementById('progress-percent');
const progressNote = document.getElementById('progress-note');
const ariaArrow = next.lastElementChild;
let current = 'welcome';
let displayedProgress = 0;

if (native) {
  root.classList.add('native');
  document.getElementById('preview-badge').textContent = 'Instalador';
  document.getElementById('simulation-copy').hidden = true;
  document.querySelector('.edition > span').textContent = 'Aparência';
}

function setDestination(path) {
  destination.textContent = path;
  destination.title = path;
  reviewDestination.textContent = path;
  reviewDestination.title = path;
  folderError.hidden = true;
}

browse.addEventListener('click', () => {
  folderError.hidden = true;
  if (native) {
    native.postMessage('folder:browse');
    return;
  }
  folderPreview.returnValue = '';
  previewPath.value = destination.textContent;
  folderPreview.showModal();
  previewPath.select();
});

previewPath.addEventListener('input', () => previewPath.setCustomValidity(''));
folderPreview.querySelector('form').addEventListener('submit', event => {
  if (event.submitter?.value !== 'choose') return;
  if (/^(?:[a-z]:\\|%LOCALAPPDATA%\\).+/i.test(previewPath.value.trim())) return;
  event.preventDefault();
  previewPath.setCustomValidity('Digite um caminho completo, como D:\\Aplicativos\\NIX Amber.');
  previewPath.reportValidity();
});
folderPreview.addEventListener('close', () => {
  previewPath.setCustomValidity('');
  if (folderPreview.returnValue === 'choose') setDestination(previewPath.value.trim());
});

for (const button of themes) {
  button.addEventListener('click', () => {
    const theme = button.dataset.themePick;
    root.dataset.theme = theme;
    for (const option of themes) option.setAttribute('aria-pressed', String(option === button));
    setInstallerFaceTheme(theme);
  });
}

const nav = {
  welcome: { index: 0, label: 'Começar', forward: 'options' },
  options: { index: 1, label: 'Continuar', forward: 'review', back: 'welcome' },
  review: { index: 2, label: native ? 'Instalar' : 'Simular instalação', back: 'options' },
  installing: { index: 2 },
  complete: { index: 3, label: native ? 'Abrir Nix & Amber' : 'Recomeçar', back: native ? 'close' : undefined },
  failure: { index: 2, label: 'Tentar novamente', back: native ? 'close' : undefined },
};

function go(step, focus = true) {
  current = step;
  const state = nav[step];
  const active = sections.find(section => section.dataset.step === step);
  for (const section of sections) section.hidden = section !== active;
  for (const [index, item] of steps.entries()) {
    item.classList.toggle('done', index < state.index);
    if (index === state.index) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  }
  next.hidden = !state.label;
  next.firstChild.textContent = state.label || '';
  ariaArrow.hidden = step === 'failure';
  back.hidden = !state.back;
  back.textContent = state.back === 'close' ? 'Fechar' : 'Voltar';
  footerInfo.textContent = native
    ? ({ installing: 'Instalação em andamento', complete: 'Instalado para sua conta' }[step] || 'Instalação local')
    : (step === 'installing' ? 'Simulação em andamento' : 'Modo de demonstração');
  if (step === 'review') {
    document.getElementById('shortcut-summary').textContent = desktop.checked
      ? 'Atalhos no Iniciar e na área de trabalho' : 'Atalho no menu Iniciar';
  }
  if (focus) active.querySelector('h1').focus();
}

function renderProgress(value) {
  displayedProgress = Math.max(0, Math.min(100, Math.floor(value)));
  progressTrack.setAttribute('aria-valuenow', String(displayedProgress));
  progressPercent.textContent = displayedProgress + '%';
  progressFill.style.transform = 'scaleX(' + displayedProgress / 100 + ')';
  const text = !native ? 'Simulando a instalação.' : displayedProgress < 12 ? 'Preparando os arquivos.'
    : displayedProgress < 99 ? 'Instalando os arquivos e criando os atalhos.' : 'Finalizando a instalação.';
  if (progressNote.textContent !== text) progressNote.textContent = text;
}

async function finishProgress() {
  renderProgress(100);
  progressFill.getBoundingClientRect();
  await Promise.allSettled(progressFill.getAnimations().map(animation => animation.finished));
  if (current === 'installing') go('complete');
}

function simulate() {
  const duration = 1800;
  const start = performance.now();
  function tick(now) {
    const target = Math.min(100, Math.floor((now - start) / duration * 20) * 5);
    if (target >= 100) finishProgress();
    else {
      if (target > displayedProgress) renderProgress(target);
      requestAnimationFrame(tick);
    }
  }
  requestAnimationFrame(tick);
}

next.addEventListener('click', () => {
  if (nav[current].forward) go(nav[current].forward);
  else if (current === 'review') {
    go('installing');
    renderProgress(0);
    if (native) native.postMessage(desktop.checked ? 'install:desktop' : 'install:default');
    else simulate();
  } else if (current === 'complete') {
    if (native) native.postMessage('open');
    else go('welcome');
  } else if (current === 'failure') go('review');
});

back.addEventListener('click', () => {
  if (nav[current].back === 'close') native.postMessage('close');
  else if (nav[current].back) go(nav[current].back);
});

native?.addEventListener('message', ({ data }) => {
  if (data.event === 'folder') {
    setDestination(data.path);
  } else if (data.event === 'folder-error') {
    folderError.textContent = data.detail;
    folderError.hidden = false;
  } else if (data.event === 'progress' && current === 'installing') {
    if (Number.isInteger(data.percent) && data.percent > displayedProgress && data.percent < 100)
      renderProgress(data.percent);
  } else if (data.event === 'installed' && current === 'installing') {
    document.getElementById('result-label').textContent = 'Instalação concluída';
    document.getElementById('complete-copy').textContent = 'O Nix & Amber está pronto para abrir. Você também pode encontrá-lo no menu Iniciar.';
    finishProgress();
  } else if (data.event === 'error') {
    document.getElementById('failure-detail').textContent = data.detail;
    go('failure');
  }
});

setDestination(destination.textContent);
native?.postMessage('folder:current');
go('welcome', false);
