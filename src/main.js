import './styles/base.css';
import { loadStory } from './story-loader.js';

function showBootError(err) {
  console.error(err);
  const pre = document.createElement('pre');
  pre.className = 'boot-error';
  pre.textContent = String(err?.message ?? err);
  document.body.append(pre);
}

async function boot() {
  const model = await loadStory();
  document.documentElement.dataset.slides = String(model.slides.length);
}

boot().catch(showBootError);
