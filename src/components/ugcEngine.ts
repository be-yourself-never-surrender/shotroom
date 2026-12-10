import type {
  AIProvidersConfig,
  BibleCharacter,
  BibleLocation,
  BibleProp,
  ContinuityBibleData,
  Locale,
  Shot,
  UgcBeatDraft,
  UgcFramework,
  UgcHookVariant,
  UgcPlatform,
  UgcProductBrief,
} from '../types/studio';
import { generateCharacterPortraitWithAI, generateScriptWithAI } from '../lib/aiProviders';
import { renderStyledCharacterPortrait } from '../lib/demoRenderer';

export const UGC_FRAMEWORKS: {
  id: UgcFramework;
  label: string;
  badge: string;
  desc: string;
}[] = [
  {
    id: 'pas',
    label: 'Problem -> Agitate -> Solution (PAS)',
    badge: 'TOP CONVERTER',
    desc: 'Relatable pain hook, real product reveal, live proof, and strong yellow-basket CTA.',
  },
  {
    id: 'honest-review',
    label: 'Honest Skeptic Review',
    badge: 'HIGH RETENTION',
    desc: '"Honestly I thought this was overhyped..." builds high buyer trust for affiliates.',
  },
  {
    id: 'unboxing-asmr',
    label: 'Unboxing + First Impression',
    badge: 'VISUAL HOOK',
    desc: 'Tactile unboxing close-up, texture/build inspection, and instant first-try reaction.',
  },
  {
    id: 'three-reasons',
    label: '3 Reasons Everyone Is Switching',
    badge: 'FAST CUT',
    desc: 'Punchy listicle pacing optimized for 15s-30s TikTok Shop & Shopee Video feeds.',
  },
  {
    id: 'before-after',
    label: 'Before / After Demo Proof',
    badge: 'DEMO FIRST',
    desc: 'Shows the visual transformation immediately in frame 1 before explaining how it works.',
  },
];

export const UGC_PLATFORMS: { id: UgcPlatform; label: string; ctaDefaultId: string; ctaDefaultEn: string }[] = [
  {
    id: 'tiktok-shop',
    label: 'TikTok Shop (9:16)',
    ctaDefaultId: 'Mumpung promo masih aktif, langsung klik keranjang kuning di bawah sekarang!',
    ctaDefaultEn: 'Grab it from the yellow basket below before the flash deal runs out!',
  },
  {
    id: 'shopee-video',
    label: 'Shopee Video (9:16)',
    ctaDefaultId: 'Klaim voucher diskonnya langsung di keranjang oren kiri bawah ya!',
    ctaDefaultEn: 'Tap the orange basket link below to claim today\'s discount voucher!',
  },
  {
    id: 'reels',
    label: 'Instagram Reels (9:16)',
    ctaDefaultId: 'Cek link di bio atau komen MAU biar aku kirim link produknya!',
    ctaDefaultEn: 'Check the link in bio or comment LINK and I will send it right over!',
  },
  {
    id: 'shorts',
    label: 'YouTube Shorts (9:16)',
    ctaDefaultId: 'Link pembelian resmi sudah aku taruh di kolom deskripsi & pinned comment!',
    ctaDefaultEn: 'Official product link is pinned in the comments below!',
  },
];

export interface UgcCreatorTemplate {
  id: string;
  name: string;
  vibe: string;
  outfit: string;
  setting: string;
  colorTokens: [string, string, string];
  pitch: number;
  rate: number;
  seed: number;
}

export const UGC_CREATOR_TEMPLATES: UgcCreatorTemplate[] = [
  {
    id: 'ugc-nadia',
    name: 'Nadia Putri',
    vibe: 'Warm, relatable 24yo Indonesian beauty & lifestyle creator, natural glowing skin, friendly direct-to-camera energy',
    outfit: 'Soft cream ribbed knit cardigan, minimal gold hoops',
    setting: 'Sunlit minimalist bedroom vanity with warm morning window light',
    colorTokens: ['#D8C4A8', '#3B4A54', '#D9AE90'],
    pitch: 1.06,
    rate: 1.02,
    seed: 512041,
  },
  {
    id: 'ugc-raka',
    name: 'Raka Pratama',
    vibe: 'Sharp, trustworthy 27yo tech & everyday-carry reviewer, expressive hand gestures, crisp delivery',
    outfit: 'Charcoal heavyweight boxy tee, matte watch',
    setting: 'Clean warm-wood desk setup with soft LED practical lamp in background',
    colorTokens: ['#2E343E', '#C47B2B', '#C9A282'],
    pitch: 0.88,
    rate: 1.04,
    seed: 641920,
  },
  {
    id: 'ugc-sinta',
    name: 'Sinta Wijaya',
    vibe: 'Honest, practical 30yo home & wellness creator, warm smile, authentic everyday storytelling',
    outfit: 'Sage green linen overshirt over white top',
    setting: 'Bright airy modern kitchen counter with plants and natural daylight',
    colorTokens: ['#4A6656', '#E5DDD0', '#D4A98B'],
    pitch: 1.02,
    rate: 0.98,
    seed: 778104,
  },
  {
    id: 'ugc-kevin',
    name: 'Kevin Mahendra',
    vibe: 'Energetic 23yo streetwear & coffee lifestyle creator, casual smartphone handheld vibe',
    outfit: 'Olive utility jacket over black tee',
    setting: 'Cozy neighborhood coffee bar with warm bokeh and street daylight',
    colorTokens: ['#3E4D3B', '#1C2026', '#CFA486'],
    pitch: 0.92,
    rate: 1.06,
    seed: 834219,
  },
];

export interface UgcDemoProductPreset {
  id: string;
  productName: string;
  brandName: string;
  category: string;
  pricePromo: string;
  sellingPoints: string[];
  targetAudience: string;
  painPoint: string;
  accentHex: string;
  bottleShape: 'dropper' | 'can' | 'earbuds' | 'compact';
}

export const UGC_DEMO_PRODUCTS: UgcDemoProductPreset[] = [
  {
    id: 'prod-serum',
    productName: 'LumiDrop 15% Vitamin C Glass Serum',
    brandName: 'LumiLab',
    category: 'Skincare & Beauty',
    pricePromo: 'Rp89.000 (Diskon 45% + Free Ongkir)',
    sellingPoints: [
      'Cepat meresap dalam 5 detik tanpa rasa lengket',
      'Bantu cerahkan kulit kusam dan bekas jerawat dalam 7 hari',
      'Aman untuk kulit sensitif, sudah BPOM & travel-friendly',
    ],
    targetAudience: 'Pekerja & mahasiswa yang sering kena AC dan matahari',
    painPoint: 'Kulit kusam, kelihatan capek, dan serum lain lengket saat ditimpa sunscreen',
    accentHex: '#E5A93B',
    bottleShape: 'dropper',
  },
  {
    id: 'prod-earbuds',
    productName: 'AeroBuds Pro ANC Wireless Earbuds',
    brandName: 'SoundCraft',
    category: 'Tech & Gadgets',
    pricePromo: 'Rp249.000 (Flash Sale Hari Ini)',
    sellingPoints: [
      'Active Noise Cancelling 42dB meredam suara kereta dan kafe',
      'Baterai awet hingga 36 jam dengan fast charging 10 menit',
      'Mic jernih untuk meeting online dan suara bass bulat',
    ],
    targetAudience: 'Komuter, WFH, dan gamer kasual',
    painPoint: 'Susah fokus kerja di tempat ramai dan earbuds murah suaranya cempreng',
    accentHex: '#4EC4DB',
    bottleShape: 'earbuds',
  },
  {
    id: 'prod-coffee',
    productName: 'KopiPagi Oat Latte Cold Brew',
    brandName: 'KopiPagi',
    category: 'Food & Beverage',
    pricePromo: 'Rp59.000 / Paket 4 Botol',
    sellingPoints: [
      '100% Arabica Gayo dengan oat milk creamy, rendah gula',
      'Praktis tinggal kocok dan minum dingin langsung dari kulkas',
      'Bikin melek tanpa bikin lambung perih atau deg-degan',
    ],
    targetAudience: 'Pekerja sibuk yang butuh kopi enak setiap pagi tanpa antre',
    painPoint: 'Beli kopi kafe tiap hari boros sampai ratusan ribu per minggu',
    accentHex: '#C67B42',
    bottleShape: 'can',
  },
];

/**
 * Generates a crisp synthetic product packshot PNG for demo presets when the user
 * has not uploaded their own product photo yet.
 */
export function renderDemoProductPackshot(preset: UgcDemoProductPreset): string {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 25, w * 0.5, h * 0.5, w * 0.65);
  bg.addColorStop(0, '#272D38');
  bg.addColorStop(1, '#12151B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft podium shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.82, 118, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  if (preset.bottleShape === 'dropper') {
    // Glass dropper cap
    ctx.fillStyle = '#181B22';
    ctx.fillRect(w * 0.44, 72, w * 0.12, 54);
    ctx.fillStyle = '#D9DEE6';
    ctx.fillRect(w * 0.41, 126, w * 0.18, 34);
    // Frosted amber serum bottle
    const glass = ctx.createLinearGradient(w * 0.34, 160, w * 0.66, 415);
    glass.addColorStop(0, '#F5CE7A');
    glass.addColorStop(0.55, preset.accentHex);
    glass.addColorStop(1, '#8C5314');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.roundRect(w * 0.34, 160, w * 0.32, 255, 26);
    ctx.fill();
    // Clean minimalist white label
    ctx.fillStyle = '#F4F2EC';
    ctx.fillRect(w * 0.365, 215, w * 0.27, 146);
    ctx.fillStyle = '#14171D';
    ctx.font = '700 18px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(preset.brandName.toUpperCase(), w * 0.5, 252);
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#B86B2B';
    ctx.fillText('15% VIT-C', w * 0.5, 282);
    ctx.fillStyle = '#535B68';
    ctx.font = '500 11px Inter, sans-serif';
    ctx.fillText('GLOW SERUM', w * 0.5, 304);
    ctx.fillText('30ml / 1.0 fl oz', w * 0.5, 342);
  } else if (preset.bottleShape === 'earbuds') {
    // Matte charging case
    const caseGrad = ctx.createLinearGradient(w * 0.26, 150, w * 0.74, 380);
    caseGrad.addColorStop(0, '#2B3340');
    caseGrad.addColorStop(1, '#11151C');
    ctx.fillStyle = caseGrad;
    ctx.beginPath();
    ctx.roundRect(w * 0.26, 165, w * 0.48, 225, 48);
    ctx.fill();
    ctx.strokeStyle = preset.accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.28, 240);
    ctx.lineTo(w * 0.72, 240);
    ctx.stroke();
    ctx.fillStyle = preset.accentHex;
    ctx.beginPath();
    ctx.arc(w * 0.5, 278, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ECEFF4';
    ctx.font = '700 18px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(preset.brandName.toUpperCase(), w * 0.5, 330);
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#9BA3B0';
    ctx.fillText('ANC PRO 42dB', w * 0.5, 354);
  } else {
    // Sleek Cold Brew bottle/can
    const canGrad = ctx.createLinearGradient(w * 0.34, 110, w * 0.66, 415);
    canGrad.addColorStop(0, '#E8C39E');
    canGrad.addColorStop(0.5, preset.accentHex);
    canGrad.addColorStop(1, '#5E3419');
    ctx.fillStyle = canGrad;
    ctx.beginPath();
    ctx.roundRect(w * 0.35, 118, w * 0.3, 295, 22);
    ctx.fill();
    ctx.fillStyle = '#181412';
    ctx.fillRect(w * 0.35, 200, w * 0.3, 125);
    ctx.fillStyle = '#F5E8D8';
    ctx.font = '700 20px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(preset.brandName.toUpperCase(), w * 0.5, 245);
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#E5A93B';
    ctx.fillText('OAT COLD BREW', w * 0.5, 275);
    ctx.fillStyle = '#B8A89A';
    ctx.fillText('250ml ARABICA', w * 0.5, 302);
  }

  return canvas.toDataURL('image/png');
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Renders a genuine 9:16 vertical UGC frame compositing BOTH the locked Creator persona
 * AND the user's ACTUAL uploaded product photo so every affiliate beat visually features
 * their exact product packaging!
 */
export async function renderUgcShotFrame(
  brief: UgcProductBrief,
  beat: Pick<UgcBeatDraft, 'stage' | 'onScreenCaption'>,
  creatorAvatarUrl: string
): Promise<string> {
  const w = 540;
  const h = 960;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const [productImg, creatorImg] = await Promise.all([
    loadImg(brief.productImageUrl),
    loadImg(creatorAvatarUrl),
  ]);

  // Authentic smartphone daylight/room backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  if (beat.stage === 'PRODUCT B-ROLL') {
    bg.addColorStop(0, '#1D222B');
    bg.addColorStop(0.55, '#141820');
    bg.addColorStop(1, '#0B0D12');
  } else if (beat.stage === 'PROBLEM') {
    bg.addColorStop(0, '#1B222D');
    bg.addColorStop(1, '#0F131A');
  } else {
    bg.addColorStop(0, '#232833');
    bg.addColorStop(0.55, '#191D26');
    bg.addColorStop(1, '#0D1016');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft natural window light bokeh
  const glow = ctx.createRadialGradient(w * 0.25, h * 0.22, 10, w * 0.3, h * 0.25, 340);
  glow.addColorStop(0, 'rgba(244, 206, 146, 0.24)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  if (beat.stage === 'PRODUCT B-ROLL') {
    // Tabletop studio podium with user's REAL product photo front-and-center!
    ctx.fillStyle = '#181C24';
    ctx.fillRect(0, h * 0.64, w, h * 0.36);
    ctx.strokeStyle = 'rgba(229, 169, 59, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.64);
    ctx.lineTo(w, h * 0.64);
    ctx.stroke();

    if (productImg) {
      const boxSize = 350;
      const ratio = Math.min(boxSize / productImg.naturalWidth, boxSize / productImg.naturalHeight);
      const dw = productImg.naturalWidth * ratio;
      const dh = productImg.naturalHeight * ratio;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 36;
      ctx.shadowOffsetY = 18;
      ctx.beginPath();
      ctx.roundRect((w - dw) / 2, h * 0.26 + (boxSize - dh) / 2, dw, dh, 20);
      ctx.clip();
      ctx.drawImage(productImg, (w - dw) / 2, h * 0.26 + (boxSize - dh) / 2, dw, dh);
      ctx.restore();
    }
  } else {
    // Creator vertical selfie/handheld frame (crop out top/bottom slate headers if source is a ref sheet)
    if (creatorImg) {
      const cropTop = creatorImg.naturalHeight >= 300 ? 40 : 0;
      const cropBottom = creatorImg.naturalHeight >= 300 ? 34 : 0;
      const srcH = Math.max(40, creatorImg.naturalHeight - cropTop - cropBottom);
      const srcW = Math.max(40, Math.round(creatorImg.naturalWidth * 0.64));
      const scale = Math.max(w / srcW, h / srcH);
      const dw = srcW * scale;
      const dh = srcH * scale;
      ctx.save();
      ctx.globalAlpha = beat.stage === 'PROBLEM' ? 0.84 : 0.96;
      ctx.drawImage(
        creatorImg,
        0,
        cropTop,
        srcW,
        srcH,
        (w - dw) / 2,
        (h - dh) / 2,
        dw,
        dh
      );
      ctx.restore();
    }

    // Bottom dark fade for legibility
    const fade = ctx.createLinearGradient(0, h * 0.48, 0, h);
    fade.addColorStop(0, 'rgba(10,12,16,0)');
    fade.addColorStop(0.65, 'rgba(10,12,16,0.68)');
    fade.addColorStop(1, 'rgba(8,10,14,0.92)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, h * 0.48, w, h * 0.52);

    // Composite user's REAL product photo into foreground hand/callout card for HOOK, DEMO & CTA!
    if (productImg && beat.stage !== 'PROBLEM') {
      const cardW = beat.stage === 'DEMO & PROOF' ? 210 : 178;
      const cardH = beat.stage === 'DEMO & PROOF' ? 210 : 178;
      const px = w - cardW - 26;
      const py = beat.stage === 'CTA' ? h * 0.44 : h * 0.49;

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#11141B';
      ctx.beginPath();
      ctx.roundRect(px - 6, py - 6, cardW + 12, cardH + 12, 18);
      ctx.fill();
      ctx.strokeStyle = '#E5A93B';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.roundRect(px, py, cardW, cardH, 14);
      ctx.clip();
      const ratio = Math.max(cardW / productImg.naturalWidth, cardH / productImg.naturalHeight);
      const dw = productImg.naturalWidth * ratio;
      const dh = productImg.naturalHeight * ratio;
      ctx.drawImage(productImg, px + (cardW - dw) / 2, py + (cardH - dh) / 2, dw, dh);
      ctx.restore();
    }
  }

  // Top UGC Stage & Camera Telemetry pill
  ctx.fillStyle = 'rgba(10, 12, 16, 0.78)';
  ctx.beginPath();
  ctx.roundRect(20, 24, 182, 30, 6);
  ctx.fill();
  ctx.fillStyle = beat.stage === 'HOOK' || beat.stage === 'CTA' ? '#E5A93B' : '#7DE6F8';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`UGC // ${beat.stage}`, 32, 43);

  // Promo Badge on CTA shot
  if (beat.stage === 'CTA' && brief.pricePromo.trim()) {
    ctx.fillStyle = '#E5A93B';
    ctx.beginPath();
    ctx.roundRect(24, h * 0.69, w - 48, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#0B0C0E';
    ctx.font = '700 15px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(brief.pricePromo.slice(0, 44), w / 2, h * 0.69 + 27);
  }

  // Upper-top kinetic UGC headline sticker (leaves lower-third completely clean for live T1 Subtitles!)
  if (beat.onScreenCaption.trim()) {
    const cap = beat.onScreenCaption.trim();
    ctx.save();
    ctx.font = '700 18px Inter, sans-serif';
    ctx.textAlign = 'center';
    const words = cap.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > w - 92 && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    const showLines = lines.slice(0, 2);
    const boxH = showLines.length * 25 + 16;
    const boxY = 108;
    ctx.fillStyle = 'rgba(12, 14, 20, 0.84)';
    ctx.beginPath();
    ctx.roundRect(30, boxY, w - 60, boxH, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 169, 59, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#F7F8FA';
    showLines.forEach((ln, idx) => {
      ctx.fillText(ln, w / 2, boxY + 25 + idx * 25);
    });
    ctx.restore();
  }

  return canvas.toDataURL('image/jpeg', 0.9);
}

/**
 * Generates 3 A/B Hook variants tailored to the product, pain point, framework, and language.
 */
export function buildUgcHooks(brief: UgcProductBrief): UgcHookVariant[] {
  const isId = brief.language === 'id';
  const prod = brief.productName || 'produk ini';
  const pain = brief.painPoint || (isId ? 'masalah harian yang bikin ribet' : 'everyday frustration');
  const firstBenefit = brief.sellingPoints[0] || (isId ? 'hasilnya langsung kerasa' : 'instant visible results');

  if (isId) {
    return [
      {
        id: 'hook-pain',
        angle: 'Pain-Point Relatable',
        text: `Capek banget nggak sih sama ${pain.toLowerCase()}? Untung akhirnya nemu ${prod}!`,
      },
      {
        id: 'hook-skeptic',
        angle: 'Honest Skeptic Review',
        text: `Jujur awalnya aku kira ${prod} cuma ikut-ikutan viral, ternyata pas dicoba langsung bikin kaget!`,
      },
      {
        id: 'hook-curiosity',
        angle: 'Stop-Scroll Curiosity',
        text: `Jangan checkout dulu sebelum lihat tes nyata ${prod} ini: beneran ${firstBenefit.toLowerCase()}!`,
      },
    ];
  }

  return [
    {
      id: 'hook-pain',
      angle: 'Pain-Point Relatable',
      text: `If you are tired of dealing with ${pain.toLowerCase()}, stop scrolling and look at ${prod}.`,
    },
    {
      id: 'hook-skeptic',
      angle: 'Honest Skeptic Review',
      text: `Honestly I thought ${prod} was pure TikTok hype until I actually tested it myself.`,
    },
    {
      id: 'hook-curiosity',
      angle: 'Stop-Scroll Curiosity',
      text: `Do not buy anything else until you see how ${prod} actually delivers ${firstBenefit.toLowerCase()}.`,
    },
  ];
}

/**
 * Builds the 5-beat high-converting UGC Affiliate campaign storyboard with real
 * 9:16 product-composited previews, synced VO, captions, and SFX cues.
 */
export async function generateUgcCampaignDraft(
  brief: UgcProductBrief,
  selectedHookText: string,
  providers: AIProvidersConfig
): Promise<{
  beats: UgcBeatDraft[];
  creatorAvatarUrl: string;
}> {
  const isId = brief.language === 'id';
  const tpl =
    UGC_CREATOR_TEMPLATES.find((c) => c.id === brief.creatorId) || UGC_CREATOR_TEMPLATES[0];

  const creatorChar: BibleCharacter = {
    id: `char-${brief.creatorId}`,
    handle: `@${brief.creatorName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'creator'}`,
    name: brief.creatorName,
    role: 'UGC Affiliate Creator',
    visualDna: brief.creatorVibe,
    wardrobe: brief.creatorOutfit,
    distinguishingMarks: 'Authentic smartphone framing, natural eye contact',
    colorTokens: tpl.colorTokens,
    lockedSeed: tpl.seed,
    canvasPos: { x: 40, y: 36 },
    voiceProfile: {
      providerVoiceId: 'EXAVITQu4vr4xnSDxMaL',
      tone: 'Conversational UGC affiliate host',
      pitch: tpl.pitch,
      rate: tpl.rate,
    },
  };

  let creatorAvatarUrl = brief.creatorAvatarUrl;
  if (!creatorAvatarUrl) {
    if (providers.image.provider !== 'demo' && (providers.image.apiKey?.trim() || providers.image.provider === 'comfyui')) {
      const portraitRes = await generateCharacterPortraitWithAI(
        creatorChar,
        'realistic',
        '',
        `Authentic vertical smartphone UGC creator portrait in ${brief.creatorSetting}, wearing ${brief.creatorOutfit}, friendly natural eye contact`,
        providers,
        0,
        'portrait-closeup'
      );
      creatorAvatarUrl = portraitRes.mediaUrl;
    } else {
      creatorAvatarUrl = renderStyledCharacterPortrait(creatorChar, 'realistic', brief.creatorOutfit, 0);
    }
  }

  const totalSec = Math.max(15, brief.durationSeconds || 30);
  const d1 = Math.max(3, Math.round(totalSec * 0.14));
  const d2 = Math.max(3, Math.round(totalSec * 0.18));
  const d3 = Math.max(4, Math.round(totalSec * 0.22));
  const d4 = Math.max(4, Math.round(totalSec * 0.26));
  const d5 = Math.max(3, totalSec - d1 - d2 - d3 - d4);

  const b1 = brief.sellingPoints[0] || (isId ? 'Hasilnya langsung terasa' : 'Instant noticeable results');
  const b2 = brief.sellingPoints[1] || (isId ? 'Kualitas premium harga ramah' : 'Premium quality at a great price');
  const b3 = brief.sellingPoints[2] || (isId ? 'Praktis dipakai tiap hari' : 'Effortless everyday use');

  // Framework-specific conversion beat templates (distinct structure for PAS, Honest Review, Unboxing, 3 Reasons, Before/After!)
  const secondStageCopy = (() => {
    if (brief.framework === 'unboxing-asmr') {
      return {
        vo: isId
          ? `Pas paket ${brief.productName} sampai, packaging-nya rapi banget dan langsung kelihatan niat dari ${brief.brandName}.`
          : `Right out of the box, the build and packaging quality on ${brief.productName} from ${brief.brandName} feels way above its price.`,
        cap: isId ? 'UNBOXING FIRST IMPRESSION' : 'UNBOXING FIRST LOOK',
      };
    }
    if (brief.framework === 'three-reasons') {
      return {
        vo: isId
          ? `Alasan pertama kenapa ini viral banget: ${b1.toLowerCase()}. Nggak heran stoknya sering ludes.`
          : `Reason number one everyone is switching to this: ${b1.toLowerCase()}.`,
        cap: `ALASAN #1: ${b1.slice(0, 28)}`,
      };
    }
    if (brief.framework === 'before-after') {
      return {
        vo: isId
          ? `Lihat kondisinya sebelum pakai: ${brief.painPoint.toLowerCase()}. Bedanya jauh banget setelah rutin pakai ini.`
          : `Here was the before state: ${brief.painPoint.toLowerCase()}. Watch how fast that changed.`,
        cap: isId ? 'BEFORE VS AFTER NYATA' : 'REAL BEFORE VS AFTER',
      };
    }
    if (brief.framework === 'honest-review') {
      return {
        vo: isId
          ? `Aku sempat ragu karena harganya ${brief.pricePromo || 'terjangkau'}, takut cuma gimmick iklan doang.`
          : `I was genuinely skeptical at first because of the ${brief.pricePromo || 'affordable'} price tag.`,
        cap: isId ? 'JUJUR AWALNYA RAGU...' : 'SKEPTIC TEST...',
      };
    }
    return {
      vo: isId
        ? `Dulu aku paling kesel sama masalah ${brief.painPoint.toLowerCase()}. Udah coba macam-macam tapi tetep zonk.`
        : `I used to struggle with ${brief.painPoint.toLowerCase()} every single day and nothing really fixed it.`,
      cap: isId ? 'RELATE BANGET?' : 'SOUND FAMILIAR?',
    };
  })();

  let rawBeats: Omit<UgcBeatDraft, 'previewUrl'>[] = [
    {
      id: 'ugc-beat-1',
      stage: 'HOOK',
      duration: d1,
      shotType: '9:16 Front-Cam Selfie Close-Up',
      cameraMotion: 'handheld',
      visualDirection: `${brief.creatorName} holds ${brief.productName} directly toward the smartphone camera in ${brief.creatorSetting}, authentic eye contact, ${brief.cameraStyle}. Keep product packaging identical to #product-hero reference.`,
      voiceOver: selectedHookText,
      onScreenCaption: isId
        ? `WAJIB TAHU: ${brief.productName.slice(0, 26)}`
        : `WAIT: ${brief.productName.slice(0, 28)}`,
      sfxPreset: 'door-chime',
    },
    {
      id: 'ugc-beat-2',
      stage: 'PROBLEM',
      duration: d2,
      shotType: '9:16 Relatable Medium Close-Up',
      cameraMotion: 'push-in',
      visualDirection: `Relatable candid shot of ${brief.creatorName} discussing ${brief.painPoint} in ${brief.creatorSetting}, natural handheld smartphone movement.`,
      voiceOver: secondStageCopy.vo,
      onScreenCaption: secondStageCopy.cap,
      sfxPreset: 'city-wind',
    },
    {
      id: 'ugc-beat-3',
      stage: 'PRODUCT B-ROLL',
      duration: d3,
      shotType: '9:16 Macro Product Hero Packshot',
      cameraMotion: 'push-in',
      visualDirection: `Clean sunlit macro B-roll showcasing ${brief.productName} by ${brief.brandName} resting on a tidy surface matching #product-hero packaging, crisp texture detail, soft natural shadows.`,
      voiceOver: isId
        ? `Kenalin ${brief.productName} dari ${brief.brandName}. Keunggulan utamanya: ${b1.toLowerCase()}.`
        : `Meet ${brief.productName} by ${brief.brandName}. Right away, ${b1.toLowerCase()}.`,
      onScreenCaption: b1.slice(0, 34),
      sfxPreset: 'camera-shutter',
    },
    {
      id: 'ugc-beat-4',
      stage: 'DEMO & PROOF',
      duration: d4,
      shotType: '9:16 In-Hand Demo & Texture Close-Up',
      cameraMotion: 'handheld',
      visualDirection: `${brief.creatorName} actively demonstrates ${brief.productName} in hand showing real results and packaging consistency with #product-hero in ${brief.creatorSetting}, enthusiastic authentic reaction.`,
      voiceOver: isId
        ? `Ditambah lagi ${b2.toLowerCase()}, dan ${b3.toLowerCase()}. Cocok banget buat ${brief.targetAudience.toLowerCase()}!`
        : `Plus ${b2.toLowerCase()}, and ${b3.toLowerCase()}. Built for ${brief.targetAudience.toLowerCase()}.`,
      onScreenCaption: b2.slice(0, 34),
      sfxPreset: 'clock-tick',
    },
    {
      id: 'ugc-beat-5',
      stage: 'CTA',
      duration: d5,
      shotType: '9:16 Creator + Product CTA End-Card',
      cameraMotion: 'pull-out',
      visualDirection: `${brief.creatorName} smiles holding ${brief.productName} beside face pointing downward toward shopping basket overlay in ${brief.creatorSetting}, bright confident lighting.`,
      voiceOver: `${brief.pricePromo ? `${isId ? 'Mumpung harganya' : 'Right now it is'} ${brief.pricePromo}. ` : ''}${brief.ctaText}`,
      onScreenCaption: isId ? 'CEK KERANJANG SEKARANG' : 'TAP LINK BELOW',
      sfxPreset: 'door-chime',
    },
  ];

  // If user connected an external LLM (9router, Gemini, OpenAI, Claude, Ollama), dynamically enrich VO & Hook copy via AI!
  if (providers.script.provider !== 'demo' && (providers.script.apiKey || providers.script.provider === 'ollama')) {
    try {
      const llmRes = await generateScriptWithAI(
        {
          premise: `Write 5 ultra-natural conversational ${isId ? 'Indonesian TikTok/Shopee affiliate' : 'English UGC'} voice-over lines (1 per beat: HOOK, PROBLEM, PRODUCT B-ROLL, DEMO & PROOF, CTA) using framework "${brief.framework}" for product "${brief.productName}" by "${brief.brandName}". Pain point: "${brief.painPoint}". Benefits: ${brief.sellingPoints.join('; ')}. Promo: "${brief.pricePromo}". CTA: "${brief.ctaText}". Return ONLY a JSON array of 5 strings: ["hook line", "problem line", "broll line", "demo line", "cta line"].`,
          genre: 'Commercial Film',
          targetDurationSeconds: totalSec,
          avgBeatSeconds: Math.round(totalSec / 5),
          visualStyle: brief.cameraStyle,
          language: brief.language,
        },
        providers
      );
      const arrMatch = llmRes.scriptText.match(/\[[\s\S]*\]/);
      if (arrMatch) {
        const parsedLines = JSON.parse(arrMatch[0]) as string[];
        if (Array.isArray(parsedLines) && parsedLines.length >= 5) {
          rawBeats = rawBeats.map((b, i) => ({
            ...b,
            voiceOver: String(parsedLines[i] || b.voiceOver),
          }));
        }
      }
    } catch {
      // Keep clean offline framework copy if upstream LLM errors
    }
  }

  const beats: UgcBeatDraft[] = [];
  for (const rb of rawBeats) {
    const previewUrl = await renderUgcShotFrame(brief, rb, creatorAvatarUrl);
    beats.push({ ...rb, previewUrl });
  }

  return { beats, creatorAvatarUrl };
}

/**
 * Converts an approved UGC Affiliate Campaign into a full Shotroom production
 * (9:16 Vertical Continuity Bible with locked Creator + Real Product Photo + wired Node Canvas & Timeline).
 */
export function buildUgcProductionPackage(
  brief: UgcProductBrief,
  beats: UgcBeatDraft[],
  creatorAvatarUrl: string
): {
  title: string;
  genre: string;
  logline: string;
  scriptText: string;
  bible: ContinuityBibleData;
  shots: Shot[];
} {
  const tpl =
    UGC_CREATOR_TEMPLATES.find((c) => c.id === brief.creatorId) || UGC_CREATOR_TEMPLATES[0];

  const creatorHandle = `@${brief.creatorName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'creator'}`;
  const creatorChar: BibleCharacter = {
    id: 'char-ugc-host',
    handle: creatorHandle,
    name: brief.creatorName,
    role: 'UGC Affiliate Creator',
    visualDna: brief.creatorVibe,
    wardrobe: brief.creatorOutfit,
    distinguishingMarks: 'Consistent face, authentic smartphone UGC look, natural skin texture',
    colorTokens: tpl.colorTokens,
    lockedSeed: tpl.seed,
    referenceImageUrl: creatorAvatarUrl,
    castingApproved: true,
    scriptAppearances: beats.length,
    canvasPos: { x: 40, y: 36 },
    voiceProfile: {
      providerVoiceId: 'EXAVITQu4vr4xnSDxMaL',
      tone: 'Energetic conversational UGC creator',
      pitch: tpl.pitch,
      rate: tpl.rate,
    },
  };

  const heroProduct: BibleProp = {
    id: 'prop-ugc-product',
    handle: '#product-hero',
    name: brief.productName,
    description: `EXACT product packaging of ${brief.productName} by ${brief.brandName}. Preserve exact shape, logo, typography, label colors, and proportions from reference image without morphing.`,
    material: `${brief.category} retail packaging (${brief.brandName})`,
    lockedSeed: 882104,
    referenceImageUrl: brief.productImageUrl,
    canvasPos: { x: 278, y: 36 },
  };

  const ugcLocation: BibleLocation = {
    id: 'loc-ugc-set',
    handle: '@ugc-set',
    name: brief.creatorSetting.slice(0, 38).toUpperCase(),
    description: brief.creatorSetting,
    lighting: 'Authentic soft window daylight + gentle smartphone ring fill',
    atmosphere: 'Clean lived-in relatable creator environment, natural depth of field',
    palette: ['#1D222B', '#2B3240', '#E5A93B', '#F4F2EC'],
    lockedSeed: 441209,
    referenceImageUrl: beats[2]?.previewUrl || brief.productImageUrl,
    canvasPos: { x: 516, y: 36 },
  };

  const bible: ContinuityBibleData = {
    characters: [creatorChar],
    props: [heroProduct],
    locations: [ugcLocation],
    look: {
      aspectRatio: '9:16',
      fps: 30,
      artStyle: 'realistic',
      cameraSpec: 'iPhone 16 Pro Vertical 9:16',
      lensSpec: '24mm f/1.8 Authentic UGC Handheld',
      lightingStyle: brief.cameraStyle,
      stylePrefix: `Authentic vertical 9:16 UGC affiliate video frame, ${brief.cameraStyle}, natural candid smartphone realism, crisp focus on product label`,
      negativePrompt: 'warped text on product label, morphed bottle shape, extra fingers holding product, robotic corporate look, watermark',
      defaultLut: 'neutral',
    },
  };

  const scriptLines: string[] = [
    `TITLE: UGC - ${brief.productName.toUpperCase()}`,
    `GENRE: UGC Affiliate (${brief.platform})`,
    `DURATION: ${brief.durationSeconds}s`,
    `LOOK: 9:16 Vertical Smartphone UGC, ${brief.cameraStyle}`,
    '',
    `INT. ${ugcLocation.name} - DAY`,
    '',
  ];

  const stamp = Date.now();
  const shots: Shot[] = beats.map((beat, idx) => {
    scriptLines.push(`[SHOT: ${beat.shotType} | MOTION: ${beat.cameraMotion} | SFX: ${beat.sfxPreset} | DUR: ${beat.duration}s]`);
    scriptLines.push(beat.visualDirection);
    scriptLines.push('');
    scriptLines.push(brief.creatorName.toUpperCase());
    scriptLines.push(beat.voiceOver);
    scriptLines.push('');

    const shotId = `ugc-shot-${stamp}-${idx + 1}`;
    const revId = `rev-${shotId}-v1`;
    return {
      id: shotId,
      code: `SH${String(idx + 1).padStart(2, '0')}`,
      sceneNumber: idx < 2 ? 1 : idx < 4 ? 2 : 3,
      title: `${beat.stage}: ${brief.productName.slice(0, 20)}`,
      shotType: beat.shotType,
      duration: beat.duration,
      transition: idx === 0 ? 'cut' : 'cut',
      actionPrompt: beat.visualDirection,
      cameraMotion: beat.cameraMotion,
      characterIds: beat.stage === 'PRODUCT B-ROLL' ? [] : [creatorChar.id],
      propIds: beat.stage === 'PROBLEM' ? [] : [heroProduct.id],
      locationId: ugcLocation.id,
      parentShotId: idx > 0 ? `ugc-shot-${stamp}-${idx}` : undefined,
      canvasPos: {
        x: 60 + (idx < 2 ? 0 : idx < 4 ? 1 : 2) * 580,
        y: 270 + (idx % 2) * 205,
      },
      seed: heroProduct.lockedSeed + idx * 17,
      mediaType: 'image',
      mediaUrl: beat.previewUrl,
      activeRevisionId: revId,
      revisions: [
        {
          id: revId,
          version: 1,
          mediaType: 'image',
          mediaUrl: beat.previewUrl,
          promptUsed: beat.visualDirection,
          providerUsed: 'UGC Product Compositor',
          seed: heroProduct.lockedSeed + idx * 17,
          note: `${beat.stage} beat with locked product & creator`,
          createdAt: new Date().toISOString(),
        },
      ],
      annotations: [],
      grade: {
        lut: 'neutral',
        exposure: 2,
        contrast: 4,
        saturation: 6,
        temperature: 2,
        vignette: 12,
        grain: 6,
        letterbox: false,
      },
      transform: { scale: 1, offsetX: 0, offsetY: 0, flipX: false },
      voice: {
        characterId: creatorChar.id,
        speakerName: creatorChar.name,
        text: beat.voiceOver,
        voiceId: creatorChar.voiceProfile.providerVoiceId,
        pitch: creatorChar.voiceProfile.pitch,
        rate: creatorChar.voiceProfile.rate,
        volume: 0.95,
        status: 'ready',
      },
      sfx: {
        preset: beat.sfxPreset,
        prompt: `Snappy UGC transition foley: ${beat.sfxPreset}`,
        volume: 0.45,
        status: 'ready',
      },
      subtitle: beat.onScreenCaption || beat.voiceOver,
    };
  });

  return {
    title: `UGC - ${brief.productName.toUpperCase()}`,
    genre: `UGC Affiliate (${brief.platform})`,
    logline: `${brief.brandName} ${brief.productName} affiliate video (${brief.framework.toUpperCase()})`,
    scriptText: scriptLines.join('\n'),
    bible,
    shots,
  };
}
