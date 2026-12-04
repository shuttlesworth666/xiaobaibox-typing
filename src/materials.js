import { PRESET_MATERIALS } from './presets.js';
import { state } from './state.js';

export function loadSavedCustomMaterials() {
  try {
    let deletedPresetIds = [];
    const delRaw = localStorage.getItem("clerk_deleted_presets_v1");
    if (delRaw) {
      const parsedDel = JSON.parse(delRaw);
      if (Array.isArray(parsedDel)) deletedPresetIds = parsedDel;
    }
    const remainingPresets = PRESET_MATERIALS.filter(m => !deletedPresetIds.includes(m.id));
    const saved = localStorage.getItem("clerk_custom_materials_v1");
    let customList = [];
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) customList = parsed;
    }
    const merged = [...customList, ...remainingPresets];
    state.materials = merged.length > 0 ? merged : [...PRESET_MATERIALS];
  } catch (e) {}
}

export function saveDeletedPresetId(id) {
  try {
    const delRaw = localStorage.getItem("clerk_deleted_presets_v1");
    let arr = delRaw ? JSON.parse(delRaw) : [];
    if (!Array.isArray(arr)) arr = [];
    if (!arr.includes(id)) arr.push(id);
    localStorage.setItem("clerk_deleted_presets_v1", JSON.stringify(arr));
  } catch (e) {}
}

export function saveCustomMaterialsToStorage() {
  try {
    const customOnly = state.materials.filter(m => String(m.id).startsWith("custom-"));
    localStorage.setItem("clerk_custom_materials_v1", JSON.stringify(customOnly));
  } catch (e) {}
}
