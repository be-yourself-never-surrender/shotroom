import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCheck,
  Lock,
  MapPin,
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
  ContinuityBibleData,
  Locale,
  VisualArtStyle,
} from '../types/studio';
import {
  generateCharacterPortraitWithAI,
} from '../lib/aiProviders';
import { ART_STYLE_META, renderStyledCharacterPortrait } from '../lib/demoRenderer';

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

export const CastingWorkspace: React.FC<CastingWorkspaceProps> = ({
  bible,
  providers,
  locale,
  onUpdateBible,
  onRescanScriptCharacters,
  onProceedToVideoProduction,
  onNotify,
}) => {
  const [artStyle, setArtStyle] = useState<VisualArtStyle>(bible.look.artStyle || 'realistic');
  const [customStyleText, setCustomStyleText] = useState(bible.look.customArtStyle || '');
  const [revisionInputs, setRevisionInputs] = useState<Record<string, string>>({});
  const [busyCharId, setBusyCharId] = useState<string | null>(null);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [scanning, setScanning] = useState(false);

  const updateCharacter = (id: string, updater: (c: BibleCharacter) => BibleCharacter) => {
    onUpdateBible({
      ...bible,
      characters: bible.characters.map((c) => (c.id === id ? updater(c) : c)),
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

  const handleGenerateOne = async (char: BibleCharacter, noteOverride?: string) => {
    const note = (noteOverride ?? revisionInputs[char.id] ?? '').trim();
    setBusyCharId(char.id);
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
          ...(prev.portraitHistory || (prev.referenceImageUrl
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
      if (note) {
        setRevisionInputs((prev) => ({ ...prev, [char.id]: '' }));
      }
      onNotify(`Updated ${char.name} portrait V${nextVersion} (${res.providerUsed}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Character portrait generation failed');
    } finally {
      setBusyCharId(null);
    }
  };

  const handleGenerateAllPortraits = async () => {
    if (bible.characters.length === 0) return;
    setBatchGenerating(true);
    try {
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
        const history = [
          ...(ch.portraitHistory || []),
          {
            id: `port-${ch.id}-v${nextVer}-${Date.now()}`,
            version: nextVer,
            url: res.mediaUrl,
            note: `Style pass: ${ART_STYLE_META[artStyle].badge}`,
            style: artStyle,
            providerUsed: res.providerUsed,
          },
        ];
        updatedChars.push({
          ...ch,
          referenceImageUrl: res.mediaUrl,
          portraitHistory: history,
        });
      }
      onUpdateBible({
        ...bible,
        look: {
          ...bible.look,
          artStyle,
          customArtStyle: customStyleText,
          stylePrefix:
            artStyle === 'custom' && customStyleText.trim()
              ? customStyleText.trim()
              : ART_STYLE_META[artStyle].promptPrefix,
        },
        characters: updatedChars,
      });
      onNotify(
        `Generated ${updatedChars.length} character portrait(s) in ${ART_STYLE_META[artStyle].label}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Batch portrait generation failed');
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

  const handleUploadPortrait = (charId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      updateCharacter(charId, (prev) => {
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
      onNotify(`Uploaded custom reference photo "${file.name}".`);
    };
    reader.readAsDataURL(file);
  };

  const approvedCount = bible.characters.filter((c) => c.castingApproved).length;

  return (
    <div className="flex-1 min-h-0 bg-[#0E1014] flex flex-col overflow-hidden">
      {/* Top Casting Control Bar */}
      <div className="shrink-0 bg-[#13161C] border-b border-[#222630] px-5 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded bg-[#1E232E] text-[#E5A93B]">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-[13px] font-semibold text-[#F2F4F8]">
                {locale === 'id'
                  ? 'Casting & Review Foto Karakter dari Naskah'
                  : 'Script Character Casting & Look Review'}
              </h1>
              <p className="text-[11px] text-[#868F9E]">
                {locale === 'id'
                  ? 'AI membaca karakter dari naskah dan membuat foto referensinya. Cek satu per satu, ubah yang belum sesuai, lalu kunci untuk dipakai pada tahap pembuatan video.'
                  : 'AI detected characters from your screenplay. Review portraits, refine any character look or style, then lock the approved cast for video production.'}
              </p>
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
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-medium bg-[#1A1F28] hover:bg-[#232A36] text-[#DCE1EA] border border-[#2B313F]"
            >
              <ScanSearch className="w-3.5 h-3.5 text-[#E5A93B]" />
              <span>{scanning ? 'Scanning Script...' : locale === 'id' ? 'Baca Ulang Naskah' : 'Re-Scan Script'}</span>
            </button>

            <button
              type="button"
              onClick={handleAddManualCharacter}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] font-medium bg-[#1A1F28] hover:bg-[#232A36] text-[#DCE1EA] border border-[#2B313F]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Character</span>
            </button>

            <button
              type="button"
              disabled={batchGenerating || bible.characters.length === 0}
              onClick={() => void handleGenerateAllPortraits()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-semibold bg-[#E5A93B] hover:bg-[#EEB64D] text-[#0B0C0E] disabled:opacity-45"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>
                {batchGenerating
                  ? 'Generating Cast...'
                  : locale === 'id'
                    ? 'Generate Semua Foto Karakter'
                    : 'Generate All Portraits'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateBible({
                  ...bible,
                  characters: bible.characters.map((c) => ({ ...c, castingApproved: true })),
                })
              }
              className="flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] bg-[#162720] hover:bg-[#1D352B] text-[#6EE2AF] border border-[#264C3B]"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Approve All ({approvedCount}/{bible.characters.length})</span>
            </button>

            <button
              type="button"
              onClick={() => onProceedToVideoProduction(artStyle, customStyleText)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded text-[11px] font-semibold bg-[#34B37E] hover:bg-[#3EC28B] text-[#07150E]"
            >
              <span>
                {locale === 'id'
                  ? 'Selesai & Buat Video dari Naskah'
                  : 'Lock Cast & Build Video Production'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Visual Art Style Picker Row (Realistic, Anime, 3D CGI, Neo-Noir, Painterly, Comic, Custom) */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1F242D]">
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#9BA3B0] mr-1">
            <Palette className="w-3.5 h-3.5 text-[#E5A93B]" />
            <span>VISUAL STYLE:</span>
          </div>
          {STYLE_KEYS.map((key) => {
            const active = artStyle === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleStyleSelect(key)}
                className={`px-2.5 py-1 rounded text-[11px] border transition-colors ${
                  active
                    ? 'bg-[#272013] border-[#E5A93B] text-[#F6CC76] font-medium'
                    : 'bg-[#151820] border-[#262B36] text-[#9BA3B0] hover:text-white'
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
              placeholder="Describe custom art style (e.g. Stop-motion claymation, 1980s cel OVA, Unreal 5 realism)..."
              className="flex-1 min-w-[240px] rounded bg-[#0C0E12] border border-[#E5A93B]/60 px-2.5 py-1 text-[11px] text-[#ECEFF4] focus:outline-none"
            />
          )}
        </div>
      </div>

      {/* Character & World Review Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {/* AI-Extracted Props & Locations Continuity Strip */}
        {(bible.props.length > 0 || bible.locations.length > 0) && (
          <div className="max-w-7xl mx-auto rounded-xl bg-[#13161D] border border-white/[0.07] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#7D8696] mr-1">
                AI-DETECTED WORLD ASSETS:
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
              {bible.locations.map((l) => (
                <span
                  key={l.id}
                  title={`${l.description} | ${l.lighting}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#12212C] border border-[#244359] font-mono text-[10.5px] text-[#7DE6F8]"
                >
                  <MapPin className="w-3 h-3" />
                  <span>{l.handle}</span>
                </span>
              ))}
            </div>
            <span className="text-[10.5px] text-[#7D8696]">
              Auto-wired to matching shots in Studio
            </span>
          </div>
        )}

        {bible.characters.length === 0 ? (
          <div className="max-w-lg mx-auto mt-16 p-6 rounded-lg bg-[#14171D] border border-[#242934] text-center space-y-3">
            <Users className="w-8 h-8 text-[#E5A93B] mx-auto" />
            <div className="text-[14px] font-semibold text-[#F0F2F5]">
              No Characters Extracted Yet
            </div>
            <p className="text-[12px] text-[#8B93A1]">
              Click &ldquo;Re-Scan Script&rdquo; to automatically read every character from your screenplay, or add a character manually.
            </p>
            <button
              type="button"
              onClick={() => void onRescanScriptCharacters()}
              className="px-4 py-2 rounded text-[12px] font-semibold bg-[#E5A93B] text-[#0B0C0E]"
            >
              Scan Characters from Script
            </button>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5">
            {bible.characters.map((ch) => {
              const isCharBusy = busyCharId === ch.id || batchGenerating;
              const history = ch.portraitHistory || [];

              return (
                <div
                  key={ch.id}
                  className={`rounded-lg bg-[#14171D] border overflow-hidden flex flex-col transition-colors ${
                    ch.castingApproved
                      ? 'border-[#34B37E]/70 ring-1 ring-[#34B37E]/25'
                      : 'border-[#262C38]'
                  }`}
                >
                  {/* Large Character Portrait Preview */}
                  <div className="relative h-64 bg-[#0B0C0E] border-b border-[#232730] overflow-hidden">
                    {ch.referenceImageUrl && (
                      <img
                        src={ch.referenceImageUrl}
                        alt={ch.name}
                        className="w-full h-full object-cover"
                      />
                    )}

                    {/* Top Left Badges */}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-black/80 font-mono text-[10px] font-semibold text-[#F2F4F8] border border-white/15">
                        {ch.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-black/75 font-mono text-[10px] text-[#E5A93B]">
                        {ch.handle}
                      </span>
                      {ch.scriptAppearances && (
                        <span className="px-1.5 py-0.5 rounded bg-black/75 font-mono text-[10px] text-[#9BA3B0]">
                          {ch.scriptAppearances}x in script
                        </span>
                      )}
                    </div>

                    {/* Top Right Approval Toggle */}
                    <button
                      type="button"
                      onClick={() =>
                        updateCharacter(ch.id, (prev) => ({
                          ...prev,
                          castingApproved: !prev.castingApproved,
                        }))
                      }
                      className={`absolute top-2.5 right-2.5 flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors ${
                        ch.castingApproved
                          ? 'bg-[#173A2B] border-[#34B37E] text-[#7CF0BE]'
                          : 'bg-black/80 border-[#3B4252] text-[#CFD5E0] hover:border-[#E5A93B]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {ch.castingApproved
                          ? locale === 'id'
                            ? 'Disetujui & Terkunci'
                            : 'Approved & Locked'
                          : locale === 'id'
                            ? 'Setujui Karakter'
                            : 'Approve Look'}
                      </span>
                    </button>

                    {/* Bottom Version History Pills + Upload */}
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
                                  ? 'bg-[#E5A93B] border-[#E5A93B] text-[#0B0C0E] font-semibold'
                                  : 'bg-black/80 border-white/20 text-[#CFD5E0] hover:text-white'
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
                          disabled={isCharBusy}
                          onClick={() => void handleGenerateOne(ch, '')}
                          className="flex items-center gap-1 px-2 py-1 rounded bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#E5A93B] border border-white/15"
                        >
                          <RefreshCw className={`w-3 h-3 ${isCharBusy ? 'animate-spin' : ''}`} />
                          <span>Regenerate</span>
                        </button>
                        <label className="flex items-center gap-1 px-2 py-1 rounded bg-black/80 hover:bg-[#1E232D] text-[10px] text-[#ECEFF4] border border-white/15 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadPortrait(ch.id, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    {isCharBusy && (
                      <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                        <div className="px-3.5 py-2 rounded bg-[#14171D] border border-[#E5A93B]/60 text-[12px] text-[#F2F4F8] flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#E5A93B] animate-spin" />
                          <span>Generating {ch.name}...</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card Body: Editable Identity + Direct AI Revision Box */}
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <input
                          value={ch.name}
                          onChange={(e) =>
                            updateCharacter(ch.id, (prev) => ({ ...prev, name: e.target.value }))
                          }
                          className="bg-transparent text-[14px] font-semibold text-[#F2F4F8] focus:outline-none focus:border-b focus:border-[#E5A93B] w-40"
                        />
                        <input
                          value={ch.role}
                          onChange={(e) =>
                            updateCharacter(ch.id, (prev) => ({ ...prev, role: e.target.value }))
                          }
                          className="rounded bg-[#0E1014] border border-[#252A34] px-2 py-0.5 text-[11px] text-[#9BA3B0] w-36"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="flex items-center gap-1 font-mono text-[10px] text-[#6EE2AF] bg-[#13241C] border border-[#234535] px-1.5 py-0.5 rounded">
                          <Lock className="w-2.5 h-2.5" />
                          #{ch.lockedSeed}
                        </span>
                        <button
                          type="button"
                          title="Remove character"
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
                          className="w-full rounded bg-[#0C0E12] border border-[#252A34] p-2 text-[11px] text-[#DCE1EA] resize-none"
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
                          className="w-full rounded bg-[#0C0E12] border border-[#252A34] p-2 text-[11px] text-[#DCE1EA] resize-none"
                        />
                      </div>
                    </div>

                    {/* Direct Character Revision Direction Input */}
                    <div className="pt-2 border-t border-[#222733] space-y-1.5">
                      <label className="text-[10px] font-mono uppercase text-[#E5A93B]">
                        {locale === 'id'
                          ? 'Ada yang belum sesuai? Tulis revisi karakter untuk AI:'
                          : 'Something off? Instruct AI to revise this character photo:'}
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
                              void handleGenerateOne(ch);
                            }
                          }}
                          placeholder={
                            locale === 'id'
                              ? 'Contoh: rambut lebih panjang, tambah kacamata, ganti jaket kulit hitam...'
                              : 'e.g. long dark hair, add thin glasses, black leather jacket, cooler rim light...'
                          }
                          className="flex-1 rounded bg-[#0C0E12] border border-[#2B3240] focus:border-[#E5A93B] focus:outline-none px-2.5 py-1.5 text-[11px] text-[#F0F2F5]"
                        />
                        <button
                          type="button"
                          disabled={isCharBusy || !(revisionInputs[ch.id] || '').trim()}
                          onClick={() => void handleGenerateOne(ch)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded text-[11px] font-semibold bg-[#292213] hover:bg-[#3A2F19] text-[#F6CC76] border border-[#E5A93B]/60 disabled:opacity-40 shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{locale === 'id' ? 'Ubah Foto' : 'Revise'}</span>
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
