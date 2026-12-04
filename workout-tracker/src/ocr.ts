// Reading a report on the phone: PDF pages are rendered to images, then
// Google's on-device text recognition reads them (no upload, works offline).

import { Platform } from 'react-native';

export const ocrAvailable = Platform.OS === 'android' || Platform.OS === 'ios';

/** All the text in a PDF or image file (file:// URI). */
export async function readFileText(uri: string, mimeType?: string | null): Promise<string> {
  if (!ocrAvailable) throw new Error('Reading reports needs the phone app.');
  const TextRecognition = require('@react-native-ml-kit/text-recognition').default as typeof import('@react-native-ml-kit/text-recognition').default;
  const isPdf = /pdf/i.test(mimeType ?? '') || /\.pdf$/i.test(uri);
  let images = [uri];
  if (isPdf) {
    const PdfThumbnail = require('react-native-pdf-thumbnail').default as typeof import('react-native-pdf-thumbnail').default;
    // Big enough for small table text, small enough to stay fast.
    const pages = await PdfThumbnail.generateAllPages(uri, { quality: 90, maxWidth: 2000 });
    images = pages.slice(0, 6).map((p) => p.uri);
  }
  const texts: string[] = [];
  for (const img of images) texts.push((await TextRecognition.recognize(img)).text);
  return texts.join('\n');
}
