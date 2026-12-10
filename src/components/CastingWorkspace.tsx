import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCheck,
  Cpu,
  LayoutGrid,
  Loader2,
  Lock,
  Maximize2,
  Package,
  Palette,
  Plus,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AIProvidersConfig,
  BibleCharacter,
  BibleLocation,
  CharacterSheetLayout,
  ContinuityBibleData,
  Locale,
  VisualArtStyle,
} from '../types/studio';
import {
  CHARACTER_SHEET_LAYOUT_META,
  generateCharacterPortraitWithAI,
  generateLocationSetWithAI,
  isPlaceholderMediaUrl,
  looksLikeTextOnlyModel,
} from '../lib/aiProviders';
import {
  ART_STYLE_META,
  renderArchitecturalSetPlate,
  renderStyledCharacterPortrait,
} from '../lib/demoRenderer';

export interface CastingBanner {
  kind: 'error' | 'warning' | 'info';
  message: string;
}

interface CastingWorkspaceProps {
  scriptText: string;
  bible: ContinuityBibleData;
  providers: AIProvidersConfig;
  locale: Locale;
  aiBanner?: CastingBanner | null;
  autoGenerateTrigger?: number;
  onDismissBanner?: () => void;
  onOpenProviders?: () => void;
  onUpdateBible: (next: ContinuityBibleData) => void;
  onRescanScriptCharacters: () => Promise<void>;
  onProceedToVideoProduction: (
    artStyle: VisualArtStyle,
    customStyleText: string,
    autoProduceAll?: boolean
  ) => void;
  onNotify: (msg: string, kind?: 'info' | 'error') => void;
}

const STYLE_KEYS: VisualArtStyle[] = [
  'realistic',
  'anime',
  'stylized-3d',
  'neo-noir',
  'painterly',
  'comic',
  'custom',
];

const SHEET_LAYOUT_KEYS: CharacterSheetLayout[] = [
  '5-view-turnaround',
  '3-view-turnaround',
  'portrait-closeup',
];

type PreProdTab = 'characters' | 'sets';

export const CastingWorkspace: React.FC<CastingWorkspaceProps> = ({
  bible,
  providers,
  locale,
  aiBanner,
  autoGenerateTrigger = 0,
  onDismissBanner,
  onOpenProviders,
  onUpdateBible,
  onRescanScriptCharacters,
  onProceedToVideoProduction,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<PreProdTab>('characters');
  const [artStyle, setArtStyle] = useState<VisualArtStyle>(bible.look.artStyle || 'realistic');
  const [sheetLayout, setSheetLayout] = useState<CharacterSheetLayout>(
    bible.look.characterSheetLayout || '5-view-turnaround'
  );
  const [lightbox, setLightbox] = useState<{ title: string; url: string } | null>(null);
  const [customStyleText, setCustomStyleText] = useState(bible.look.customArtStyle || '');
  const [revisionInputs, setRevisionInputs] = useState<Record<string, string>>({});
  const [locRevisionInputs, setLocRevisionInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; name: string } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});
  const lastAutoTriggerRef = useRef(0);
  const bibleRef = useRef(bible);
  bibleRef.current = bible;

  const isRealImageAi = providers.image.provider !== 'demo';
  const isWrongImageModel = isRealImageAi && looksLikeTextOnlyModel(providers.image.model);

  // Live elapsed timer while any real AI image request is in flight
  useEffect(() => {
    if (!busyId && !batchGenerating) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.round((Date.now() - start) / 100) / 10);
    }, 100);
    return () => window.clearInterval(timer);
  }, [busyId, batchGenerating]);

  const updateCharacter = (id: string, updater: (c: BibleCharacter) => BibleCharacter) => {
    const latest = bibleRef.current;
    const next: ContinuityBibleData = {
      ...latest,
      characters: latest.characters.map((c) => (c.id === id ? updater(c) : c)),
    };
    bibleRef.current = next;
    onUpdateBible(next);
  };

  const updateLocation = (id: string, updater: (l: BibleLocation) => BibleLocation) => {
    const latest = bibleRef.current;
    const next: ContinuityBibleData = {
      ...latest,
      locations: latest.locations.map((l) => (l.id === id ? updater(l) : l)),
    };
    bibleRef.current = next;
    onUpdateBible(next);
  };

  const handleStyleSelect = (nextStyle: VisualArtStyle) => {
    setArtStyle(nextStyle);
    onUpdateBible({
      ...bibleRef.current,
      look: {
        ...bibleRef.current.look,
        artStyle: nextStyle,
        stylePrefix:
          nextStyle === 'custom' && customStyleText.trim()
            ? customStyleText.trim()
            : ART_STYLE_META[nextStyle].promptPrefix,
      },
    });
  };

  const handleSheetLayoutSelect = (nextLayout: CharacterSheetLayout) => {
    setSheetLayout(nextLayout);
    onUpdateBible({
      ...bibleRef.current,
      look: {
        ...bibleRef.current.look,
        characterSheetLayout: nextLayout,
      },
    });
  };

  const handleGenerateOneChar = async (char: BibleCharacter, noteOverride?: string) => {
    const note = (noteOverride ?? revisionInputs[char.id] ?? '').trim();
    setBusyId(char.id);
    setLocalError(null);
    setCardErrors((prev) => {
      const next = { ...prev };
      delete next[char.id];
      return next;
    });
    try {
      const existingRealHistory = (char.portraitHistory || []).filter(
        (h) => !isRealImageAi || !isPlaceholderMediaUrl(h.url)
      );
      const nextVersion = existingRealHistory.length + 1;
      const res = await generateCharacterPortraitWithAI(
        char,
        artStyle,
        customStyleText,
        note,
        providers,
        nextVersion,
        sheetLayout
      );
      const secLabel = `${(res.elapsedMs / 1000).toFixed(1)}s`;
      const newEntry = {
        id: `port-${char.id}-v${nextVersion}-${Date.now()}`,
        version: nextVersion,
        url: res.mediaUrl,
        note: note || `${ART_STYLE_META[artStyle].badge} (${secLabel})`,
        style: artStyle,
        providerUsed: `${res.providerUsed} · ${secLabel}`,
      };
      updateCharacter(char.id, (prev) => {
        const cleanHist = (prev.portraitHistory || []).filter(
          (h) => !isRealImageAi || !isPlaceholderMediaUrl(h.url)
        );
        return {
          ...prev,
          referenceImageUrl: res.mediaUrl,
          castingNote: note || prev.castingNote,
          portraitHistory: [...cleanHist, newEntry],
        };
      });
      if (note) setRevisionInputs((prev) => ({ ...prev, [char.id]: '' }));
      onNotify(`Generated ${char.name} V${nextVersion} via ${res.providerUsed} (${secLabel}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Character portrait generation failed';
      setLocalError(msg);
      setCardErrors((prev) => ({ ...prev, [char.id]: msg }));
      onNotify(msg, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateOneSet = async (loc: BibleLocation, noteOverride?: string) => {
    const note = (noteOverride ?? locRevisionInputs[loc.id] ?? '').trim();
    setBusyId(loc.id);
    setLocalError(null);
    setCardErrors((prev) => {
      const next = { ...prev };
      delete next[loc.id];
      return next;
    });
    try {
      const existingRealHistory = (loc.setHistory || []).filter(
        (h) => !isRealImageAi || !isPlaceholderMediaUrl(h.url)
      );
      const nextVersion = existingRealHistory.length + 1;
      const res = await generateLocationSetWithAI(
        loc,
        artStyle,
        customStyleText,
        note,
        providers,
        nextVersion
      );
      const secLabel = `${(res.elapsedMs / 1000).toFixed(1)}s`;
      const newEntry = {
        id: `set-${loc.id}-v${nextVersion}-${Date.now()}`,
        version: nextVersion,
        url: res.mediaUrl,
        note: note || `Clean Plate (${ART_STYLE_META[artStyle].badge}, ${secLabel})`,
        providerUsed: `${res.providerUsed} · ${secLabel}`,
      };
      updateLocation(loc.id, (prev) => {
        const cleanHist = (prev.setHistory || []).filter(
          (h) => !isRealImageAi || !isPlaceholderMediaUrl(h.url)
        );
        return {
          ...prev,
          referenceImageUrl: res.mediaUrl,
          description: note ? `${prev.description} [${note}]` : prev.description,
          setHistory: [...cleanHist, newEntry],
        };
      });
      if (note) setLocRevisionInputs((prev) => ({ ...prev, [loc.id]: '' }));
      onNotify(`Generated set "${loc.name}" V${nextVersion} via ${res.providerUsed} (${secLabel}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Set plate generation failed';
      setLocalError(msg);
      setCardErrors((prev) => ({ ...prev, [loc.id]: msg }));
      onNotify(msg, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateAll = async (onlyMissing = false) => {
    setBatchGenerating(true);
    setLocalError(null);
    try {
      if (subTab === 'characters' || onlyMissing) {
        const targets = onlyMissing
          ? bibleRef.current.characters.filter((ch) => isPlaceholderMediaUrl(ch.referenceImageUrl))
          : bibleRef.current.characters;
        if (targets.length === 0) return;

        let successCount = 0;
        for (let i = 0; i < targets.length; i++) {
          const ch = targets[i];
          setBusyId(ch.id);
          setBatchProgress({ current: i + 1, total: targets.length, name: ch.name });
          try {
            const cleanHist = (ch.portraitHistory || []).filter(
              (h) => !isRealImageAi || !isPlaceholderMediaUrl(h.url)
            );
            const nextVer = cleanHist.length + 1;
            const res = await generateCharacterPortraitWithAI(
              ch,
              artStyle,
              customStyleText,
              '',
              providers,
              nextVer,
              sheetLayout
            );
            const secLabel = `${(res.elapsedMs / 1000).toFixed(1)}s`;
            updateCharacter(ch.id, (prev) => {
              const prevClean = (prev.portraitHistory || []).filter(
                (h) => !isRealImageAi || !isPlaceholderMediaUrl(h.url)
              );
              return {
                ...prev,
                referenceImageUrl: res.mediaUrl,
                portraitHistory: [
                  ...prevClean,
                  {
                    id: `port-${prev.id}-v${nextVer}-${Date.now()}`,
                    version: nextVer,
                    url: res.mediaUrl,
                    note: `${ART_STYLE_META[artStyle].badge} (${secLabel})`,
                    style: artStyle,
                    providerUsed: `${res.providerUsed} · ${secLabel}`,
                  },
                ],
              };
            });
            setCardErrors((prev) => {
              const next = { ...prev };
              delete next[ch.id];
              return next;
            });
            successCount++;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Character portrait generation failed';
            setLocalError(msg);
            setCardErrors((prev) => ({ ...prev, [ch.id]: msg }));
            onNotify(msg, 'error');
            break;
          }
        }
        if (successCount > 0) {
          onNotify(`Generated ${successCount}/${targets.length} character portrait(s) via ${providers.image.provider === 'demo' ? 'Local Mock' : providers.image.model}.`);
        }
      } else {
        const targets = bibleRef.current.locations;
        if (targets.length === 0) return;
        let successCount = 0;
        for (let i = 0; i < targets.length; i++) {
          const loc = targets[i];
          setBusyId(loc.id);
          setBatchProgress({ current: i + 1, total: targets.length, name: loc.name });
          try {
            const cleanHist = (loc.setHistory || []).filter(
              (h) => !isRealImageAi || !isPlaceholderMediaUrl(h.url)
            );
            const nextVer = cleanHist.length + 1;
            const res = await generateLocationSetWithAI(
              loc,
              artStyle,
              customStyleText,
              '',
              providers,
              nextVer
            );
            const secLabel = `${(res.elapsedMs / 1000).toFixed(1)}s`;
            updateLocation(loc.id, (prev) => {
              const prevClean = (prev.setHistory || []).filter(
                (h) => !isRealImageAi || !isPlaceholderMediaUrl(h.url)
              );
              return {
                ...prev,
                referenceImageUrl: res.mediaUrl,
                setHistory: [
                  ...prevClean,
                  {
                    id: `set-${prev.id}-v${nextVer}-${Date.now()}`,
                    version: nextVer,
                    url: res.mediaUrl,
                    note: `Clean Plate: ${ART_STYLE_META[artStyle].badge} (${secLabel})`,
                    providerUsed: `${res.providerUsed} · ${secLabel}`,
                  },
                ],
              };
            });
            setCardErrors((prev) => {
              const next = { ...prev };
              delete next[loc.id];
              return next;
            });
            successCount++;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Set plate generation failed';
            setLocalError(msg);
            setCardErrors((prev) => ({ ...prev, [loc.id]: msg }));
            onNotify(msg, 'error');
            break;
          }
        }
        if (successCount > 0) {
          onNotify(`Generated ${successCount}/${targets.length} Master Set Clean Plate(s).`);
        }
      }
    } finally {
      setBusyId(null);
      setBatchProgress(null);
      setBatchGenerating(false);
    }
  };

  // Auto-generate real AI portraits right after "Read & Cast Characters" when a real Image AI is configured
  useEffect(() => {
    if (
      autoGenerateTrigger > 0 &&
      autoGenerateTrigger !== lastAutoTriggerRef.current &&
      isRealImageAi &&
      bible.characters.some((c) => isPlaceholderMediaUrl(c.referenceImageUrl))
    ) {
      lastAutoTriggerRef.current = autoGenerateTrigger;
      void handleGenerateAll(true);
    }
  }, [autoGenerateTrigger, isRealImageAi, bible.characters.length]);

  const handleAddManualCharacter = () => {
    const idx = bible.characters.length + 1;
    const seed = Math.floor(100000 + Math.random() * 899999);
    const ch: BibleCharacter = {
      id: `char-${Date.now()}`,
      handle: `@cast${idx}`,
      name: `New Character ${idx}`,
      role: 'Supporting',
      visualDna: 'Distinctive face, expressive eyes, grounded proportions',
      wardrobe: 'Signature tailored outfit matching film world',
      distinguishingMarks: 'Consistent hair and silhouette across every scene',
      colorTokens: ['#3B5249', '#C89B3C', '#D4A688'],
      lockedSeed: seed,
      castingApproved: false,
      scriptAppearances: 1,
      canvasPos: { x: 40 + bible.characters.length * 238, y: 36 },
      voiceProfile: {
        providerVoiceId: 'EXAVITQu4vr4xnSDxMaL',
        tone: 'Natural cinematic voice',
        pitch: 1.0,
        rate: 0.96,
      },
    };
    if (!isRealImageAi) {
      ch.referenceImageUrl = renderStyledCharacterPortrait(ch, artStyle, '', 0);
      ch.portraitHistory = [
        {
          id: `port-${ch.id}-v1`,
          version: 1,
          url: ch.referenceImageUrl,
          note: 'Local preview (no Image AI connected)',
          style: artStyle,
          providerUsed: 'Local Mock Preview (No AI Key)',
        },
      ];
    } else {
      ch.referenceImageUrl = '';
      ch.portraitHistory = [];
    }
    onUpdateBible({ ...bible, characters: [...bible.characters, ch] });
  };

  const handleAddManualSet = () => {
    const idx = bible.locations.length + 1;
    const seed = Math.floor(100000 + Math.random() * 899999);
    const loc: BibleLocation = {
      id: `loc-${Date.now()}`,
      handle: `@set${idx}`,
      name: `INT. NEW ROOM / BUILDING ${idx} - NIGHT`,
      environmentType: 'interior-room',
      description: 'Minimalist architectural room with warm wood accents and concrete walls',
      spatialLayout: 'Floor-to-ceiling window on left wall, doorway on back wall, warm desk lamp on right corner',
      lighting: 'Motivated window key light + warm 2800K practical lamp',
      atmosphere: 'Clean cinematic depth',
      palette: ['#0B1520', '#163042', '#E5A93B', '#4EC4DB'],
      lockedSeed: seed,
      setApproved: false,
      canvasPos: { x: 754 + bible.locations.length * 238, y: 36 },
    };
    if (!isRealImageAi) {
      loc.referenceImageUrl = renderArchitecturalSetPlate(loc, artStyle, '', 0);
      loc.setHistory = [
        {
          id: `set-${loc.id}-v1`,
          version: 1,
          url: loc.referenceImageUrl,
          note: 'Local preview plate (no Image AI connected)',
          providerUsed: 'Local Mock Preview (No AI Key)',
        },
      ];
    } else {
      loc.referenceImageUrl = '';
      loc.setHistory = [];
    }
    onUpdateBible({ ...bible, locations: [...bible.locations, loc] });
  };

  const handleUploadImage = (kind: 'char' | 'set', id: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      if (kind === 'char') {
        updateCharacter(id, (prev) => {
          const nextVer = (prev.portraitHistory?.length || 0) + 1;
          return {
            ...prev,
            referenceImageUrl: url,
            castingApproved: true,
            portraitHistory: [
              ...(prev.portraitHistory || []),
              {
                id: `port-up-${Date.now()}`,
                version: nextVer,
                url,
                note: `Uploaded ${file.name}`,
                style: artStyle,
                providerUsed: 'Director Upload',
              },
            ],
          };
        });
      } else {
        updateLocation(id, (prev) => {
          const nextVer = (prev.setHistory?.length || 0) + 1;
          return {
            ...prev,
            referenceImageUrl: url,
            setApproved: true,
            setHistory: [
              ...(prev.setHistory || []),
              {
                id: `set-up-${Date.now()}`,
                version: nextVer,
                url,
                note: `Uploaded ${file.name}`,
                providerUsed: 'Director Upload',
              },
            ],
          };
        });
      }
      onNotify(`Uploaded custom reference image "${file.name}".`);
    };
    reader.readAsDataURL(file);
  };

  const approvedChars = bible.characters.filter((c) => c.castingApproved).length;
  const approvedSets = bible.locations.filter((l) => l.setApproved).length;

  return (
    <div className="flex-1 min-h-0 sr-workspace-shell flex flex-col overflow-hidden">
      {/* Top Pre-Production Control Bar */}
      <div className="shrink-0 sr-workspace-header px-5 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Sub-Tab Switcher: Characters vs Rooms, Buildings & Sets */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="flex items-center sr-segmented p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setSubTab('characters')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors ${
                  subTab === 'characters'
                    ? 'sr-segmented-active'
                    : 'text-[#8790A0] hover:text-white'
                }`}
              >
                <Users className={`w-3.5 h-3.5 ${subTab === 'characters' ? 'text-[#E5A93B]' : ''}`} />
                <span>
                  {locale === 'id' ? 'Karakter' : 'Characters'} ({bible.characters.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('sets')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors ${
                  subTab === 'sets'
                    ? 'sr-segmented-active'
                    : 'text-[#8790A0] hover:text-white'
                }`}
              >
                <Building2 className={`w-3.5 h-3.5 ${subTab === 'sets' ? 'text-[#4EC4DB]' : ''}`} />
                <span>
                  {locale === 'id' ? 'Ruangan & Bangunan (Sets)' : 'Rooms & Buildings (Sets)'} (
                  {bible.locations.length})
                </span>
              </button>
            </div>

            {/* Active Image Engine Status Pill */}
            <button
              type="button"
              onClick={onOpenProviders}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10.5px] font-mono border transition-colors ${
                isWrongImageModel
                  ? 'bg-[#292012] border-[#E5A93B]/65 text-[#F6CC76]'
                  : isRealImageAi
                    ? 'bg-[#12221B] border-[#254A39] text-[#6EE2AF]'
                    : 'bg-[#1A1A1E] border-white/10 text-[#9A9AA4] hover:text-white'
              }`}
              title="Click to configure Image AI Provider & Model"
            >
              <Cpu className="w-3 h-3 shrink-0" />
              <span>
                {isRealImageAi
                  ? `IMAGE AI: ${providers.image.model}`
                  : 'IMAGE AI: LOCAL MOCK (NO KEY)'}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={scanning || batchGenerating}
              onClick={async () => {
                setScanning(true);
                try {
                  await onRescanScriptCharacters();
                } finally {
                  setScanning(false);
                }
              }}
              className="sr-btn-console flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium disabled:opacity-45"
            >
              {scanning ? (
                <Loader2 className="w-3.5 h-3.5 text-[#E5A93B] animate-spin" />
              ) : (
                <ScanSearch className="w-3.5 h-3.5 text-[#E5A93B]" />
              )}
              <span>{scanning ? 'Scanning Script...' : locale === 'id' ? 'Baca Ulang Naskah' : 'Re-Scan Script'}</span>
            </button>

            <button
              type="button"
              onClick={subTab === 'characters' ? handleAddManualCharacter : handleAddManualSet}
              className="sr-btn-console flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{subTab === 'characters' ? 'Add Character' : 'Add Room / Building'}</span>
            </button>

            <button
              type="button"
              disabled={batchGenerating || busyId !== null}
              onClick={() => void handleGenerateAll(false)}
              className="sr-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold disabled:opacity-45"
            >
              {batchGenerating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>
                {batchGenerating && batchProgress
                  ? `Generating ${batchProgress.current}/${batchProgress.total} (${elapsedSec.toFixed(1)}s)...`
                  : subTab === 'characters'
                    ? locale === 'id'
                      ? 'Generate Semua Karakter'
                      : 'Generate All Portraits'
                    : locale === 'id'
                      ? 'Generate Semua Ruangan/Bangunan'
                      : 'Generate All Clean Plates'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateBible({
                  ...bible,
                  characters: bible.characters.map((c) => ({ ...c, castingApproved: true })),
                  locations: bible.locations.map((l) => ({ ...l, setApproved: true })),
                })
              }
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] bg-[#14261E] hover:bg-[#1B352A] text-[#6EE2AF] border border-[#264C3B]"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>
                Approve All ({approvedChars + approvedSets}/
                {bible.characters.length + bible.locations.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => onProceedToVideoProduction(artStyle, customStyleText, false)}
              className="sr-btn-console flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium"
              title="Build shots into Studio without starting auto-generation yet"
            >
              <span>{locale === 'id' ? 'Buka Studio Manual' : 'Studio Only'}</span>
            </button>

            <button
              type="button"
              onClick={() => onProceedToVideoProduction(artStyle, customStyleText, true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[11px] font-semibold bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E]"
              title="Lock Cast & Sets, build all shots, and automatically generate Image -> Img2Vid -> Voice across the entire film"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {locale === 'id'
                  ? 'Kunci & Auto-Produce Semua Shot'
                  : 'Lock & Auto-Produce Full Film'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Visual Art Style Picker Row */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#9BA3B0] mr-1">
            <Palette className="w-3.5 h-3.5 text-[#E5A93B]" />
            <span>WORLD STYLE:</span>
          </div>
          {STYLE_KEYS.map((key) => {
            const active = artStyle === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleStyleSelect(key)}
                className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors ${
                  active
                    ? 'bg-[#272013] border-[#E5A93B] text-[#F6CC76] font-medium'
                    : 'bg-white/[0.03] border-white/[0.08] text-[#9BA3B0] hover:text-white'
                }`}
              >
                {ART_STYLE_META[key].label}
              </button>
            );
          })}

          {artStyle === 'custom' && (
            <input
              value={customStyleText}
              onChange={(e) => setCustomStyleText(e.target.value)}
              placeholder="Describe custom art style..."
              className="flex-1 min-w-[220px] rounded-md studio-input px-2.5 py-1 text-[11px] text-[#ECEFF4]"
            />
          )}
        </div>

        {/* Global Character Model Sheet Layout Selector (Default: 5-View Full Turnaround) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#9BA3B0] mr-1">
              <LayoutGrid className="w-3.5 h-3.5 text-[#6EE2AF]" />
              <span>GLOBAL MODEL SHEET:</span>
            </div>
            {SHEET_LAYOUT_KEYS.map((key) => {
              const active = sheetLayout === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSheetLayoutSelect(key)}
                  className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors ${
                    active
                      ? 'bg-[#12261E] border-[#34B37E] text-[#7CF0BE] font-medium'
                      : 'bg-white/[0.03] border-white/[0.08] text-[#9BA3B0] hover:text-white'
                  }`}
                >
                  {CHARACTER_SHEET_LAYOUT_META[key].label}
                </button>
              );
            })}
          </div>
          <span className="text-[10.5px] font-mono text-[#7D8696]">
            {locale === 'id'
              ? 'Depan · Belakang · Samping Kanan · Samping Kiri · Close-Up Muka (16:9 utuh tanpa crop)'
              : 'Front · Back · Right · Left · Face Close-Up (Full uncropped 16:9 sheet)'}
          </span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {/* Diagnostic Banners (Real AI Errors / Text-Only Model Warnings / Script AI Notices) */}
        <div className="max-w-7xl mx-auto space-y-2.5">
          {isWrongImageModel && (
            <div className="rounded-lg bg-[#2A1F10] border border-[#E5A93B]/65 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#F6CC76]">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#E5A93B]" />
                <div>
                  <div className="font-semibold">
                    Model Image AI saat ini ({providers.image.model}) adalah model chat/teks, bukan model pembuat gambar.
                  </div>
                  <div className="text-[11px] text-[#DEC38C] mt-0.5">
                    Untuk generate foto karakter sungguhan lewat 9router + Antigravity, ganti Image Model di tab Providers menjadi <code className="font-mono text-white">ag/gemini-3.1-flash-image</code> (atau <code className="font-mono text-white">gpt-image-1</code> / <code className="font-mono text-white">flux-pro-1.1</code>).
                  </div>
                </div>
              </div>
              {onOpenProviders && (
                <button
                  type="button"
                  onClick={onOpenProviders}
                  className="px-3 py-1.5 rounded bg-[#E5A93B] hover:bg-[#F0BA52] text-[#0A0A0B] font-semibold text-[11px] shrink-0"
                >
                  Buka Pengaturan Providers
                </button>
              )}
            </div>
          )}

          {localError && (
            <div className="rounded-lg bg-[#2A1315] border border-[#E5484D]/65 px-4 py-3 flex items-start justify-between gap-3 text-[12px] text-[#FFB4B8]">
              <div className="flex items-start gap-2.5 min-w-0">
                <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FF6B70]" />
                <div className="min-w-0">
                  <div className="font-semibold text-[#FFD0D2]">
                    Image AI Generation Error (Tidak Fallback ke Mock)
                  </div>
                  <div className="text-[11px] font-mono break-all mt-1 text-[#FFB4B8]">
                    {localError}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(localError);
                    onNotify('Error text copied to clipboard.');
                  }}
                  className="px-2.5 py-1 rounded bg-[#421D20] hover:bg-[#57262A] border border-[#E5484D]/50 text-[#FFD0D2] text-[11px]"
                >
                  Copy
                </button>
                {onOpenProviders && (
                  <button
                    type="button"
                    onClick={onOpenProviders}
                    className="px-2.5 py-1 rounded bg-[#421D20] hover:bg-[#57262A] border border-[#E5484D]/50 text-[#FFD0D2] text-[11px]"
                  >
                    Cek Providers
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLocalError(null)}
                  className="p-1 text-[#FFB4B8] hover:text-white"
                  aria-label="Close error banner"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {aiBanner && (
            <div
              className={`rounded-lg px-4 py-2.5 flex items-start justify-between gap-3 text-[11.5px] border ${
                aiBanner.kind === 'error'
                  ? 'bg-[#2A1315] border-[#E5484D]/60 text-[#FFB4B8]'
                  : aiBanner.kind === 'warning'
                    ? 'bg-[#292012] border-[#E5A93B]/60 text-[#F6CC76]'
                    : 'bg-[#12221B] border-[#254A39] text-[#6EE2AF]'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {aiBanner.kind === 'info' ? (
                  <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
                <span className="break-words">{aiBanner.message}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {aiBanner.kind !== 'info' && onOpenProviders && (
                  <button
                    type="button"
                    onClick={onOpenProviders}
                    className="px-2 py-0.5 rounded bg-black/30 border border-current/30 text-[10.5px] hover:bg-black/50"
                  >
                    Providers
                  </button>
                )}
                {onDismissBanner && (
                  <button
                    type="button"
                    onClick={onDismissBanner}
                    className="p-0.5 opacity-75 hover:opacity-100"
                    aria-label="Dismiss banner"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Detected Props Summary Strip */}
        {bible.props.length > 0 && (
          <div className="max-w-7xl mx-auto rounded-xl bg-[#141416] border border-white/[0.07] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#7D8696]">
                HERO PROPS IN SCRIPT:
              </span>
              {bible.props.map((p) => (
                <span
                  key={p.id}
                  title={p.description}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#12241C] border border-[#244A38] font-mono text-[10.5px] text-[#6EE2AF]"
                >
                  <Package className="w-3 h-3" />
                  <span>{p.handle}</span>
                  <span className="text-[#A8EED0] font-sans">({p.name})</span>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setSubTab(subTab === 'characters' ? 'sets' : 'characters')}
              className="text-[11px] font-mono text-[#7DE6F8] hover:underline"
            >
              {subTab === 'characters'
                ? `Review ${bible.locations.length} Room/Building Set(s) ->`
                : `<- Back to ${bible.characters.length} Character(s)`}
            </button>
          </div>
        )}

        {/* ==================== SUB-TAB 1: CHARACTERS ==================== */}
        {subTab === 'characters' && (
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5">
            {bible.characters.map((ch) => {
              const isThisBusy = busyId === ch.id;
              const isAnyBusy = busyId !== null || batchGenerating;
              const history = ch.portraitHistory || [];
              const hasRealImage = Boolean(
                ch.referenceImageUrl && !isPlaceholderMediaUrl(ch.referenceImageUrl)
              );
              const showMockImage = Boolean(
                ch.referenceImageUrl && !isRealImageAi && isPlaceholderMediaUrl(ch.referenceImageUrl)
              );
              const activeHistEntry = history.find((h) => h.url === ch.referenceImageUrl);
              const cardErr = cardErrors[ch.id];

              return (
                <div
                  key={ch.id}
                  className={`rounded-xl bg-[#161619] border overflow-hidden flex flex-col transition-colors ${
                    ch.castingApproved
                      ? 'border-[#34B37E]/70 ring-1 ring-[#34B37E]/25'
                      : cardErr
                        ? 'border-[#E5484D]/65'
                        : 'border-white/[0.08]'
                  }`}
                >
                  <div className="relative aspect-[16/9] bg-[#09090B] border-b border-white/[0.07] overflow-hidden">
                    {hasRealImage || showMockImage ? (
                      <>
                        <img
                          src={ch.referenceImageUrl}
                          alt={ch.name}
                          onClick={() =>
                            ch.referenceImageUrl &&
                            setLightbox({ title: `${ch.name} (${ch.handle}) - Model Sheet`, url: ch.referenceImageUrl })
                          }
                          className="w-full h-full object-contain bg-[#09090B] cursor-zoom-in"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            ch.referenceImageUrl &&
                            setLightbox({ title: `${ch.name} (${ch.handle}) - Model Sheet`, url: ch.referenceImageUrl })
                          }
                          title="Inspect full-resolution 5-view sheet"
                          className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/75 hover:bg-black/95 border border-white/15 text-[9.5px] font-mono text-[#DCE1EA] flex items-center gap-1 opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity"
                        >
                          <Maximize2 className="w-2.5 h-2.5" />
                          <span>Zoom Sheet</span>
                        </button>
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center bg-[#0C0C0E] gap-2.5">
                        {isThisBusy ? (
                          <>
                            <Loader2 className="w-7 h-7 text-[#E5A93B] animate-spin" />
                            <div className="text-[12px] font-semibold text-[#F0F2F5]">
                              Generating Portrait via {providers.image.model}...
                            </div>
                            <div className="font-mono text-[11px] text-[#E5A93B]">
                              Live AI Request · {elapsedSec.toFixed(1)}s
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="w-11 h-11 rounded-full bg-[#18181C] border border-white/10 flex items-center justify-center font-mono text-[13px] font-semibold text-[#9BA3B0]">
                              {ch.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="text-[12px] font-medium text-[#D6DCE6]">
                              {cardErr
                                ? 'AI Portrait Generation Failed'
                                : `Awaiting Real AI Render (${providers.image.model})`}
                            </div>
                            {cardErr ? (
                              <div className="text-[10.5px] font-mono text-[#FF9296] max-w-md line-clamp-2">
                                {cardErr}
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isAnyBusy}
                                onClick={() => void handleGenerateOneChar(ch, '')}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#E5A93B] hover:bg-[#F0BA52] text-[#0A0A0B] font-semibold text-[11px] disabled:opacity-40"
                              >
                                <Wand2 className="w-3.5 h-3.5" />
                                <span>Generate with {providers.image.model}</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* Active generation overlay when regenerating an existing image */}
                    {isThisBusy && (hasRealImage || showMockImage) && (
                      <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 z-10">
                        <Loader2 className="w-6 h-6 text-[#E5A93B] animate-spin" />
                        <div className="text-[11.5px] font-semibold text-white">
                          Rendering with {providers.image.provider === 'demo' ? 'Local Mock' : providers.image.model}...
                        </div>
                        <div className="font-mono text-[11px] text-[#E5A93B]">
                          {elapsedSec.toFixed(1)}s
                        </div>
                      </div>
                    )}

                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 flex-wrap max-w-[70%]">
                      <span className="px-2 py-0.5 rounded-md bg-black/80 font-mono text-[10px] font-semibold text-[#F2F4F8] border border-white/15">
                        {ch.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-black/75 font-mono text-[10px] text-[#E5A93B]">
                        {ch.handle}
                      </span>
                      {hasRealImage && activeHistEntry && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#11261D]/90 border border-[#34B37E]/50 font-mono text-[9.5px] text-[#7CF0BE] truncate max-w-[200px]">
                          {activeHistEntry.providerUsed}
                        </span>
                      )}
                      {showMockImage && (
                        <span className="px-1.5 py-0.5 rounded-md bg-black/85 border border-white/20 font-mono text-[9.5px] text-[#A0A8B6]">
                          LOCAL MOCK (NO AI KEY)
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateCharacter(ch.id, (prev) => ({
                          ...prev,
                          castingApproved: !prev.castingApproved,
                        }))
                      }
                      className={`absolute top-2.5 right-2.5 flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                        ch.castingApproved
                          ? 'bg-[#173A2B] border-[#34B37E] text-[#7CF0BE]'
                          : 'bg-black/80 border-white/20 text-[#CFD5E0] hover:border-[#E5A93B]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{ch.castingApproved ? 'Approved' : 'Approve Look'}</span>
                    </button>

                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 flex-wrap">
                        {history.map((h) => {
                          const isCurrent = h.url === ch.referenceImageUrl;
                          return (
                            <button
                              key={h.id}
                              type="button"
                              title={`V${h.version}: ${h.note} (${h.providerUsed})`}
                              onClick={() =>
                                updateCharacter(ch.id, (prev) => ({
                                  ...prev,
                                  referenceImageUrl: h.url,
                                }))
                              }
                              className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                                isCurrent
                                  ? 'bg-[#E5A93B] border-[#E5A93B] text-[#0A0A0B] font-semibold'
                                  : 'bg-black/80 border-white/20 text-[#CFD5E0]'
                              }`}
                            >
                              V{h.version}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isAnyBusy}
                          onClick={() => void handleGenerateOneChar(ch, '')}
                          className="flex items-center gap-1 px-2 py-1 rounded-md bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#E5A93B] border border-white/15 disabled:opacity-45"
                        >
                          <RefreshCw className={`w-3 h-3 ${isThisBusy ? 'animate-spin' : ''}`} />
                          <span>{hasRealImage ? 'Regenerate' : 'Generate AI'}</span>
                        </button>
                        <label className="flex items-center gap-1 px-2 py-1 rounded-md bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#ECEFF4] border border-white/15 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadImage('char', ch.id, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <input
                          value={ch.name}
                          onChange={(e) =>
                            updateCharacter(ch.id, (prev) => ({ ...prev, name: e.target.value }))
                          }
                          className="bg-transparent text-[14px] font-semibold text-[#F2F4F8] focus:outline-none w-40"
                        />
                        <input
                          value={ch.role}
                          onChange={(e) =>
                            updateCharacter(ch.id, (prev) => ({ ...prev, role: e.target.value }))
                          }
                          className="rounded-md studio-input px-2 py-0.5 text-[11px] text-[#9BA3B0] w-36"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="flex items-center gap-1 font-mono text-[10px] text-[#6EE2AF] bg-[#13241C] border border-[#234535] px-1.5 py-0.5 rounded">
                          <Lock className="w-2.5 h-2.5" />#{ch.lockedSeed}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBible({
                              ...bible,
                              characters: bible.characters.filter((c) => c.id !== ch.id),
                            })
                          }
                          className="p-1 text-[#7D8696] hover:text-[#E5484D]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono uppercase text-[#7C8594]">
                          Face, Hair &amp; Appearance DNA
                        </label>
                        <textarea
                          rows={2}
                          value={ch.visualDna}
                          onChange={(e) =>
                            updateCharacter(ch.id, (prev) => ({
                              ...prev,
                              visualDna: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg studio-input p-2 text-[11px] text-[#DCE1EA] resize-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono uppercase text-[#7C8594]">
                          Wardrobe &amp; Signature Outfit
                        </label>
                        <textarea
                          rows={2}
                          value={ch.wardrobe}
                          onChange={(e) =>
                            updateCharacter(ch.id, (prev) => ({
                              ...prev,
                              wardrobe: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg studio-input p-2 text-[11px] text-[#DCE1EA] resize-none"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                      <label className="text-[10px] font-mono uppercase text-[#E5A93B]">
                        {locale === 'id'
                          ? 'Revisi tampilan karakter dengan AI:'
                          : 'Instruct AI to revise character look:'}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          value={revisionInputs[ch.id] || ''}
                          onChange={(e) =>
                            setRevisionInputs((prev) => ({ ...prev, [ch.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (revisionInputs[ch.id] || '').trim()) {
                              e.preventDefault();
                              void handleGenerateOneChar(ch);
                            }
                          }}
                          placeholder="e.g. long hair, glasses, bronze Greek armor..."
                          className="flex-1 rounded-lg studio-input px-2.5 py-1.5 text-[11px] text-[#F0F2F5]"
                        />
                        <button
                          type="button"
                          disabled={isAnyBusy || !(revisionInputs[ch.id] || '').trim()}
                          onClick={() => void handleGenerateOneChar(ch)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#292213] hover:bg-[#3A2F19] text-[#F6CC76] border border-[#E5A93B]/60 disabled:opacity-40"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Revise</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== SUB-TAB 2: ROOMS, BUILDINGS & SETS ==================== */}
        {subTab === 'sets' && (
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5">
            {bible.locations.map((loc) => {
              const isThisBusy = busyId === loc.id;
              const isAnyBusy = busyId !== null || batchGenerating;
              const history = loc.setHistory || [];
              const hasRealImage = Boolean(
                loc.referenceImageUrl && !isPlaceholderMediaUrl(loc.referenceImageUrl)
              );
              const showMockImage = Boolean(
                loc.referenceImageUrl && !isRealImageAi && isPlaceholderMediaUrl(loc.referenceImageUrl)
              );
              const activeHistEntry = history.find((h) => h.url === loc.referenceImageUrl);
              const cardErr = cardErrors[loc.id];

              return (
                <div
                  key={loc.id}
                  className={`rounded-xl bg-[#161619] border overflow-hidden flex flex-col transition-colors ${
                    loc.setApproved
                      ? 'border-[#4EC4DB]/70 ring-1 ring-[#4EC4DB]/25'
                      : cardErr
                        ? 'border-[#E5484D]/65'
                        : 'border-white/[0.08]'
                  }`}
                >
                  {/* 16:9 Master Set Clean Plate */}
                  <div className="relative aspect-[16/9] bg-[#09090B] border-b border-white/[0.07] overflow-hidden">
                    {hasRealImage || showMockImage ? (
                      <img
                        src={loc.referenceImageUrl}
                        alt={loc.name}
                        onClick={() =>
                          loc.referenceImageUrl &&
                          setLightbox({ title: `${loc.name} (${loc.handle}) - Clean Plate`, url: loc.referenceImageUrl })
                        }
                        className="w-full h-full object-contain bg-[#09090B] cursor-zoom-in"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center bg-[#0C0C0E] gap-2.5">
                        {isThisBusy ? (
                          <>
                            <Loader2 className="w-7 h-7 text-[#4EC4DB] animate-spin" />
                            <div className="text-[12px] font-semibold text-[#F0F2F5]">
                              Rendering Clean Plate via {providers.image.model}...
                            </div>
                            <div className="font-mono text-[11px] text-[#4EC4DB]">
                              Live AI Request · {elapsedSec.toFixed(1)}s
                            </div>
                          </>
                        ) : (
                          <>
                            <Building2 className="w-7 h-7 text-[#6E7787]" />
                            <div className="text-[12px] font-medium text-[#D6DCE6]">
                              {cardErr
                                ? 'AI Set Generation Failed'
                                : `Awaiting Real AI Set Plate (${providers.image.model})`}
                            </div>
                            {cardErr ? (
                              <div className="text-[10.5px] font-mono text-[#FF9296] max-w-md line-clamp-2">
                                {cardErr}
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isAnyBusy}
                                onClick={() => void handleGenerateOneSet(loc, '')}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#4EC4DB] hover:bg-[#6AD2E6] text-[#071318] font-semibold text-[11px] disabled:opacity-40"
                              >
                                <Wand2 className="w-3.5 h-3.5" />
                                <span>Generate Set Plate</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {isThisBusy && (hasRealImage || showMockImage) && (
                      <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 z-10">
                        <Loader2 className="w-6 h-6 text-[#4EC4DB] animate-spin" />
                        <div className="text-[11.5px] font-semibold text-white">
                          Rendering Set with {providers.image.provider === 'demo' ? 'Local Mock' : providers.image.model}...
                        </div>
                        <div className="font-mono text-[11px] text-[#4EC4DB]">
                          {elapsedSec.toFixed(1)}s
                        </div>
                      </div>
                    )}

                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 flex-wrap max-w-[70%]">
                      <span className="px-2 py-0.5 rounded-md bg-black/80 font-mono text-[10px] font-semibold text-[#7DE6F8] border border-[#4EC4DB]/35">
                        {loc.handle}
                      </span>
                      <select
                        value={loc.environmentType || 'interior-room'}
                        onChange={(e) =>
                          updateLocation(loc.id, (prev) => ({
                            ...prev,
                            environmentType: e.target.value as BibleLocation['environmentType'],
                          }))
                        }
                        className="rounded-md bg-black/80 border border-white/15 px-2 py-0.5 text-[10px] text-[#DCE1EA]"
                      >
                        <option value="interior-room">Interior Room</option>
                        <option value="building-exterior">Building / Facade</option>
                        <option value="urban-street">Street / Exterior</option>
                        <option value="nature">Nature / Landscape</option>
                      </select>
                      {hasRealImage && activeHistEntry && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#11261D]/90 border border-[#34B37E]/50 font-mono text-[9.5px] text-[#7CF0BE] truncate max-w-[180px]">
                          {activeHistEntry.providerUsed}
                        </span>
                      )}
                      {showMockImage && (
                        <span className="px-1.5 py-0.5 rounded-md bg-black/85 border border-white/20 font-mono text-[9.5px] text-[#A0A8B6]">
                          LOCAL MOCK (NO AI KEY)
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateLocation(loc.id, (prev) => ({
                          ...prev,
                          setApproved: !prev.setApproved,
                        }))
                      }
                      className={`absolute top-2.5 right-2.5 flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                        loc.setApproved
                          ? 'bg-[#122D38] border-[#4EC4DB] text-[#8CEAF9]'
                          : 'bg-black/80 border-white/20 text-[#CFD5E0] hover:border-[#4EC4DB]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{loc.setApproved ? 'Set Locked' : 'Approve Set'}</span>
                    </button>

                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 flex-wrap">
                        {history.map((h) => {
                          const isCurrent = h.url === loc.referenceImageUrl;
                          return (
                            <button
                              key={h.id}
                              type="button"
                              title={`V${h.version}: ${h.note} (${h.providerUsed})`}
                              onClick={() =>
                                updateLocation(loc.id, (prev) => ({
                                  ...prev,
                                  referenceImageUrl: h.url,
                                }))
                              }
                              className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                                isCurrent
                                  ? 'bg-[#4EC4DB] border-[#4EC4DB] text-[#081318] font-semibold'
                                  : 'bg-black/80 border-white/20 text-[#CFD5E0]'
                              }`}
                            >
                              V{h.version}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isAnyBusy}
                          onClick={() => void handleGenerateOneSet(loc, '')}
                          className="flex items-center gap-1 px-2 py-1 rounded-md bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#7DE6F8] border border-white/15 disabled:opacity-45"
                        >
                          <RefreshCw className={`w-3 h-3 ${isThisBusy ? 'animate-spin' : ''}`} />
                          <span>{hasRealImage ? 'Regenerate Set' : 'Generate AI Set'}</span>
                        </button>
                        <label className="flex items-center gap-1 px-2 py-1 rounded-md bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#ECEFF4] border border-white/15 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Upload Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadImage('set', loc.id, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Set Architecture & Spatial Geography Lock */}
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={loc.name}
                        onChange={(e) =>
                          updateLocation(loc.id, (prev) => ({ ...prev, name: e.target.value }))
                        }
                        className="bg-transparent text-[13.5px] font-semibold text-[#F2F4F8] focus:outline-none flex-1"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="flex items-center gap-1 font-mono text-[10px] text-[#7DE6F8] bg-[#11242E] border border-[#224759] px-1.5 py-0.5 rounded">
                          <Lock className="w-2.5 h-2.5" />#{loc.lockedSeed}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBible({
                              ...bible,
                              locations: bible.locations.filter((l) => l.id !== loc.id),
                            })
                          }
                          className="p-1 text-[#7D8696] hover:text-[#E5484D]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono uppercase text-[#7C8594]">
                          Room / Building Architecture &amp; Materials
                        </label>
                        <textarea
                          rows={2}
                          value={loc.description}
                          onChange={(e) =>
                            updateLocation(loc.id, (prev) => ({
                              ...prev,
                              description: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg studio-input p-2 text-[11px] text-[#DCE1EA] resize-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono uppercase text-[#7DE6F8]">
                          Spatial Geography Lock (Walls / Windows / Doors)
                        </label>
                        <textarea
                          rows={2}
                          value={loc.spatialLayout || ''}
                          onChange={(e) =>
                            updateLocation(loc.id, (prev) => ({
                              ...prev,
                              spatialLayout: e.target.value,
                            }))
                          }
                          placeholder="e.g. Tall window on LEFT wall, oak desk at BACK wall, warm lamp on RIGHT..."
                          className="w-full rounded-lg studio-input p-2 text-[11px] text-[#DCE1EA] resize-none"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                      <label className="text-[10px] font-mono uppercase text-[#7DE6F8]">
                        {locale === 'id'
                          ? 'Revisi desain ruangan / bangunan dengan AI:'
                          : 'Instruct AI to revise room / building architecture:'}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          value={locRevisionInputs[loc.id] || ''}
                          onChange={(e) =>
                            setLocRevisionInputs((prev) => ({ ...prev, [loc.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (locRevisionInputs[loc.id] || '').trim()) {
                              e.preventDefault();
                              void handleGenerateOneSet(loc);
                            }
                          }}
                          placeholder={
                            locale === 'id'
                              ? 'Contoh: kamar kayu minimalis hangat siang hari, jendela besar di kiri...'
                              : 'e.g. warm minimalist wood bedroom in morning daylight, tall glass facade...'
                          }
                          className="flex-1 rounded-lg studio-input px-2.5 py-1.5 text-[11px] text-[#F0F2F5]"
                        />
                        <button
                          type="button"
                          disabled={isAnyBusy || !(locRevisionInputs[loc.id] || '').trim()}
                          onClick={() => void handleGenerateOneSet(loc)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#122631] hover:bg-[#193544] text-[#8CEAF9] border border-[#4EC4DB]/55 disabled:opacity-40"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Revise Set</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox for Inspecting 5-View Character Sheets & Set Plates */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl rounded-xl bg-[#111114] border border-white/15 overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-[12px]">
              <span className="font-mono text-[#ECECEF]">{lightbox.title}</span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1 text-[#9BA3B0] hover:text-white"
                aria-label="Close zoom preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#09090B] max-h-[82vh] flex items-center justify-center p-3">
              <img
                src={lightbox.url}
                alt={lightbox.title}
                className="max-w-full max-h-[78vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
