import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCheck,
  Lock,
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
} from 'lucide-react';
import type {
  AIProvidersConfig,
  BibleCharacter,
  BibleLocation,
  ContinuityBibleData,
  Locale,
  VisualArtStyle,
} from '../types/studio';
import {
  generateCharacterPortraitWithAI,
  generateLocationSetWithAI,
} from '../lib/aiProviders';
import {
  ART_STYLE_META,
  renderArchitecturalSetPlate,
  renderStyledCharacterPortrait,
} from '../lib/demoRenderer';

interface CastingWorkspaceProps {
  scriptText: string;
  bible: ContinuityBibleData;
  providers: AIProvidersConfig;
  locale: Locale;
  onUpdateBible: (next: ContinuityBibleData) => void;
  onRescanScriptCharacters: () => Promise<void>;
  onProceedToVideoProduction: (artStyle: VisualArtStyle, customStyleText: string) => void;
  onNotify: (msg: string) => void;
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

type PreProdTab = 'characters' | 'sets';

export const CastingWorkspace: React.FC<CastingWorkspaceProps> = ({
  bible,
  providers,
  locale,
  onUpdateBible,
  onRescanScriptCharacters,
  onProceedToVideoProduction,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<PreProdTab>('characters');
  const [artStyle, setArtStyle] = useState<VisualArtStyle>(bible.look.artStyle || 'realistic');
  const [customStyleText, setCustomStyleText] = useState(bible.look.customArtStyle || '');
  const [revisionInputs, setRevisionInputs] = useState<Record<string, string>>({});
  const [locRevisionInputs, setLocRevisionInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [scanning, setScanning] = useState(false);

  const updateCharacter = (id: string, updater: (c: BibleCharacter) => BibleCharacter) => {
    onUpdateBible({
      ...bible,
      characters: bible.characters.map((c) => (c.id === id ? updater(c) : c)),
    });
  };

  const updateLocation = (id: string, updater: (l: BibleLocation) => BibleLocation) => {
    onUpdateBible({
      ...bible,
      locations: bible.locations.map((l) => (l.id === id ? updater(l) : l)),
    });
  };

  const handleStyleSelect = (nextStyle: VisualArtStyle) => {
    setArtStyle(nextStyle);
    onUpdateBible({
      ...bible,
      look: {
        ...bible.look,
        artStyle: nextStyle,
        stylePrefix:
          nextStyle === 'custom' && customStyleText.trim()
            ? customStyleText.trim()
            : ART_STYLE_META[nextStyle].promptPrefix,
      },
    });
  };

  const handleGenerateOneChar = async (char: BibleCharacter, noteOverride?: string) => {
    const note = (noteOverride ?? revisionInputs[char.id] ?? '').trim();
    setBusyId(char.id);
    try {
      const nextVersion = (char.portraitHistory?.length || 1) + 1;
      const res = await generateCharacterPortraitWithAI(
        char,
        artStyle,
        customStyleText,
        note,
        providers,
        nextVersion
      );
      const newEntry = {
        id: `port-${char.id}-v${nextVersion}-${Date.now()}`,
        version: nextVersion,
        url: res.mediaUrl,
        note: note || `Generated in ${ART_STYLE_META[artStyle].badge}`,
        style: artStyle,
        providerUsed: res.providerUsed,
      };
      updateCharacter(char.id, (prev) => ({
        ...prev,
        referenceImageUrl: res.mediaUrl,
        castingNote: note || prev.castingNote,
        portraitHistory: [
          ...(prev.portraitHistory ||
            (prev.referenceImageUrl
              ? [
                  {
                    id: `port-${prev.id}-v1`,
                    version: 1,
                    url: prev.referenceImageUrl,
                    note: 'Initial portrait',
                    style: artStyle,
                    providerUsed: 'Previous',
                  },
                ]
              : [])),
          newEntry,
        ],
      }));
      if (note) setRevisionInputs((prev) => ({ ...prev, [char.id]: '' }));
      onNotify(`Updated ${char.name} portrait V${nextVersion} (${res.providerUsed}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Character portrait generation failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateOneSet = async (loc: BibleLocation, noteOverride?: string) => {
    const note = (noteOverride ?? locRevisionInputs[loc.id] ?? '').trim();
    setBusyId(loc.id);
    try {
      const nextVersion = (loc.setHistory?.length || 1) + 1;
      const res = await generateLocationSetWithAI(
        loc,
        artStyle,
        customStyleText,
        note,
        providers,
        nextVersion
      );
      const newEntry = {
        id: `set-${loc.id}-v${nextVersion}-${Date.now()}`,
        version: nextVersion,
        url: res.mediaUrl,
        note: note || `Clean Plate (${ART_STYLE_META[artStyle].badge})`,
        providerUsed: res.providerUsed,
      };
      updateLocation(loc.id, (prev) => ({
        ...prev,
        referenceImageUrl: res.mediaUrl,
        description: note ? `${prev.description} [${note}]` : prev.description,
        setHistory: [
          ...(prev.setHistory ||
            (prev.referenceImageUrl
              ? [
                  {
                    id: `set-${prev.id}-v1`,
                    version: 1,
                    url: prev.referenceImageUrl,
                    note: 'Initial set plate',
                    providerUsed: 'Previous',
                  },
                ]
              : [])),
          newEntry,
        ],
      }));
      if (note) setLocRevisionInputs((prev) => ({ ...prev, [loc.id]: '' }));
      onNotify(`Updated room/building set "${loc.name}" V${nextVersion} (${res.providerUsed}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Set plate generation failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateAll = async () => {
    setBatchGenerating(true);
    try {
      if (subTab === 'characters') {
        const updatedChars: BibleCharacter[] = [];
        for (const ch of bible.characters) {
          const nextVer = (ch.portraitHistory?.length || 1) + 1;
          const res = await generateCharacterPortraitWithAI(
            ch,
            artStyle,
            customStyleText,
            '',
            providers,
            nextVer
          );
          updatedChars.push({
            ...ch,
            referenceImageUrl: res.mediaUrl,
            portraitHistory: [
              ...(ch.portraitHistory || []),
              {
                id: `port-${ch.id}-v${nextVer}-${Date.now()}`,
                version: nextVer,
                url: res.mediaUrl,
                note: `Style pass: ${ART_STYLE_META[artStyle].badge}`,
                style: artStyle,
                providerUsed: res.providerUsed,
              },
            ],
          });
        }
        onUpdateBible({ ...bible, characters: updatedChars });
        onNotify(`Generated ${updatedChars.length} character portrait(s).`);
      } else {
        const updatedLocs: BibleLocation[] = [];
        for (const loc of bible.locations) {
          const nextVer = (loc.setHistory?.length || 1) + 1;
          const res = await generateLocationSetWithAI(
            loc,
            artStyle,
            customStyleText,
            '',
            providers,
            nextVer
          );
          updatedLocs.push({
            ...loc,
            referenceImageUrl: res.mediaUrl,
            setHistory: [
              ...(loc.setHistory || []),
              {
                id: `set-${loc.id}-v${nextVer}-${Date.now()}`,
                version: nextVer,
                url: res.mediaUrl,
                note: `Clean Plate: ${ART_STYLE_META[artStyle].badge}`,
                providerUsed: res.providerUsed,
              },
            ],
          });
        }
        onUpdateBible({ ...bible, locations: updatedLocs });
        onNotify(`Generated ${updatedLocs.length} room/building Master Set Clean Plate(s).`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Batch generation failed');
    } finally {
      setBatchGenerating(false);
    }
  };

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
    ch.referenceImageUrl = renderStyledCharacterPortrait(ch, artStyle, '', 0);
    ch.portraitHistory = [
      {
        id: `port-${ch.id}-v1`,
        version: 1,
        url: ch.referenceImageUrl,
        note: 'Initial casting card',
        style: artStyle,
        providerUsed: 'Built-in Casting Renderer',
      },
    ];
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
    loc.referenceImageUrl = renderArchitecturalSetPlate(loc, artStyle, '', 0);
    loc.setHistory = [
      {
        id: `set-${loc.id}-v1`,
        version: 1,
        url: loc.referenceImageUrl,
        note: 'Initial room clean plate',
        providerUsed: 'Built-in Set Architect',
      },
    ];
    onUpdateBible({ ...bible, locations: [...bible.locations, loc] });
  };

  const handleUploadImage = (kind: 'char' | 'set', id: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      if (kind === 'char') {
        updateCharacter(id, (prev) => {
          const nextVer = (prev.portraitHistory?.length || 1) + 1;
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
          const nextVer = (prev.setHistory?.length || 1) + 1;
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
    <div className="flex-1 min-h-0 bg-[#0E1014] flex flex-col overflow-hidden">
      {/* Top Pre-Production Control Bar */}
      <div className="shrink-0 bg-[#12151C] border-b border-white/[0.07] px-5 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Sub-Tab Switcher: Characters vs Rooms, Buildings & Sets */}
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#0A0B0E] p-1 rounded-lg border border-white/[0.07]">
              <button
                type="button"
                onClick={() => setSubTab('characters')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors ${
                  subTab === 'characters'
                    ? 'bg-[#1D222D] text-[#F5F7FA]'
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
                    ? 'bg-[#1D222D] text-[#F5F7FA]'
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
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={scanning}
              onClick={async () => {
                setScanning(true);
                try {
                  await onRescanScriptCharacters();
                } finally {
                  setScanning(false);
                }
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-white/[0.05] hover:bg-white/[0.09] text-[#DCE1EA] border border-white/[0.08]"
            >
              <ScanSearch className="w-3.5 h-3.5 text-[#E5A93B]" />
              <span>{scanning ? 'Scanning...' : locale === 'id' ? 'Baca Ulang Naskah' : 'Re-Scan Script'}</span>
            </button>

            <button
              type="button"
              onClick={subTab === 'characters' ? handleAddManualCharacter : handleAddManualSet}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-white/[0.05] hover:bg-white/[0.09] text-[#DCE1EA] border border-white/[0.08]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{subTab === 'characters' ? 'Add Character' : 'Add Room / Building'}</span>
            </button>

            <button
              type="button"
              disabled={batchGenerating}
              onClick={() => void handleGenerateAll()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold bg-[#E5A93B] hover:bg-[#F0B84D] text-[#0B0C0E] disabled:opacity-45"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>
                {batchGenerating
                  ? 'Generating...'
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
              onClick={() => onProceedToVideoProduction(artStyle, customStyleText)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[11px] font-semibold bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E]"
            >
              <span>
                {locale === 'id'
                  ? 'Kunci Karakter & Set -> Buat Video'
                  : 'Lock Cast & Sets -> Build Production'}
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
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {/* Detected Props Summary Strip */}
        {bible.props.length > 0 && (
          <div className="max-w-7xl mx-auto rounded-xl bg-[#13161D] border border-white/[0.07] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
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
              const isBusy = busyId === ch.id || batchGenerating;
              const history = ch.portraitHistory || [];

              return (
                <div
                  key={ch.id}
                  className={`rounded-xl bg-[#14171E] border overflow-hidden flex flex-col transition-colors ${
                    ch.castingApproved
                      ? 'border-[#34B37E]/70 ring-1 ring-[#34B37E]/25'
                      : 'border-white/[0.08]'
                  }`}
                >
                  <div className="relative h-64 bg-[#0B0C0E] border-b border-white/[0.07] overflow-hidden">
                    {ch.referenceImageUrl && (
                      <img
                        src={ch.referenceImageUrl}
                        alt={ch.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-black/80 font-mono text-[10px] font-semibold text-[#F2F4F8] border border-white/15">
                        {ch.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-black/75 font-mono text-[10px] text-[#E5A93B]">
                        {ch.handle}
                      </span>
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
                              title={`V${h.version}: ${h.note}`}
                              onClick={() =>
                                updateCharacter(ch.id, (prev) => ({
                                  ...prev,
                                  referenceImageUrl: h.url,
                                }))
                              }
                              className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                                isCurrent
                                  ? 'bg-[#E5A93B] border-[#E5A93B] text-[#0B0C0E] font-semibold'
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
                          disabled={isBusy}
                          onClick={() => void handleGenerateOneChar(ch, '')}
                          className="flex items-center gap-1 px-2 py-1 rounded-md bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#E5A93B] border border-white/15"
                        >
                          <RefreshCw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} />
                          <span>Regenerate</span>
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
                          placeholder="e.g. long hair, glasses, black leather jacket..."
                          className="flex-1 rounded-lg studio-input px-2.5 py-1.5 text-[11px] text-[#F0F2F5]"
                        />
                        <button
                          type="button"
                          disabled={isBusy || !(revisionInputs[ch.id] || '').trim()}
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
              const isBusy = busyId === loc.id || batchGenerating;
              const history = loc.setHistory || [];

              return (
                <div
                  key={loc.id}
                  className={`rounded-xl bg-[#14171E] border overflow-hidden flex flex-col transition-colors ${
                    loc.setApproved
                      ? 'border-[#4EC4DB]/70 ring-1 ring-[#4EC4DB]/25'
                      : 'border-white/[0.08]'
                  }`}
                >
                  {/* 16:9 Master Set Clean Plate */}
                  <div className="relative h-60 bg-[#0B0C0E] border-b border-white/[0.07] overflow-hidden">
                    {loc.referenceImageUrl && (
                      <img
                        src={loc.referenceImageUrl}
                        alt={loc.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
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
                              title={`V${h.version}: ${h.note}`}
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
                          disabled={isBusy}
                          onClick={() => void handleGenerateOneSet(loc, '')}
                          className="flex items-center gap-1 px-2 py-1 rounded-md bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#7DE6F8] border border-white/15"
                        >
                          <RefreshCw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} />
                          <span>Regenerate Set</span>
                        </button>
                        <label className="flex items-center gap-1 px-2 py-1 rounded-md bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#ECEFF4] border border-white/15 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Upload Room/Building Photo</span>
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
                          disabled={isBusy || !(locRevisionInputs[loc.id] || '').trim()}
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
    </div>
  );
};
