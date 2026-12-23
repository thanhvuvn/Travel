import { Platform } from 'react-native';

async function sendFile(uri:string,mimeType:string,UTI:string) {
  const Sharing = await import('expo-sharing');
  if (!await Sharing.isAvailableAsync()) throw new Error('Thiết bị không hỗ trợ chia sẻ tệp.');
  await Sharing.shareAsync(uri,{mimeType,UTI});
}

export async function shareCsv(csv:string) {
  const {File,Paths} = await import('expo-file-system');
  const file = new File(Paths.cache,'vivu-places-'+Date.now()+'.csv');
  file.create();
  file.write(csv);
  await sendFile(file.uri,'text/csv','public.comma-separated-values-text');
}

export async function exportTrip(text:string) {
  const safe = text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const html = '<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Vivu AI</title><style>body{font:16px/1.65 system-ui;color:#142b49;padding:28px}h1{color:#215aca}main{white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><h1>Vivu AI</h1><main>'+safe+'</main></body></html>';
  if (Platform.OS === 'web') {
    const frame = document.createElement('iframe');
    frame.style.cssText='position:fixed;left:-10000px;width:800px;height:1000px;border:none';
    document.body.appendChild(frame);
    try {
      const page = frame.contentWindow;
      if (!page) throw new Error('Không mở được bản in.');
      page.document.open();
      page.document.write(html);
      page.document.close();
      await page.document.fonts.ready;
      page.focus();
      page.print();
    } finally { setTimeout(()=>frame.remove(),1000); }
    return;
  }
  const Print = await import('expo-print');
  const {uri} = await Print.printToFileAsync({html});
  await sendFile(uri,'application/pdf','com.adobe.pdf');
}

export async function copyText(text: string) {
  if (Platform.OS !== 'web') {
    const Clipboard = await import('expo-clipboard');
    return Clipboard.setStringAsync(text);
  }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.appendChild(area);
  try { area.select(); return document.execCommand('copy'); }
  finally { area.remove(); }
}
