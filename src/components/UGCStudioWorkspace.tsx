import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Eye,
  Lock,
  Megaphone,
  Mic,
  Package,
  Play,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Upload,
  User,
  Wand2,
} from 'lucide-react';
import type {
  AIProvidersConfig,
  ContinuityBibleData,
  Locale,
  Shot,
  UgcBeatDraft,
  UgcFramework,
  UgcHookVariant,
  UgcPlatform,
  UgcProductBrief,
} from '../types/studio';
import {
  buildUgcHooks,
  buildUgcProductionPackage,
  generateUgcCampaignDraft,
  renderDemoProductPackshot,
  renderUgcShotFrame,
  UGC_CREATOR_TEMPLATES,
  UGC_DEMO_PRODUCTS,
  UGC_FRAMEWORKS,
  UGC_PLATFORMS,
} from './ugcEngine';

interface UGCStudioWorkspaceProps {
  providers: AIProvidersConfig;
  locale: Locale;
  onLaunchUgcProduction: (pkg: {
    title: string;
    genre: string;
    logline: string;
    scriptText: string;
    bible: ContinuityBibleData;
    shots: Shot[];
  }) => void;
  onNotify: (msg: string) => void;
}

export const UGCStudioWorkspace: React.FC<UGCStudioWorkspaceProps> = ({
  providers,
  locale,
  onLaunchUgcProduction,
  onNotify,
}) => {
  const defaultProduct = UGC_DEMO_PRODUCTS[0];
  const defaultCreator = UGC_CREATOR_TEMPLATES[0];

  const [brief, setBrief] = useState<UgcProductBrief>(() => {
    try {
      const saved = localStorage.getItem('shotroom-ugc-brief-v1');
      if (saved) return JSON.parse(saved) as UgcProductBrief;
    } catch {
      // ignore storage errors
    }
    return {
      productName: defaultProduct.productName,
      brandName: defaultProduct.brandName,
      category: defaultProduct.category,
      pricePromo: defaultProduct.pricePromo,
      sellingPoints: [...defaultProduct.sellingPoints],
      targetAudience: defaultProduct.targetAudience,
      painPoint: defaultProduct.painPoint,
      ctaText: UGC_PLATFORMS[0].ctaDefaultId,
      productImageUrl: renderDemoProductPackshot(defaultProduct),
      platform: 'tiktok-shop',
      framework: 'pas',
      language: 'id',
      durationSeconds: 30,
      creatorId: defaultCreator.id,
      creatorName: defaultCreator.name,
      creatorVibe: defaultCreator.vibe,
      creatorOutfit: defaultCreator.outfit,
      creatorSetting: defaultCreator.setting,
      creatorAvatarUrl: '',
      cameraStyle: 'Authentic iPhone Front-Cam Handheld Daylight',
    };
  });

  const [hooks, setHooks] = useState<UgcHookVariant[]>(() => buildUgcHooks(brief));
  const [selectedHookId, setSelectedHookId] = useState<string>('hook-pain');
  const [beats, setBeats] = useState<UgcBeatDraft[]>([]);
  const [creatorAvatar, setCreatorAvatar] = useState<string>('');
  const [building, setBuilding] = useState<boolean>(false);
  const [showSafeZone, setShowSafeZone] = useState<boolean>(true);

  // Persist UGC draft brief across tab switches
  useEffect(() => {
    try {
      localStorage.setItem('shotroom-ugc-brief-v1', JSON.stringify(brief));
    } catch {
      // ignore quota limits for very large custom images
    }
  }, [brief]);

  const productFileRef = useRef<HTMLInputElement>(null);
  const creatorFileRef = useRef<HTMLInputElement>(null);

  const activeHookText = useMemo(
    () => hooks.find((h) => h.id === selectedHookId)?.text || hooks[0]?.text || '',
    [hooks, selectedHookId]
  );

  // Build initial ready-to-view UGC campaign preview on mount
  useEffect(() => {
    void rebuildCampaign(brief, activeHookText, false);
  }, []);

  const rebuildCampaign = async (
    targetBrief: UgcProductBrief,
    hookText: string,
    announce = true
  ) => {
    setBuilding(true);
    try {
      const nextHooks = buildUgcHooks(targetBrief);
      setHooks(nextHooks);
      const chosenHook =
        hookText || nextHooks.find((h) => h.id === selectedHookId)?.text || nextHooks[0].text;
      const result = await generateUgcCampaignDraft(targetBrief, chosenHook, providers);
      setBeats(result.beats);
      setCreatorAvatar(result.creatorAvatarUrl);
      if (announce) {
        onNotify(
          `Generated 9:16 UGC affiliate campaign for "${targetBrief.productName}" (${result.beats.length} beats).`
        );
      }
    } finally {
      setBuilding(false);
    }
  };

  const handleSelectDemoProduct = (presetId: string) => {
    const found = UGC_DEMO_PRODUCTS.find((p) => p.id === presetId);
    if (!found) return;
    const packshot = renderDemoProductPackshot(found);
    const nextBrief: UgcProductBrief = {
      ...brief,
      productName: found.productName,
      brandName: found.brandName,
      category: found.category,
      pricePromo: found.pricePromo,
      sellingPoints: [...found.sellingPoints],
      targetAudience: found.targetAudience,
      painPoint: found.painPoint,
      productImageUrl: packshot,
    };
    setBrief(nextBrief);
    const nextHooks = buildUgcHooks(nextBrief);
    setHooks(nextHooks);
    void rebuildCampaign(nextBrief, nextHooks[0].text, true);
  };

  const handleUploadProductPhoto = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      const nextBrief = { ...brief, productImageUrl: url };
      setBrief(nextBrief);
      void rebuildCampaign(nextBrief, activeHookText, false);
      onNotify(`Locked real product photo "${file.name}" into UGC hero packshot & all beats.`);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadCreatorPhoto = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      const nextBrief = { ...brief, creatorAvatarUrl: url };
      setBrief(nextBrief);
      setCreatorAvatar(url);
      void rebuildCampaign(nextBrief, activeHookText, false);
      onNotify(`Locked custom UGC creator photo "${file.name}".`);
    };
    reader.readAsDataURL(file);
  };

  const handlePickHook = async (hook: UgcHookVariant) => {
    setSelectedHookId(hook.id);
    if (beats.length === 0) return;
    const updated = [...beats];
    updated[0] = {
      ...updated[0],
      voiceOver: hook.text,
    };
    setBeats(updated);
  };

  const handleUpdateBeat = async (
    beatId: string,
    patch: Partial<UgcBeatDraft>,
    rerenderVisual = false
  ) => {
    const nextBeats = beats.map((b) => (b.id === beatId ? { ...b, ...patch } : b));
    setBeats(nextBeats);
    if (rerenderVisual) {
      const target = nextBeats.find((b) => b.id === beatId);
      if (!target) return;
      const newUrl = await renderUgcShotFrame(brief, target, creatorAvatar);
      setBeats((prev) =>
        prev.map((b) => (b.id === beatId ? { ...b, previewUrl: newUrl } : b))
      );
    }
  };

  const auditionLine = (text: string) => {
    if (!text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = brief.language === 'id' ? 'id-ID' : 'en-US';
    u.rate = 1.04;
    window.speechSynthesis.speak(u);
  };

  const handleLaunch = () => {
    if (beats.length === 0) return;
    const pkg = buildUgcProductionPackage(brief, beats, creatorAvatar);
    onLaunchUgcProduction(pkg);
  };

  const totalSec = beats.reduce((sum, b) => sum + b.duration, 0);

  return (
    <div className="flex-1 min-h-0 bg-[#0E1014] flex overflow-hidden">
      {/* LEFT PANEL: Product Lock + Creator Persona + Conversion Framework */}
      <div className="w-[392px] shrink-0 bg-[#111317] border-r border-[#232730] p-4 overflow-y-auto space-y-4">
        {/* Header */}
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded bg-[#1E222B] text-[#E5A93B] shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-[13px] font-semibold text-[#F2F4F8]">
              UGC &amp; Affiliate AI Video Studio
            </h1>
            <p className="text-[11px] text-[#868F9E] mt-0.5 leading-relaxed">
              {locale === 'id'
                ? 'Upload foto produk asli, pilih kreator & formula hook jualan, lalu bangun video vertikal 9:16 untuk TikTok Shop, Shopee Video, Reels & Shorts.'
                : 'Lock your real product photo, pick a relatable creator & viral hook framework, and launch a 9:16 affiliate video into Shotroom Studio.'}
            </p>
          </div>
        </div>

        {/* STEP 1: PRODUCT LOCK */}
        <div className="p-3 rounded-md bg-[#151820] border border-[#252B37] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#ECEFF4] flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[#34B37E]" />
              <span>1. Product Asset Lock (#product-hero)</span>
            </span>
            <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-[#13251D] text-[#6EE2AF] border border-[#254A39] flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" />
              NO MORPH
            </span>
          </div>

          {/* Product Thumbnail + Upload + Demo Presets */}
          <div className="flex items-center gap-3">
            <div className="w-20 h-20 rounded-md overflow-hidden bg-[#0B0C0E] border border-[#2E3544] shrink-0">
              {brief.productImageUrl && (
                <img
                  src={brief.productImageUrl}
                  alt={brief.productName}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="flex-1 space-y-1.5 min-w-0">
              <button
                type="button"
                onClick={() => productFileRef.current?.click()}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded text-[11px] font-medium bg-[#1D2330] hover:bg-[#262E3F] text-[#F0F2F5] border border-[#323C4F]"
              >
                <Upload className="w-3.5 h-3.5 text-[#E5A93B]" />
                <span>Upload Foto Produk Asli</span>
              </button>
              <input
                ref={productFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadProductPhoto(f);
                  e.target.value = '';
                }}
              />
              <div className="flex flex-wrap gap-1">
                {UGC_DEMO_PRODUCTS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectDemoProduct(p.id)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${
                      brief.productName === p.productName
                        ? 'bg-[#282113] border-[#E5A93B] text-[#F5CC75]'
                        : 'bg-[#0E1117] border-[#252B37] text-[#8E96A6] hover:text-white'
                    }`}
                  >
                    {p.brandName}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              value={brief.productName}
              onChange={(e) => setBrief({ ...brief, productName: e.target.value })}
              placeholder="Product Name"
              className="col-span-2 rounded bg-[#0C0E12] border border-[#272D38] focus:border-[#E5A93B] focus:outline-none px-2.5 py-1.5 text-[12px] text-[#F0F2F5]"
            />
            <input
              value={brief.brandName}
              onChange={(e) => setBrief({ ...brief, brandName: e.target.value })}
              placeholder="Brand"
              className="rounded bg-[#0C0E12] border border-[#272D38] px-2 py-1 text-[11px] text-[#DCE1EA]"
            />
            <input
              value={brief.pricePromo}
              onChange={(e) => setBrief({ ...brief, pricePromo: e.target.value })}
              placeholder="Promo / Price Hook"
              className="rounded bg-[#0C0E12] border border-[#272D38] px-2 py-1 text-[11px] text-[#E5A93B]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase text-[#7C8594]">
              Pain Point / Masalah Target Pembeli
            </label>
            <input
              value={brief.painPoint}
              onChange={(e) => setBrief({ ...brief, painPoint: e.target.value })}
              className="w-full rounded bg-[#0C0E12] border border-[#272D38] px-2.5 py-1.5 text-[11px] text-[#DCE1EA]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase text-[#7C8594]">
              3 Key Selling Points (USP)
            </label>
            {[0, 1, 2].map((idx) => (
              <input
                key={idx}
                value={brief.sellingPoints[idx] || ''}
                onChange={(e) => {
                  const next = [...brief.sellingPoints];
                  next[idx] = e.target.value;
                  setBrief({ ...brief, sellingPoints: next });
                }}
                placeholder={`Keunggulan #${idx + 1}`}
                className="w-full rounded bg-[#0C0E12] border border-[#272D38] px-2 py-1 text-[11px] text-[#DCE1EA]"
              />
            ))}
          </div>
        </div>

        {/* STEP 2: CREATOR PERSONA */}
        <div className="p-3 rounded-md bg-[#151820] border border-[#252B37] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#ECEFF4] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#E5A93B]" />
              <span>2. UGC Creator / Host Persona</span>
            </span>
            <button
              type="button"
              onClick={() => creatorFileRef.current?.click()}
              className="text-[10px] font-mono text-[#9BA3B0] hover:text-[#E5A93B] flex items-center gap-1"
            >
              <Upload className="w-3 h-3" />
              Custom Face
            </button>
            <input
              ref={creatorFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadCreatorPhoto(f);
                e.target.value = '';
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {UGC_CREATOR_TEMPLATES.map((c) => {
              const active = brief.creatorId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    setBrief({
                      ...brief,
                      creatorId: c.id,
                      creatorName: c.name,
                      creatorVibe: c.vibe,
                      creatorOutfit: c.outfit,
                      creatorSetting: c.setting,
                      creatorAvatarUrl: '',
                    })
                  }
                  className={`px-2 py-1.5 rounded text-left border transition-colors ${
                    active
                      ? 'bg-[#262013] border-[#E5A93B] text-[#F6CC76]'
                      : 'bg-[#0E1117] border-[#252B37] text-[#AEB6C4] hover:text-white'
                  }`}
                >
                  <div className="text-[11px] font-medium truncate">{c.name}</div>
                  <div className="text-[9px] text-[#7D8696] truncate">{c.setting.slice(0, 26)}</div>
                </button>
              );
            })}
          </div>

          <input
            value={brief.creatorSetting}
            onChange={(e) => setBrief({ ...brief, creatorSetting: e.target.value })}
            placeholder="Background Setting (Bedroom, Desk, Kitchen, Cafe...)"
            className="w-full rounded bg-[#0C0E12] border border-[#272D38] px-2.5 py-1.5 text-[11px] text-[#DCE1EA]"
          />
        </div>

        {/* STEP 3: PLATFORM, FRAMEWORK & CTA */}
        <div className="p-3 rounded-md bg-[#151820] border border-[#252B37] space-y-2.5">
          <div className="text-[11px] font-semibold text-[#ECEFF4] flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-[#7CC2F5]" />
            <span>3. Platform, Formula Jualan &amp; CTA</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={brief.platform}
              onChange={(e) => {
                const plat = e.target.value as UgcPlatform;
                const meta = UGC_PLATFORMS.find((p) => p.id === plat) || UGC_PLATFORMS[0];
                setBrief({
                  ...brief,
                  platform: plat,
                  ctaText: brief.language === 'id' ? meta.ctaDefaultId : meta.ctaDefaultEn,
                });
              }}
              className="rounded bg-[#0C0E12] border border-[#272D38] px-2 py-1.5 text-[11px] text-[#DCE1EA]"
            >
              {UGC_PLATFORMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <select
              value={brief.language}
              onChange={(e) => {
                const lang = e.target.value as Locale;
                const meta = UGC_PLATFORMS.find((p) => p.id === brief.platform) || UGC_PLATFORMS[0];
                setBrief({
                  ...brief,
                  language: lang,
                  ctaText: lang === 'id' ? meta.ctaDefaultId : meta.ctaDefaultEn,
                });
              }}
              className="rounded bg-[#0C0E12] border border-[#272D38] px-2 py-1.5 text-[11px] text-[#DCE1EA]"
            >
              <option value="id">Bahasa Indonesia (Santai)</option>
              <option value="en">English (Conversational)</option>
            </select>
          </div>

          <select
            value={brief.framework}
            onChange={(e) => setBrief({ ...brief, framework: e.target.value as UgcFramework })}
            className="w-full rounded bg-[#0C0E12] border border-[#272D38] px-2.5 py-1.5 text-[11px] text-[#ECEFF4]"
          >
            {UGC_FRAMEWORKS.map((f) => (
              <option key={f.id} value={f.id}>
                [{f.badge}] {f.label}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#AEB6C4]">Duration</span>
            <div className="flex items-center gap-1">
              {[15, 30, 45, 60].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setBrief({ ...brief, durationSeconds: sec })}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                    brief.durationSeconds === sec
                      ? 'bg-[#282113] border-[#E5A93B] text-[#F5CC75]'
                      : 'bg-[#0E1117] border-[#252B37] text-[#8E96A6]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
              <input
                type="number"
                min={10}
                value={brief.durationSeconds}
                onChange={(e) =>
                  setBrief({ ...brief, durationSeconds: Math.max(10, Number(e.target.value) || 30) })
                }
                className="w-14 rounded bg-[#0C0E12] border border-[#272D38] px-1.5 py-0.5 font-mono text-[10px] text-[#F0F2F5] text-center"
              />
            </div>
          </div>

          <input
            value={brief.ctaText}
            onChange={(e) => setBrief({ ...brief, ctaText: e.target.value })}
            placeholder="Call to Action (Keranjang Kuning / Link in Bio)"
            className="w-full rounded bg-[#0C0E12] border border-[#272D38] px-2.5 py-1.5 text-[11px] text-[#DCE1EA]"
          />

          <button
            type="button"
            disabled={building}
            onClick={() => void rebuildCampaign(brief, '', true)}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded font-semibold text-[12px] bg-[#E5A93B] hover:bg-[#EEB64D] text-[#0B0C0E] transition-colors disabled:opacity-50"
          >
            <Wand2 className="w-4 h-4" />
            <span>
              {building
                ? 'Building UGC Campaign...'
                : 'Generate 3 Hooks & 9:16 UGC Storyboard'}
            </span>
          </button>
        </div>
      </div>

      {/* RIGHT PANEL: 3 A/B Hooks + Live 9:16 Vertical Affiliate Storyboard */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Action Bar */}
        <div className="h-12 shrink-0 px-5 bg-[#13161C] border-b border-[#222630] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-[#18283A] border border-[#28486B] font-mono text-[10px] text-[#7CC2F5] shrink-0">
              9:16 VERTICAL
            </span>
            <span className="text-[12px] font-semibold text-[#ECEFF4] truncate">
              {brief.productName}
            </span>
            <span className="hidden lg:inline font-mono text-[11px] text-[#848D9C] whitespace-nowrap shrink-0">
              ({beats.length} beats / {totalSec}s)
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSafeZone((v) => !v)}
              title="Toggle TikTok Shop / Shopee Video UI Safe-Zone Overlay"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] border transition-colors ${
                showSafeZone
                  ? 'bg-[#18283A] border-[#2C557F] text-[#8AC7F7]'
                  : 'bg-[#1B1F28] border-[#2B313F] text-[#9BA3B0] hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">TikTok Safe-Zone</span>
            </button>

            <button
              type="button"
              onClick={() => void rebuildCampaign(brief, activeHookText, true)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] bg-[#1B1F28] hover:bg-[#242A36] text-[#DCE1EA] border border-[#2B313F]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${building ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              disabled={beats.length === 0}
              onClick={handleLaunch}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[11px] font-semibold bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E] transition-colors disabled:opacity-45"
            >
              <span>
                {locale === 'id'
                  ? 'Buka di Studio 9:16'
                  : 'Launch 9:16 UGC Studio'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Workspace Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* 3 A/B Hook Variants Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#F0F2F5]">
                <Megaphone className="w-3.5 h-3.5 text-[#E5A93B]" />
                <span>Pick Winning 3-Second Hook (A/B Variants)</span>
              </div>
              <span className="text-[10px] font-mono text-[#7C8594]">
                CLICK TO APPLY TO SHOT 1
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {hooks.map((hk) => {
                const active = hk.id === selectedHookId;
                return (
                  <button
                    key={hk.id}
                    type="button"
                    onClick={() => void handlePickHook(hk)}
                    className={`p-3 rounded-lg border text-left transition-colors flex flex-col justify-between gap-2 ${
                      active
                        ? 'bg-[#221D13] border-[#E5A93B] ring-1 ring-[#E5A93B]/35'
                        : 'bg-[#14171D] border-[#242934] hover:border-[#3A4252]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase text-[#E5A93B]">
                        {hk.angle}
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-[#E5A93B]" />}
                    </div>
                    <p className="text-[11px] text-[#E6EAF0] leading-relaxed">
                      &ldquo;{hk.text}&rdquo;
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5-Beat Vertical 9:16 Storyboard Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#F0F2F5]">
                <Sparkles className="w-3.5 h-3.5 text-[#34B37E]" />
                <span>9:16 Affiliate Storyboard (Product + Creator Locked)</span>
              </div>
              <span className="text-[10px] font-mono text-[#7C8594]">
                EDIT VO OR CAPTION PER BEAT BEFORE LAUNCHING STUDIO
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
              {beats.map((beat, idx) => (
                <div
                  key={beat.id}
                  className="rounded-lg bg-[#14171D] border border-[#252A34] overflow-hidden flex flex-col"
                >
                  {/* 9:16 Phone Preview with optional TikTok/Shopee UI Safe-Zone Overlay */}
                  <div className="relative aspect-[9/16] bg-black overflow-hidden border-b border-white/[0.07]">
                    <img
                      src={beat.previewUrl}
                      alt={beat.stage}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-black/80 font-mono text-[9.5px] text-[#F2F4F8] border border-white/15">
                      SH0{idx + 1} · {beat.duration}s
                    </div>
                    {showSafeZone && (
                      <div className="absolute inset-0 pointer-events-none">
                        {/* Right-side TikTok/Reels Like/Comment/Share safe rail */}
                        <div className="absolute right-1.5 bottom-14 w-6 h-24 rounded-full border border-dashed border-white/25 bg-black/25 flex flex-col items-center justify-evenly">
                          <span className="w-2.5 h-2.5 rounded-full bg-white/30" />
                          <span className="w-2.5 h-2.5 rounded-full bg-white/30" />
                          <span className="w-2.5 h-2.5 rounded-full bg-white/30" />
                        </div>
                        {/* Bottom Yellow-Basket / Shopee Cart safe-zone */}
                        <div className="absolute left-2 right-10 bottom-2 h-8 rounded border border-dashed border-[#E5A93B]/55 bg-[#E5A93B]/10 flex items-center px-2">
                          <span className="font-mono text-[8px] text-[#F5CC75] truncate">
                            {brief.platform === 'shopee-video' ? 'SHOPEE CART ZONE' : 'YELLOW BASKET ZONE'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Beat Script Controls */}
                  <div className="p-2.5 space-y-2 flex-1 flex flex-col">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold text-[#E5A93B]">
                        {beat.stage}
                      </span>
                      <button
                        type="button"
                        onClick={() => auditionLine(beat.voiceOver)}
                        title="Audition Voice-Over"
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#182738] hover:bg-[#223750] text-[9px] text-[#8AC7F7]"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>VO</span>
                      </button>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-mono uppercase text-[#767F8E] flex items-center gap-1">
                        <Mic className="w-2.5 h-2.5" />
                        <span>Voice-Over</span>
                      </label>
                      <textarea
                        rows={3}
                        value={beat.voiceOver}
                        onChange={(e) =>
                          void handleUpdateBeat(beat.id, { voiceOver: e.target.value })
                        }
                        className="w-full rounded bg-[#0C0E12] border border-[#252A34] p-1.5 text-[10px] text-[#E6EAF0] resize-none leading-snug"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-mono uppercase text-[#767F8E]">
                        On-Screen Hook Text
                      </label>
                      <input
                        value={beat.onScreenCaption}
                        onChange={(e) =>
                          void handleUpdateBeat(beat.id, { onScreenCaption: e.target.value })
                        }
                        onBlur={() => void handleUpdateBeat(beat.id, {}, true)}
                        className="w-full rounded bg-[#0C0E12] border border-[#252A34] px-1.5 py-1 text-[10px] text-[#DCE1EA]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
