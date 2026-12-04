import { loadSavedCustomMaterials } from './materials.js';
import { buildActiveClausesQueue } from './pacing.js';
import { initSpeechVoices } from './speech.js';
import { populateMaterialSelect, runGradingAndRenderReport } from './ui.js';
import { bindAllEvents } from './events.js';

window.addEventListener("DOMContentLoaded", () => {
  loadSavedCustomMaterials();
  initSpeechVoices();
  populateMaterialSelect();
  buildActiveClausesQueue();
  bindAllEvents();
  runGradingAndRenderReport(null, null, false);
});
