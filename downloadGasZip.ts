import JSZip from 'jszip';
import {
  GAS_APPSSCRIPT_JSON,
  GAS_CODE_GS,
  GAS_INDEX_HTML,
  GAS_SETUP_GUIDE_MD,
} from './gasTemplates';

export async function downloadAppsScriptZip(): Promise<void> {
  const zip = new JSZip();
  zip.file('appsscript.json', GAS_APPSSCRIPT_JSON);
  zip.file('Code.gs', GAS_CODE_GS);
  zip.file('Index.html', GAS_INDEX_HTML);
  zip.file('SETUP_GUIDE.md', GAS_SETUP_GUIDE_MD);

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'MyTask-AI-AppsScript.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
