import { Injectable } from '@nestjs/common';

export type ContentType = 'video' | 'article' | 'model3d';

export interface ContentItem {
  id: string;
  type: ContentType;
  title: string;
  /** Video / 3D: where the screen loads media from (CDN, BioDigital). Article: text body. */
  url?: string;
  body?: string;
  snomed: string[]; // tags used by recommendations later
}

/**
 * Practice library. Real app: content catalog schema pointing to Sanity, the app's JSON and BioDigital.
 * The video is a public CC0 sample from MDN.
 */
const ITEMS: ContentItem[] = [
  {
    id: 'video-t2d-intro',
    type: 'video',
    title: 'Understanding type 2 diabetes',
    url: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    snomed: ['44054006'],
  },
  {
    id: 'model3d-pancreas',
    type: 'model3d',
    title: 'Pancreas (3D model)',
    url: 'https://human.biodigital.com/widget/?m=pancreas', // needs a BioDigital developer key in the real app
    snomed: ['44054006', '73211009'],
  },
  {
    id: 'article-healthy-eating',
    type: 'article',
    title: 'Healthy eating with diabetes',
    body: 'Fill half your plate with vegetables, a quarter with lean protein and a quarter with whole grains. Choose water instead of sugary drinks.',
    snomed: ['44054006'],
  },
  {
    id: 'video-blood-pressure',
    type: 'video',
    title: 'Managing high blood pressure',
    url: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    snomed: ['38341003'],
  },
  {
    id: 'article-download-app',
    type: 'article',
    title: 'Download our clinic app (facility content)',
    body: 'See your test results and book appointments in the clinic app.',
    snomed: [],
  },
];

@Injectable()
export class ContentCatalogService {
  list(): ContentItem[] {
    return ITEMS;
  }

  find(id: string): ContentItem | undefined {
    return ITEMS.find((i) => i.id === id);
  }
}
